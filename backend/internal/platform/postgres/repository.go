package postgres

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"flowpay/backend/internal/payment"
)

const paymentRoute = "POST /v1/payments"

type Repository struct {
	db           *sql.DB
	aead         cipher.AEAD
	responseTTL  time.Duration
	tombstoneTTL time.Duration
}

func NewRepository(db *sql.DB, encryptionKey []byte) (*Repository, error) {
	if len(encryptionKey) != 32 {
		return nil, errors.New("PII encryption key must be exactly 32 bytes")
	}
	block, err := aes.NewCipher(encryptionKey)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Repository{db: db, aead: aead, responseTTL: 24 * time.Hour, tombstoneTTL: 7 * 24 * time.Hour}, nil
}

func (r *Repository) seal(plain []byte) ([]byte, error) {
	nonce := make([]byte, r.aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, err
	}
	return append(nonce, r.aead.Seal(nil, nonce, plain, nil)...), nil
}
func (r *Repository) open(sealed []byte) ([]byte, error) {
	n := r.aead.NonceSize()
	if len(sealed) < n {
		return nil, errors.New("encrypted value is truncated")
	}
	return r.aead.Open(nil, sealed[:n], sealed[n:], nil)
}

func (r *Repository) Authenticate(ctx context.Context, keyHash []byte) (payment.Principal, error) {
	var p payment.Principal
	err := r.db.QueryRowContext(ctx, `SELECT k.id, k.merchant_id::text FROM merchant_api_keys k JOIN merchants m ON m.id=k.merchant_id WHERE k.key_hash=$1 AND k.status='ACTIVE' AND m.status='ACTIVE'`, keyHash).Scan(&p.KeyID, &p.MerchantID)
	if errors.Is(err, sql.ErrNoRows) {
		return payment.Principal{}, payment.ErrUnauthenticated
	}
	if err != nil {
		return payment.Principal{}, fmt.Errorf("authenticate merchant key: %w", err)
	}
	return p, nil
}

