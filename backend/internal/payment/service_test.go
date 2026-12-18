package payment

import (
	"context"
	"encoding/json"
	"errors"
	"sync"
	"testing"
)

type fakeRepo struct {
	mu      sync.Mutex
	records map[string]fakeEntry
	effects int
}
type fakeEntry struct {
	fingerprint string
	record      PaymentRecord
	state       string
}

func (r *fakeRepo) ExecuteIdempotent(_ context.Context, merchant, key, fingerprint string, create func() (PaymentRecord, error)) (ExecutionResult, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.records == nil {
		r.records = map[string]fakeEntry{}
	}
	scope := merchant + "/" + key
	if old, ok := r.records[scope]; ok {
		if old.fingerprint != fingerprint {
			return ExecutionResult{}, ErrPayloadMismatch
		}
		if old.state == "UNKNOWN" {
			return ExecutionResult{}, ErrIdempotencyUnknown
		}
		return ExecutionResult{Payment: old.record, Replay: true}, nil
	}
	record, err := create()
	if err != nil {
		r.records[scope] = fakeEntry{fingerprint: fingerprint, state: "UNKNOWN"}
		return ExecutionResult{}, err
	}
	r.effects++
	r.records[scope] = fakeEntry{fingerprint: fingerprint, record: record, state: "COMPLETED"}
	return ExecutionResult{Payment: record}, nil
}

type fakeProvider struct {
	calls int
	err   error
}

func (p *fakeProvider) CreatePayment(_ context.Context, req ProviderRequest) (ProviderAction, error) {
	p.calls++
	if p.err != nil {
		return ProviderAction{}, p.err
	}
	return ProviderAction{Type: "QR_CODE", Value: "provider-payload", ProviderName: "test-provider", ProviderReference: "test-ref"}, nil
}

func validRequest() PaymentRequest {
	return PaymentRequest{Amount: json.Number("150000.00"), Currency: "IDR", PaymentMethod: "QRIS", Customer: Customer{ID: "cust_1", Email: "customer@example.com"}, Metadata: map[string]any{"order_id": "ORD-1"}}
}

func TestCreatePaymentReplaysSameIntentWithoutSecondProviderEffect(t *testing.T) {
	repo := &fakeRepo{}
	provider := &fakeProvider{}
	svc := NewService(repo, provider)
	first, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000001", validRequest())
	if err != nil {
		t.Fatal(err)
	}
	second, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000001", validRequest())
	if err != nil {
		t.Fatal(err)
	}
	if first.Payment.ID != second.Payment.ID || !second.Replay {
		t.Fatalf("replay mismatch: first=%+v second=%+v", first, second)
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls=%d, want 1", provider.calls)
	}
}

func TestCreatePaymentRejectsPayloadMismatch(t *testing.T) {
	repo := &fakeRepo{}
	svc := NewService(repo, &fakeProvider{})
	if _, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000001", validRequest()); err != nil {
		t.Fatal(err)
	}
	req := validRequest()
	req.Customer.ID = "different"
	if _, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000001", req); !errors.Is(err, ErrPayloadMismatch) {
		t.Fatalf("error=%v, want ErrPayloadMismatch", err)
	}
}

func TestProviderUncertainFailureIsNotBlindlyRetried(t *testing.T) {
	repo := &fakeRepo{}
	provider := &fakeProvider{err: errors.New("timeout")}
	svc := NewService(repo, provider)
	_, _ = svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000001", validRequest())
	_, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000001", validRequest())
	if !errors.Is(err, ErrIdempotencyUnknown) {
		t.Fatalf("error=%v, want ErrIdempotencyUnknown", err)
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls=%d, want 1", provider.calls)
	}
}

func TestDisabledProviderDoesNotReserveIdempotencyKey(t *testing.T) {
	repo := &fakeRepo{}
	svc := NewService(repo, DisabledProvider{})
	_, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000002", validRequest())
	if !errors.Is(err, ErrProviderUnavailable) {
		t.Fatalf("error=%v, want ErrProviderUnavailable", err)
	}
	if len(repo.records) != 0 {
		t.Fatalf("disabled provider reserved idempotency state: %+v", repo.records)
	}
}

func TestCreatePaymentRejectsNonUUIDIdempotencyKey(t *testing.T) {
	svc := NewService(&fakeRepo{}, &fakeProvider{})
	_, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "not-a-uuid", validRequest())
	if !errors.Is(err, ErrIdempotencyKeyInvalid) {
		t.Fatalf("error=%v, want ErrIdempotencyKeyInvalid", err)
	}
}

func TestConcurrentSameIntentExecutesProviderOnce(t *testing.T) {
	repo := &fakeRepo{}
	provider := &fakeProvider{}
	svc := NewService(repo, provider)
	const workers = 24
	var wg sync.WaitGroup
	errs := make(chan error, workers)
	ids := make(chan string, workers)
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			result, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000003", validRequest())
			if err != nil {
				errs <- err
				return
			}
			ids <- result.Payment.ID
		}()
	}
	wg.Wait()
	close(errs)
	close(ids)
	for err := range errs {
		t.Errorf("concurrent request failed: %v", err)
	}
	firstID := ""
	for id := range ids {
		if firstID == "" {
			firstID = id
		}
		if id != firstID {
			t.Errorf("received multiple payment IDs: %s and %s", firstID, id)
		}
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls=%d, want 1", provider.calls)
	}
}

func TestNormalizedEquivalentAmountsShareFingerprint(t *testing.T) {
	repo := &fakeRepo{}
	provider := &fakeProvider{}
	svc := NewService(repo, provider)
	key := "00000000-0000-4000-8000-000000000004"
	first := validRequest()
	if _, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, key, first); err != nil {
		t.Fatal(err)
	}
	second := validRequest()
	second.Amount = json.Number("150000")
	result, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, key, second)
	if err != nil {
		t.Fatal(err)
	}
	if !result.Replay {
		t.Fatal("equivalent normalized amount should replay")
	}
	if provider.calls != 1 {
		t.Fatalf("provider calls=%d, want 1", provider.calls)
	}
}

type incompleteProvider struct{}

func (incompleteProvider) CreatePayment(context.Context, ProviderRequest) (ProviderAction, error) {
	return ProviderAction{Type: "QR_CODE", Value: "payload-only"}, nil
}

func TestCreatePaymentRejectsProviderWithoutReconciliationIdentity(t *testing.T) {
	repo := &fakeRepo{}
	svc := NewService(repo, incompleteProvider{})
	_, err := svc.Create(context.Background(), Principal{MerchantID: "m_1"}, "00000000-0000-4000-8000-000000000005", validRequest())
	if !errors.Is(err, ErrProviderUnavailable) {
		t.Fatalf("error=%v, want ErrProviderUnavailable", err)
	}
}
