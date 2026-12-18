package signature

import (
	"errors"
	"testing"
	"time"
)

func TestVerifyAcceptsValidSignatureAndRejectsTampering(t *testing.T) {
	secret := []byte("01234567890123456789012345678901")
	body := []byte(`{"event_id":"evt_1","status":"SUCCEEDED"}`)
	now := time.Unix(1_800_000_000, 0)
	timestamp := "1800000000"
	signature := Sign(secret, now.Unix(), body)
	if err := Verify(secret, timestamp, signature, body, now, 5*time.Minute); err != nil {
		t.Fatalf("valid signature rejected: %v", err)
	}
	if err := Verify(secret, timestamp, signature, append(body, ' '), now, 5*time.Minute); !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("tampered body error=%v", err)
	}
}

func TestVerifyRejectsStaleTimestamp(t *testing.T) {
	secret := []byte("01234567890123456789012345678901")
	body := []byte(`{}`)
	now := time.Unix(1_800_000_000, 0)
	err := Verify(secret, "1799990000", Sign(secret, 1_799_990_000, body), body, now, time.Minute)
	if !errors.Is(err, ErrStaleTimestamp) {
		t.Fatalf("error=%v, want stale timestamp", err)
	}
}

func TestParseEventRequiresNormalizedFieldsAndRejectsUnknownFields(t *testing.T) {
	valid := []byte(`{"event_id":"evt_1","payment_id":"txn_1","status":"SUCCEEDED"}`)
	event, err := ParseEvent(valid)
	if err != nil || event.EventID != "evt_1" || event.PaymentID != "txn_1" {
		t.Fatalf("event=%+v err=%v", event, err)
	}
	if _, err = ParseEvent([]byte(`{"event_id":"evt_1","payment_id":"txn_1","status":"PAID"}`)); err == nil {
		t.Fatal("unknown provider status accepted")
	}
	if _, err = ParseEvent([]byte(`{"event_id":"evt_1","payment_id":"txn_1","status":"SUCCEEDED","secret":"not-allowed"}`)); err == nil {
		t.Fatal("unknown callback field accepted")
	}
}
