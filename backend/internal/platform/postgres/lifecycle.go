package postgres

import (
	"context"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"

	"flowpay/backend/internal/ledger"
	"flowpay/backend/internal/payment"
)

// TransitionPayment is the trusted internal lifecycle boundary. The payment
// row, status history, success journal, and outbox event share one transaction.
func (r *Repository) TransitionPayment(ctx context.Context, merchantID, paymentID string, to payment.PaymentStatus, reason, requestID string) (payment.PaymentTransition, error) {
	if !payment.IsKnownStatus(to) {
		return payment.PaymentTransition{}, payment.ErrInvalidTransition
	}
	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return payment.PaymentTransition{}, fmt.Errorf("begin payment transition: %w", err)
	}
	defer tx.Rollback()
	result, err := r.transitionPaymentTx(ctx, tx, merchantID, paymentID, to, reason, requestID)
	if err != nil {
		return payment.PaymentTransition{}, err
	}
	if err = tx.Commit(); err != nil {
		return payment.PaymentTransition{}, fmt.Errorf("commit payment transition: %w", err)
	}
	return result, nil
}

// ApplyProviderEvent deduplicates a signed provider event and applies the
// corresponding transition atomically. A duplicate event with different bytes
// is rejected instead of silently treated as a retry.
func (r *Repository) ApplyProviderEvent(ctx context.Context, providerName, eventID, paymentID, payloadHash string, to payment.PaymentStatus, requestID string) (payment.PaymentTransition, bool, error) {
	if providerName == "" || len(providerName) > 64 || eventID == "" || len(eventID) > 128 || paymentID == "" || len(paymentID) > 128 || len(payloadHash) != 64 || !payment.IsKnownStatus(to) {
		return payment.PaymentTransition{}, false, errors.New("provider event identity or status is invalid")
	}
	if _, decodeErr := hex.DecodeString(payloadHash); decodeErr != nil {
		return payment.PaymentTransition{}, false, errors.New("provider event payload hash is invalid")
	}
	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return payment.PaymentTransition{}, false, err
	}
	defer tx.Rollback()
	insert, err := tx.ExecContext(ctx, `INSERT INTO provider_events(provider_name,provider_event_id,payment_id,payload_hash) VALUES($1,$2,$3,$4) ON CONFLICT(provider_name,provider_event_id) DO NOTHING`, providerName, eventID, paymentID, payloadHash)
	if err != nil {
		return payment.PaymentTransition{}, false, fmt.Errorf("record provider event: %w", err)
	}
	inserted, _ := insert.RowsAffected()
	if inserted == 0 {
		var oldPayment, oldHash string
		var processed sql.NullTime
		err = tx.QueryRowContext(ctx, `SELECT payment_id,payload_hash,processed_at FROM provider_events WHERE provider_name=$1 AND provider_event_id=$2 FOR UPDATE`, providerName, eventID).Scan(&oldPayment, &oldHash, &processed)
		if err != nil {
			return payment.PaymentTransition{}, false, err
		}
		if oldPayment != paymentID || oldHash != payloadHash {
			return payment.PaymentTransition{}, false, errors.New("provider event ID was reused with different content")
		}
		if processed.Valid {
			if err = tx.Commit(); err != nil {
				return payment.PaymentTransition{}, false, err
			}
			return payment.PaymentTransition{}, true, nil
		}
	}
	var merchantID, storedProvider string
	if err = tx.QueryRowContext(ctx, `SELECT merchant_id::text,provider_name FROM payments WHERE id=$1 FOR UPDATE`, paymentID).Scan(&merchantID, &storedProvider); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return payment.PaymentTransition{}, false, payment.ErrPaymentNotFound
		}
		return payment.PaymentTransition{}, false, err
	}
	if storedProvider != providerName {
		return payment.PaymentTransition{}, false, errors.New("provider event does not match payment provider")
	}
	transition, err := r.transitionPaymentTx(ctx, tx, merchantID, paymentID, to, "provider_callback", requestID)
	if err != nil {
		return payment.PaymentTransition{}, false, err
	}
	if _, err = tx.ExecContext(ctx, `UPDATE provider_events SET processed_at=now() WHERE provider_name=$1 AND provider_event_id=$2`, providerName, eventID); err != nil {
		return payment.PaymentTransition{}, false, err
	}
	if err = tx.Commit(); err != nil {
		return payment.PaymentTransition{}, false, fmt.Errorf("commit provider event: %w", err)
	}
	return transition, false, nil
}

