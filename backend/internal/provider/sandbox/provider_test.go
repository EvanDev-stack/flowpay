package sandbox

import (
	"context"
	"strings"
	"testing"

	"flowpay/backend/internal/payment"
)

func TestSandboxProducesExplicitNonPaymentReference(t *testing.T) {
	provider := New(true)
	action, err := provider.CreatePayment(context.Background(), payment.ProviderRequest{PaymentID: "txn_1", MerchantID: "merchant_1"})
	if err != nil {
		t.Fatal(err)
	}
	if action.Type != "QR_CODE" || !strings.HasPrefix(action.Value, "FLOWPAY_SANDBOX_ONLY:") || action.ProviderName != "sandbox" {
		t.Fatalf("sandbox action is not clearly marked: %+v", action)
	}
	status, err := provider.QueryStatus(context.Background(), action.ProviderReference)
	if err != nil || status != payment.PaymentPending {
		t.Fatalf("status=%q err=%v", status, err)
	}
}

func TestDisabledSandboxCannotCreatePayment(t *testing.T) {
	provider := New(false)
	if provider.Available() {
		t.Fatal("disabled sandbox reports available")
	}
	if _, err := provider.CreatePayment(context.Background(), payment.ProviderRequest{PaymentID: "txn_1", MerchantID: "m_1"}); err == nil {
		t.Fatal("disabled sandbox created a payment")
	}
}

func TestSandboxCanBeControlledOnlyInsideItsProcessForTests(t *testing.T) {
	provider := New(true)
	if _, err := provider.CreatePayment(context.Background(), payment.ProviderRequest{PaymentID: "txn_2", MerchantID: "merchant_2"}); err != nil {
		t.Fatal(err)
	}
	if err := provider.SetStatus("txn_2", payment.PaymentSucceeded); err != nil {
		t.Fatal(err)
	}
	status, err := provider.QueryStatus(context.Background(), "sandbox_txn_2")
	if err != nil || status != payment.PaymentSucceeded {
		t.Fatalf("status=%q err=%v", status, err)
	}
}
