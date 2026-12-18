package postgres

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"flowpay/backend/internal/payment"
	"flowpay/backend/internal/webhook"
)

func (r *Repository) ListReconciliationCandidates(ctx context.Context, limit int) ([]payment.ReconciliationCandidate, error) {
	if limit < 1 || limit > 1000 {
		limit = 100
	}
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, merchant_id::text, provider_name, provider_reference
		FROM payments
		WHERE status IN ('PENDING','UNKNOWN') AND reconcile_after IS NOT NULL AND reconcile_after <= now()
		ORDER BY reconcile_after, created_at
		LIMIT $1`, limit)
	if err != nil {
		return nil, fmt.Errorf("query reconciliation candidates: %w", err)
	}
	defer rows.Close()
	items := make([]payment.ReconciliationCandidate, 0)
	for rows.Next() {
		var item payment.ReconciliationCandidate
		if err = rows.Scan(&item.PaymentID, &item.MerchantID, &item.ProviderName, &item.ProviderReference); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func (r *Repository) DeferReconciliation(ctx context.Context, paymentID, merchantID string, delay time.Duration) error {
	if delay < time.Second {
		delay = time.Second
	}
	if delay > 24*time.Hour {
		delay = 24 * time.Hour
	}
	result, err := r.db.ExecContext(ctx, `UPDATE payments SET reconcile_after=now()+($3 * interval '1 second') WHERE id=$1 AND merchant_id=$2::uuid AND status IN ('PENDING','UNKNOWN')`, paymentID, merchantID, int64(delay.Seconds()))
	if err != nil {
		return fmt.Errorf("defer payment reconciliation: %w", err)
	}
	rows, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return payment.ErrPaymentNotFound
	}
	return nil
}

// CreateWebhookEndpoint stores the signing secret encrypted using the same
// server-side AES-GCM key used for customer PII. The raw secret is never logged.
func (r *Repository) CreateWebhookEndpoint(ctx context.Context, merchantID, rawURL string, secret []byte) (string, error) {
	if len(secret) < 32 {
		return "", errors.New("webhook secret must contain at least 32 random bytes")
	}
	if err := webhook.ValidateDestination(ctx, rawURL, false); err != nil {
		return "", err
	}
	sealed, err := r.seal(secret)
	if err != nil {
		return "", err
	}
	id := newWebhookEndpointID()
	_, err = r.db.ExecContext(ctx, `INSERT INTO webhook_endpoints(id,merchant_id,url,secret_encrypted,status) VALUES($1,$2::uuid,$3,$4,'ACTIVE')`, id, merchantID, rawURL, sealed)
	if err != nil {
		return "", fmt.Errorf("create webhook endpoint: %w", err)
	}
	return id, nil
}

func (r *Repository) DispatchOutboxEvents(ctx context.Context, limit int) (int, error) {
	if limit < 1 || limit > 500 {
		limit = 50
	}
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	rows, err := tx.QueryContext(ctx, `SELECT id, payload->>'merchant_id' FROM outbox_events WHERE status='PENDING' AND available_at<=now() ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED`, limit)
	if err != nil {
		return 0, fmt.Errorf("select pending outbox events: %w", err)
	}
	type event struct{ id, merchant string }
	events := make([]event, 0, limit)
	for rows.Next() {
		var e event
		if err = rows.Scan(&e.id, &e.merchant); err != nil {
			rows.Close()
			return 0, err
		}
		events = append(events, e)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		return 0, err
	}
	rows.Close()
	for _, e := range events {
		if e.merchant != "" {
			_, err = tx.ExecContext(ctx, `INSERT INTO webhook_deliveries(id,endpoint_id,event_id,payload)
				SELECT 'whd_'||md5(ep.id||':'||ev.id),ep.id,ev.id,ev.payload
				FROM webhook_endpoints ep JOIN outbox_events ev ON ev.id=$1
				WHERE ep.merchant_id=$2::uuid AND ep.status='ACTIVE'
				ON CONFLICT(endpoint_id,event_id) DO NOTHING`, e.id, e.merchant)
			if err != nil {
				return 0, fmt.Errorf("fan out outbox event %s: %w", e.id, err)
			}
		}
		if _, err = tx.ExecContext(ctx, `UPDATE outbox_events SET status='PUBLISHED',published_at=now() WHERE id=$1`, e.id); err != nil {
			return 0, err
		}
	}
	if err = tx.Commit(); err != nil {
		return 0, fmt.Errorf("commit outbox fan-out: %w", err)
	}
	return len(events), nil
}

func (r *Repository) ClaimWebhookDeliveries(ctx context.Context, limit int) ([]webhook.Delivery, error) {
	if limit < 1 || limit > 500 {
		limit = 50
	}
	rows, err := r.db.QueryContext(ctx, `
		WITH picked AS (
			SELECT d.id FROM webhook_deliveries d JOIN webhook_endpoints ep ON ep.id=d.endpoint_id
			WHERE ep.status='ACTIVE' AND ((d.status='PENDING' AND d.available_at<=now()) OR (d.status='PROCESSING' AND d.lease_until<now()))
			ORDER BY d.available_at,d.created_at LIMIT $1 FOR UPDATE OF d,ep SKIP LOCKED
		), claimed AS (
			UPDATE webhook_deliveries d SET status='PROCESSING',attempts=d.attempts+1,lease_until=now()+interval '5 minutes'
			FROM picked p WHERE d.id=p.id
			RETURNING d.id,d.endpoint_id,d.event_id,d.payload,d.attempts
		)
		SELECT c.id,c.endpoint_id,c.event_id,c.payload::text,c.attempts,ep.url,ep.secret_encrypted
		FROM claimed c JOIN webhook_endpoints ep ON ep.id=c.endpoint_id
		WHERE ep.status='ACTIVE' ORDER BY c.id`, limit)
	if err != nil {
		return nil, fmt.Errorf("claim webhook deliveries: %w", err)
	}
	defer rows.Close()
	items := make([]webhook.Delivery, 0)
	for rows.Next() {
		var item webhook.Delivery
		var payload string
		var encrypted []byte
		if err = rows.Scan(&item.ID, &item.EndpointID, &item.EventID, &payload, &item.Attempts, &item.URL, &encrypted); err != nil {
			return nil, err
		}
		item.Payload = []byte(payload)
		item.Secret, err = r.open(encrypted)
		if err != nil {
			return nil, fmt.Errorf("decrypt webhook secret for delivery %s: %w", item.ID, err)
		}
		items = append(items, item)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

func (r *Repository) CompleteWebhookDelivery(ctx context.Context, id string, statusCode int) error {
	result, err := r.db.ExecContext(ctx, `UPDATE webhook_deliveries SET status='DELIVERED',last_status_code=$2,last_error='',delivered_at=now(),lease_until=NULL WHERE id=$1 AND status='PROCESSING'`, id, statusCode)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return errors.New("webhook delivery lease is no longer owned")
	}
	return nil
}

func (r *Repository) RetryWebhookDelivery(ctx context.Context, id string, statusCode int, safeError string, delay time.Duration, maxAttempts int) error {
	if delay < time.Second {
		delay = time.Second
	}
	if delay > 24*time.Hour {
		delay = 24 * time.Hour
	}
	if maxAttempts < 1 {
		maxAttempts = 10
	}
	safeError = strings.ReplaceAll(strings.ReplaceAll(safeError, "\n", " "), "\r", " ")
	if len(safeError) > 160 {
		safeError = safeError[:160]
	}
	result, err := r.db.ExecContext(ctx, `UPDATE webhook_deliveries SET status=CASE WHEN attempts >= $5 THEN 'FAILED' ELSE 'PENDING' END,
		last_status_code=NULLIF($2,0),last_error=$3,available_at=now()+($4 * interval '1 second'),lease_until=NULL
		WHERE id=$1 AND status='PROCESSING'`, id, statusCode, safeError, int64(delay.Seconds()), maxAttempts)
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return errors.New("webhook delivery lease is no longer owned")
	}
	return nil
}

func newWebhookEndpointID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("wh_%d", time.Now().UnixNano())
	}
	return "wh_" + hex.EncodeToString(b)
}