func (r *Repository) transitionPaymentTx(ctx context.Context, tx *sql.Tx, merchantID, paymentID string, to payment.PaymentStatus, reason, requestID string) (payment.PaymentTransition, error) {
	var current string
	var amount, currency string
	var version int64
	err := tx.QueryRowContext(ctx, `SELECT status,amount::text,currency,version FROM payments WHERE id=$1 AND merchant_id=$2::uuid FOR UPDATE`, paymentID, merchantID).Scan(&current, &amount, &currency, &version)
	if errors.Is(err, sql.ErrNoRows) {
		return payment.PaymentTransition{}, payment.ErrPaymentNotFound
	}
	if err != nil {
		return payment.PaymentTransition{}, fmt.Errorf("load payment for transition: %w", err)
	}
	from := payment.PaymentStatus(current)
	result := payment.PaymentTransition{PaymentID: paymentID, From: from, To: to, Version: version}
	if from == to {
		return result, nil
	}
	if !payment.CanTransition(from, to) {
		return payment.PaymentTransition{}, payment.ErrInvalidTransition
	}
	var appliedReason, appliedRequestID string
	if err = tx.QueryRowContext(ctx, `SELECT set_config('flowpay.transition_reason',$1,true),set_config('flowpay.request_id',$2,true)`, reason, requestID).Scan(&appliedReason, &appliedRequestID); err != nil {
		return payment.PaymentTransition{}, fmt.Errorf("set payment transition audit context: %w", err)
	}
	update, err := tx.ExecContext(ctx, `UPDATE payments SET status=$3,reconcile_after=CASE WHEN $3 IN ('PENDING','UNKNOWN') THEN now()+interval '5 minutes' ELSE NULL END WHERE id=$1 AND merchant_id=$2::uuid`, paymentID, merchantID, string(to))
	if err != nil {
		return payment.PaymentTransition{}, fmt.Errorf("update payment status: %w", err)
	}
	rows, err := update.RowsAffected()
	if err != nil {
		return payment.PaymentTransition{}, err
	}
	if rows != 1 {
		return payment.PaymentTransition{}, payment.ErrPaymentNotFound
	}
	version++
	if to == payment.PaymentSucceeded {
		if err = postPaymentSuccessJournal(ctx, tx, paymentID, merchantID, currency, amount); err != nil {
			return payment.PaymentTransition{}, fmt.Errorf("post payment success ledger journal: %w", err)
		}
	}
	outboxPayload, err := json.Marshal(map[string]any{"payment_id": paymentID, "merchant_id": merchantID, "from_status": from, "to_status": to, "version": version, "request_id": requestID})
	if err != nil {
		return payment.PaymentTransition{}, err
	}
	outboxID := fmt.Sprintf("evt_status_%s_%d", paymentID, version)
	_, err = tx.ExecContext(ctx, `INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload) VALUES($1,'payment',$2,'payment.status_changed',$3::jsonb) ON CONFLICT(id) DO NOTHING`, outboxID, paymentID, string(outboxPayload))
	if err != nil {
		return payment.PaymentTransition{}, fmt.Errorf("write payment status outbox event: %w", err)
	}
	result.To = to
	result.Changed = true
	result.Version = version
	return result, nil
}

