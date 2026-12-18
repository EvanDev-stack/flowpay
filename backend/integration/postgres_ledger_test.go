//go:build postgres

package integration

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"flowpay/backend/internal/payment"
	"flowpay/backend/internal/platform/postgres"
	"flowpay/backend/migrations"
	_ "github.com/jackc/pgx/v5/stdlib"
)

func TestPostgresPaymentSuccessPostsBalancedLedgerAndIsIdempotent(t *testing.T) {
	dsn := os.Getenv("FLOWPAY_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("FLOWPAY_TEST_DATABASE_URL is not set; requires a dedicated disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.PingContext(ctx); err != nil {
		t.Fatal(err)
	}
	if err = migrations.Apply(ctx, db, migrations.FS); err != nil {
		t.Fatalf("apply migrations: %v", err)
	}

	merchantID := testUUID(t)
	paymentID := "txn_stage7_" + testHex(t, 8)
	if _, err = db.ExecContext(ctx, `INSERT INTO merchants(id,name,status) VALUES($1,'Stage 7 integration test','ACTIVE')`, merchantID); err != nil {
		t.Fatal(err)
	}
	if _, err = db.ExecContext(ctx, `
		INSERT INTO payments(id,merchant_id,customer_id,customer_email_encrypted,amount,currency,payment_method,status,provider_action_encrypted,metadata)
		VALUES($1,$2,'customer-test',decode('010203','hex'),150000.2500,'IDR','QRIS','PENDING',decode('040506','hex'),'{}'::jsonb)`, paymentID, merchantID); err != nil {
		t.Fatal(err)
	}

	repo, err := postgres.NewRepository(db, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	first, err := repo.TransitionPayment(ctx, merchantID, paymentID, payment.PaymentSucceeded, "provider verified", "req_stage7_1")
	if err != nil {
		t.Fatalf("transition payment: %v", err)
	}
	if !first.Changed || first.From != payment.PaymentPending || first.To != payment.PaymentSucceeded || first.Version != 2 {
		t.Fatalf("unexpected first transition: %+v", first)
	}

	var debitTotal, creditTotal string
	var entries int
	err = db.QueryRowContext(ctx, `
		SELECT COUNT(*),
		       COALESCE(SUM(amount) FILTER (WHERE direction='DEBIT'),0)::text,
		       COALESCE(SUM(amount) FILTER (WHERE direction='CREDIT'),0)::text
		FROM ledger_entries WHERE journal_id=$1`, "jrn_payment_"+paymentID).Scan(&entries, &debitTotal, &creditTotal)
	if err != nil {
		t.Fatal(err)
	}
	if entries != 2 || debitTotal != creditTotal || debitTotal != "150000.2500" {
		t.Fatalf("ledger is not balanced: entries=%d debit=%s credit=%s", entries, debitTotal, creditTotal)
	}

	replay, err := repo.TransitionPayment(ctx, merchantID, paymentID, payment.PaymentSucceeded, "provider verified", "req_stage7_2")
	if err != nil {
		t.Fatal(err)
	}
	if replay.Changed {
		t.Fatal("same-state retry must not create a second transition")
	}
	var journals, events int
	if err = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM ledger_journals WHERE reference_type='PAYMENT_SUCCEEDED' AND reference_id=$1`, paymentID).Scan(&journals); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM payment_status_events WHERE payment_id=$1`, paymentID).Scan(&events); err != nil {
		t.Fatal(err)
	}
	if journals != 1 || events != 1 {
		t.Fatalf("duplicate side effects: journals=%d events=%d", journals, events)
	}
	var reason, requestID string
	if err = db.QueryRowContext(ctx, `SELECT reason,request_id FROM payment_status_events WHERE payment_id=$1`, paymentID).Scan(&reason, &requestID); err != nil {
		t.Fatal(err)
	}
	if reason != "provider verified" || requestID != "req_stage7_1" {
		t.Fatalf("status audit metadata mismatch: reason=%q request_id=%q", reason, requestID)
	}

	if _, err = repo.TransitionPayment(ctx, merchantID, paymentID, payment.PaymentFailed, "late failure", "req_stage7_3"); !errors.Is(err, payment.ErrInvalidTransition) {
		t.Fatalf("terminal transition error=%v, want ErrInvalidTransition", err)
	}
	if _, err = db.ExecContext(ctx, `UPDATE payments SET status='FAILED' WHERE id=$1`, paymentID); err == nil {
		t.Fatal("database trigger allowed a terminal state regression")
	}
	if _, err = db.ExecContext(ctx, `UPDATE ledger_entries SET amount=amount+1 WHERE journal_id=$1`, "jrn_payment_"+paymentID); err == nil {
		t.Fatal("database trigger allowed mutation of posted ledger entries")
	}
}

func TestPostgresRejectsUnbalancedPostedJournal(t *testing.T) {
	dsn := os.Getenv("FLOWPAY_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("FLOWPAY_TEST_DATABASE_URL is not set; requires a dedicated disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.PingContext(ctx); err != nil {
		t.Fatal(err)
	}
	if err = migrations.Apply(ctx, db, migrations.FS); err != nil {
		t.Fatal(err)
	}

	accountID := "acct_unbalanced_" + testHex(t, 8)
	journalID := "jrn_unbalanced_" + testHex(t, 8)
	if _, err = db.ExecContext(ctx, `INSERT INTO ledger_accounts(id,code,currency,account_type) VALUES($1,'test_asset','IDR','ASSET')`, accountID); err != nil {
		t.Fatal(err)
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO ledger_journals(id,reference_type,reference_id,currency,status) VALUES($1,'TEST_UNBALANCED',$2,'IDR','DRAFT')`, journalID, journalID); err != nil {
		_ = tx.Rollback()
		t.Fatal(err)
	}
	if _, err = tx.ExecContext(ctx, `INSERT INTO ledger_entries(journal_id,account_id,direction,amount,currency) VALUES($1,$2,'DEBIT',100,'IDR')`, journalID, accountID); err != nil {
		_ = tx.Rollback()
		t.Fatal(err)
	}
	if _, err = tx.ExecContext(ctx, `UPDATE ledger_journals SET status='POSTED',posted_at=now() WHERE id=$1`, journalID); err != nil {
		_ = tx.Rollback()
		t.Fatal(err)
	}
	if err = tx.Commit(); err == nil {
		t.Fatal("database accepted a posted journal with unequal debit and credit totals")
	}
}

func testHex(t *testing.T, n int) string {
	t.Helper()
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		t.Fatal(err)
	}
	return hex.EncodeToString(b)
}

func testUUID(t *testing.T) string {
	t.Helper()
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		t.Fatal(err)
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	h := hex.EncodeToString(b)
	return fmt.Sprintf("%s-%s-%s-%s-%s", h[:8], h[8:12], h[12:16], h[16:20], h[20:])
}

func TestPostgresProviderEventIsAtomicAndIdempotent(t *testing.T) {
	dsn := os.Getenv("FLOWPAY_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("FLOWPAY_TEST_DATABASE_URL is not set; requires a dedicated disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.PingContext(ctx); err != nil {
		t.Fatal(err)
	}
	if err = migrations.Apply(ctx, db, migrations.FS); err != nil {
		t.Fatal(err)
	}
	merchantID := testUUID(t)
	paymentID := "txn_provider_event_" + testHex(t, 8)
	if _, err = db.ExecContext(ctx, `INSERT INTO merchants(id,name,status) VALUES($1,'Provider event integration test','ACTIVE')`, merchantID); err != nil {
		t.Fatal(err)
	}
	if _, err = db.ExecContext(ctx, `INSERT INTO payments(id,merchant_id,customer_id,customer_email_encrypted,amount,currency,payment_method,status,provider_action_encrypted,metadata,provider_name,provider_reference) VALUES($1,$2,'customer',decode('0102','hex'),1000,'IDR','QRIS','PENDING',decode('0304','hex'),'{}'::jsonb,'sandbox','sandbox_ref')`, paymentID, merchantID); err != nil {
		t.Fatal(err)
	}
	repo, err := postgres.NewRepository(db, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	payloadHash := strings.Repeat("a", 64)
	first, duplicate, err := repo.ApplyProviderEvent(ctx, "sandbox", "evt_provider_"+paymentID, paymentID, payloadHash, payment.PaymentSucceeded, "req_provider_event_1")
	if err != nil {
		t.Fatal(err)
	}
	if duplicate || !first.Changed || first.To != payment.PaymentSucceeded {
		t.Fatalf("first transition=%+v duplicate=%v", first, duplicate)
	}
	_, duplicate, err = repo.ApplyProviderEvent(ctx, "sandbox", "evt_provider_"+paymentID, paymentID, payloadHash, payment.PaymentSucceeded, "req_provider_event_2")
	if err != nil || !duplicate {
		t.Fatalf("duplicate event=%v err=%v", duplicate, err)
	}
	_, _, err = repo.ApplyProviderEvent(ctx, "sandbox", "evt_provider_"+paymentID, paymentID, strings.Repeat("b", 64), payment.PaymentSucceeded, "req_provider_event_3")
	if err == nil {
		t.Fatal("provider event ID reuse with a different payload was accepted")
	}
	var journals, eventRows int
	if err = db.QueryRowContext(ctx, `SELECT count(*) FROM ledger_journals WHERE reference_id=$1`, paymentID).Scan(&journals); err != nil {
		t.Fatal(err)
	}
	if err = db.QueryRowContext(ctx, `SELECT count(*) FROM provider_events WHERE provider_event_id=$1`, `evt_provider_`+paymentID).Scan(&eventRows); err != nil {
		t.Fatal(err)
	}
	if journals != 1 || eventRows != 1 {
		t.Fatalf("duplicate side effects: journals=%d provider events=%d", journals, eventRows)
	}
}