func (r *Repository) ExecuteIdempotent(ctx context.Context, merchantID, key, fingerprint string, create func() (payment.PaymentRecord, error)) (payment.ExecutionResult, error) {
	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	defer tx.Rollback()
	insertResult, err := tx.ExecContext(ctx, `INSERT INTO idempotency_records(merchant_id,route,idempotency_key,request_hash,state) VALUES($1::uuid,$2,$3,$4,'IN_PROGRESS') ON CONFLICT DO NOTHING`, merchantID, paymentRoute, key, fingerprint)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	inserted, _ := insertResult.RowsAffected()
	var oldHash, state string
	var response []byte
	var expires sql.NullTime
	var tombstone sql.NullTime
	err = tx.QueryRowContext(ctx, `SELECT request_hash,state,response_body_encrypted,response_expires_at,tombstone_until FROM idempotency_records WHERE merchant_id=$1::uuid AND route=$2 AND idempotency_key=$3 FOR UPDATE`, merchantID, paymentRoute, key).Scan(&oldHash, &state, &response, &expires, &tombstone)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	if oldHash != fingerprint {
		return payment.ExecutionResult{}, payment.ErrPayloadMismatch
	}
	now := time.Now().UTC()
	if inserted == 0 {
		switch state {
		case "COMPLETED":
			if expires.Valid && now.After(expires.Time) {
				_, err = tx.ExecContext(ctx, `UPDATE idempotency_records SET state='TOMBSTONE',response_body_encrypted=NULL WHERE merchant_id=$1::uuid AND route=$2 AND idempotency_key=$3`, merchantID, paymentRoute, key)
				if err != nil {
					return payment.ExecutionResult{}, err
				}
				if err = tx.Commit(); err != nil {
					return payment.ExecutionResult{}, err
				}
				return payment.ExecutionResult{}, payment.ErrIdempotencyExpired
			}
			plainResponse, decryptErr := r.open(response)
			if decryptErr != nil {
				return payment.ExecutionResult{}, decryptErr
			}
			var record payment.PaymentRecord
			if err = json.Unmarshal(plainResponse, &record); err != nil {
				return payment.ExecutionResult{}, err
			}
			if err = tx.Commit(); err != nil {
				return payment.ExecutionResult{}, err
			}
			return payment.ExecutionResult{Payment: record, Replay: true}, nil
		case "UNKNOWN":
			if tombstone.Valid && now.After(tombstone.Time) {
				_, updateErr := tx.ExecContext(ctx, `UPDATE idempotency_records SET state='TOMBSTONE' WHERE merchant_id=$1::uuid AND route=$2 AND idempotency_key=$3`, merchantID, paymentRoute, key)
				if updateErr != nil {
					return payment.ExecutionResult{}, updateErr
				}
				if commitErr := tx.Commit(); commitErr != nil {
					return payment.ExecutionResult{}, commitErr
				}
				return payment.ExecutionResult{}, payment.ErrIdempotencyExpired
			}
			return payment.ExecutionResult{}, payment.ErrIdempotencyUnknown
		case "TOMBSTONE":
			return payment.ExecutionResult{}, payment.ErrIdempotencyExpired
		case "IN_PROGRESS":
			// Another request owns the in-progress key; never execute its side effect twice.
			return payment.ExecutionResult{}, payment.ErrIdempotencyInProgress
		default:
			return payment.ExecutionResult{}, errors.New("invalid idempotency state")
		}
	}

	record, createErr := create()
	if createErr != nil {
		_, updateErr := tx.ExecContext(ctx, `UPDATE idempotency_records SET state='UNKNOWN',completed_at=now(),tombstone_until=now()+($4 * interval '1 second') WHERE merchant_id=$1::uuid AND route=$2 AND idempotency_key=$3`, merchantID, paymentRoute, key, int64(r.tombstoneTTL.Seconds()))
		if updateErr != nil {
			return payment.ExecutionResult{}, updateErr
		}
		if commitErr := tx.Commit(); commitErr != nil {
			return payment.ExecutionResult{}, commitErr
		}
		return payment.ExecutionResult{}, createErr
	}
	providerActionJSON, err := json.Marshal(record.ProviderAction)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	providerAction, err := r.seal(providerActionJSON)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	customerEmail, err := r.seal([]byte(record.CustomerEmail))
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	metadata, err := json.Marshal(record.Metadata)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO payments(id,merchant_id,customer_id,customer_email_encrypted,amount,currency,payment_method,status,provider_action_encrypted,metadata,created_at,provider_name,provider_reference,reconcile_after) VALUES($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,now()+interval '5 minutes')`, record.ID, record.MerchantID, record.CustomerID, customerEmail, record.Amount, record.Currency, record.PaymentMethod, record.Status, providerAction, string(metadata), record.CreatedAt, record.ProviderName, record.ProviderReference)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	payload, _ := json.Marshal(map[string]any{"payment_id": record.ID, "merchant_id": record.MerchantID, "status": record.Status})
	_, err = tx.ExecContext(ctx, `INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload) VALUES($1,'payment',$2,'payment.created',$3::jsonb)`, "evt_"+record.ID, record.ID, string(payload))
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	responseJSON, err := json.Marshal(record)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	responseBody, err := r.seal(responseJSON)
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	_, err = tx.ExecContext(ctx, `UPDATE idempotency_records SET state='COMPLETED',response_status=201,response_body_encrypted=$4,completed_at=now(),response_expires_at=now()+($5 * interval '1 second'),tombstone_until=now()+($6 * interval '1 second') WHERE merchant_id=$1::uuid AND route=$2 AND idempotency_key=$3`, merchantID, paymentRoute, key, responseBody, int64(r.responseTTL.Seconds()), int64((r.responseTTL + r.tombstoneTTL).Seconds()))
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	if err = tx.Commit(); err != nil {
		return payment.ExecutionResult{}, err
	}
	return payment.ExecutionResult{Payment: record}, nil
}