func postPaymentSuccessJournal(ctx context.Context, tx *sql.Tx, paymentID, merchantID, currency, amount string) error {
	journal, err := ledger.NewPaymentSuccessJournal(paymentID, merchantID, currency, amount)
	if err != nil {
		return err
	}
	if err = ledger.Validate(journal); err != nil {
		return err
	}

	clearingAccountID := "acct_provider_clearing_" + currency
	merchantAccountID := journal.Entries[1].AccountID
	if _, err = tx.ExecContext(ctx, `
		INSERT INTO ledger_accounts(id,merchant_id,code,currency,account_type)
		VALUES($1,NULL,'provider_clearing',$2,'ASSET')
		ON CONFLICT (id) DO NOTHING`, clearingAccountID, currency); err != nil {
		return fmt.Errorf("ensure provider clearing account: %w", err)
	}
	var validClearing bool
	if err = tx.QueryRowContext(ctx, `
		SELECT EXISTS(SELECT 1 FROM ledger_accounts
		WHERE id=$1 AND merchant_id IS NULL AND code='provider_clearing'
		AND currency=$2 AND account_type='ASSET')`, clearingAccountID, currency).Scan(&validClearing); err != nil {
		return err
	}
	if !validClearing {
		return errors.New("provider clearing account identifier is already assigned to a different account")
	}

	if _, err = tx.ExecContext(ctx, `
		INSERT INTO ledger_accounts(id,merchant_id,code,currency,account_type)
		VALUES($1,$2::uuid,'merchant_payable',$3,'LIABILITY')
		ON CONFLICT (id) DO NOTHING`, merchantAccountID, merchantID, currency); err != nil {
		return fmt.Errorf("ensure merchant payable account: %w", err)
	}
	var validMerchantAccount bool
	if err = tx.QueryRowContext(ctx, `
		SELECT EXISTS(SELECT 1 FROM ledger_accounts
		WHERE id=$1 AND merchant_id=$2::uuid AND code='merchant_payable'
		AND currency=$3 AND account_type='LIABILITY')`, merchantAccountID, merchantID, currency).Scan(&validMerchantAccount); err != nil {
		return err
	}
	if !validMerchantAccount {
		return errors.New("merchant payable account identifier is already assigned to a different account")
	}

	_, err = tx.ExecContext(ctx, `
		INSERT INTO ledger_journals(id,reference_type,reference_id,currency,status)
		VALUES($1,$2,$3,$4,'DRAFT')
		ON CONFLICT (reference_type,reference_id) DO NOTHING`, journal.ID, journal.ReferenceType, journal.ReferenceID, journal.Currency)
	if err != nil {
		return fmt.Errorf("create ledger journal: %w", err)
	}
	var actualID, status, actualCurrency string
	if err = tx.QueryRowContext(ctx, `
		SELECT id,status,currency FROM ledger_journals
		WHERE reference_type=$1 AND reference_id=$2 FOR UPDATE`, journal.ReferenceType, journal.ReferenceID).
		Scan(&actualID, &status, &actualCurrency); err != nil {
		return fmt.Errorf("lock ledger journal: %w", err)
	}
	if actualID != journal.ID || actualCurrency != journal.Currency {
		return errors.New("existing ledger journal identity does not match payment")
	}
	if status == "POSTED" {
		return nil
	}
	if status != "DRAFT" {
		return fmt.Errorf("ledger journal cannot be posted from state %q", status)
	}

	var entryCount int
	if err = tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM ledger_entries WHERE journal_id=$1`, journal.ID).Scan(&entryCount); err != nil {
		return err
	}
	if entryCount != 0 {
		return errors.New("draft payment journal contains unexpected ledger entries")
	}
	for _, entry := range journal.Entries {
		if _, err = tx.ExecContext(ctx, `
			INSERT INTO ledger_entries(journal_id,account_id,direction,amount,currency)
			VALUES($1,$2,$3,$4,$5)`, journal.ID, entry.AccountID, string(entry.Direction), entry.Amount, entry.Currency); err != nil {
			return fmt.Errorf("insert ledger entry: %w", err)
		}
	}
	result, err := tx.ExecContext(ctx, `UPDATE ledger_journals SET status='POSTED',posted_at=now() WHERE id=$1 AND status='DRAFT'`, journal.ID)
	if err != nil {
		return fmt.Errorf("post ledger journal: %w", err)
	}
	rows, err := result.RowsAffected()
	if err != nil {
		return err
	}
	if rows != 1 {
		return errors.New("ledger journal was not posted")
	}
	return nil
}
