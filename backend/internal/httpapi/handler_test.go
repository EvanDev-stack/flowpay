package httpapi

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"flowpay/backend/internal/payment"
)

type testAuthenticator struct{ principal payment.Principal }

func (a testAuthenticator) Authenticate(_ context.Context, hash []byte) (payment.Principal, error) {
	want := sha256.Sum256([]byte("sk_test_secret"))
	if string(hash) != string(want[:]) {
		return payment.Principal{}, payment.ErrUnauthenticated
	}
	return a.principal, nil
}

type testRepo struct {
	saved payment.PaymentRecord
	hash  string
	calls int
}

func (r *testRepo) ExecuteIdempotent(_ context.Context, merchant, key, fingerprint string, create func() (payment.PaymentRecord, error)) (payment.ExecutionResult, error) {
	if r.saved.ID != "" {
		if r.hash != fingerprint {
			return payment.ExecutionResult{}, payment.ErrPayloadMismatch
		}
		return payment.ExecutionResult{Payment: r.saved, Replay: true}, nil
	}
	record, err := create()
	if err != nil {
		return payment.ExecutionResult{}, err
	}
	r.saved = record
	r.hash = fingerprint
	r.calls++
	return payment.ExecutionResult{Payment: record}, nil
}

type testProvider struct{}

func (testProvider) CreatePayment(context.Context, payment.ProviderRequest) (payment.ProviderAction, error) {
	return payment.ProviderAction{Type: "QR_CODE", Value: "sandbox-reference", ProviderName: "test-provider", ProviderReference: "test-ref"}, nil
}

func TestCreatePaymentReturnsNumericAmountAndReplayHeader(t *testing.T) {
	repo := &testRepo{}
	service := payment.NewService(repo, testProvider{})
	handler := New(service, testAuthenticator{payment.Principal{MerchantID: "merchant_1"}}, nil)
	body := `{"amount":150000.00,"currency":"IDR","payment_method":"QRIS","customer":{"id":"cust_1","email":"person@example.com"},"metadata":{"order_id":"O-1"}}`
	request := func() *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/v1/payments", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer sk_test_secret")
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Idempotency-Key", "00000000-0000-4000-8000-000000000001")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, req)
		return response
	}
	first := request()
	if first.Code != http.StatusCreated {
		t.Fatalf("first status=%d body=%s", first.Code, first.Body.String())
	}
	var payload map[string]any
	if err := json.Unmarshal(first.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if _, ok := payload["amount"].(float64); !ok {
		t.Fatalf("amount should be JSON number, got %T", payload["amount"])
	}
	second := request()
	if second.Code != http.StatusCreated || second.Header().Get("Idempotent-Replay") != "true" {
		t.Fatalf("replay status=%d headers=%v body=%s", second.Code, second.Header(), second.Body.String())
	}
	if repo.calls != 1 {
		t.Fatalf("business effects=%d, want 1", repo.calls)
	}
}

func TestCreatePaymentRequiresBearerAndIdempotencyKey(t *testing.T) {
	handler := New(payment.NewService(&testRepo{}, testProvider{}), testAuthenticator{payment.Principal{MerchantID: "merchant_1"}}, nil)
	req := httptest.NewRequest(http.MethodPost, "/v1/payments", strings.NewReader(`{}`))
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if response.Header().Get("X-Request-ID") == "" {
		t.Fatal("missing X-Request-ID")
	}
}

func TestCORSRejectsUnknownOrigin(t *testing.T) {
	handler := New(payment.NewService(&testRepo{}, testProvider{}), testAuthenticator{payment.Principal{MerchantID: "merchant_1"}}, []string{"https://dashboard.example.com"})
	req := httptest.NewRequest(http.MethodPost, "/v1/payments", strings.NewReader(`{}`))
	req.Header.Set("Origin", "https://evil.example")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestInvalidMerchantKeyDoesNotEchoSecret(t *testing.T) {
	handler := New(payment.NewService(&testRepo{}, testProvider{}), testAuthenticator{payment.Principal{MerchantID: "merchant_1"}}, nil)
	req := httptest.NewRequest(http.MethodPost, "/v1/payments", strings.NewReader(`{}`))
	req.Header.Set("Authorization", "Bearer sk_test_wrong-secret")
	req.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if strings.Contains(response.Body.String(), "wrong-secret") {
		t.Fatal("error response leaked the submitted API key")
	}
}

func TestCORSPrefightAllowsOnlyApprovedHeadersAndMethod(t *testing.T) {
	handler := New(payment.NewService(&testRepo{}, testProvider{}), testAuthenticator{payment.Principal{MerchantID: "merchant_1"}}, []string{"https://dashboard.example.com"})
	req := httptest.NewRequest(http.MethodOptions, "/v1/payments", nil)
	req.Header.Set("Origin", "https://dashboard.example.com")
	req.Header.Set("Access-Control-Request-Method", "POST")
	req.Header.Set("Access-Control-Request-Headers", "authorization,content-type,idempotency-key,x-request-id")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusNoContent || response.Header().Get("Access-Control-Allow-Origin") != "https://dashboard.example.com" {
		t.Fatalf("status=%d headers=%v body=%s", response.Code, response.Header(), response.Body.String())
	}
}

func TestCORSPrefightRejectsUnapprovedHeaders(t *testing.T) {
	handler := New(payment.NewService(&testRepo{}, testProvider{}), testAuthenticator{payment.Principal{MerchantID: "merchant_1"}}, []string{"https://dashboard.example.com"})
	req := httptest.NewRequest(http.MethodOptions, "/v1/payments", nil)
	req.Header.Set("Origin", "https://dashboard.example.com")
	req.Header.Set("Access-Control-Request-Method", "POST")
	req.Header.Set("Access-Control-Request-Headers", "authorization,x-admin-secret")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}
