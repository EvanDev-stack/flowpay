package reconciliation

import (
	"context"
	"testing"
	"time"

	"flowpay/backend/internal/payment"
)

type fakeRepo struct {
	items    []payment.ReconciliationCandidate
	deferred int
}

func (r *fakeRepo) ListReconciliationCandidates(context.Context, int) ([]payment.ReconciliationCandidate, error) {
	return r.items, nil
}
func (r *fakeRepo) DeferReconciliation(context.Context, string, string, time.Duration) error {
	r.deferred++
	return nil
}

type fakeLifecycle struct {
	calls  int
	target payment.PaymentStatus
}

func (l *fakeLifecycle) TransitionPayment(_ context.Context, _, _ string, to payment.PaymentStatus, _, _ string) (payment.PaymentTransition, error) {
	l.calls++
	l.target = to
	return payment.PaymentTransition{Changed: true, To: to}, nil
}

type fakeProvider struct{ status payment.PaymentStatus }

func (p fakeProvider) QueryStatus(context.Context, string) (payment.PaymentStatus, error) {
	return p.status, nil
}

func TestWorkerTransitionsOnlyTerminalProviderState(t *testing.T) {
	repo := &fakeRepo{items: []payment.ReconciliationCandidate{{PaymentID: "pay_1", MerchantID: "mer_1", ProviderName: "sandbox", ProviderReference: "ref_1"}}}
	life := &fakeLifecycle{}
	worker, err := New(repo, life, map[string]payment.ProviderStatusReader{"sandbox": fakeProvider{payment.PaymentSucceeded}})
	if err != nil {
		t.Fatal(err)
	}
	result, err := worker.RunOnce(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if result.Checked != 1 || result.Changed != 1 || life.calls != 1 || life.target != payment.PaymentSucceeded {
		t.Fatalf("result=%+v life=%+v", result, life)
	}
}

func TestWorkerDefersPendingProviderState(t *testing.T) {
	repo := &fakeRepo{items: []payment.ReconciliationCandidate{{PaymentID: "pay_1", MerchantID: "mer_1", ProviderName: "sandbox", ProviderReference: "ref_1"}}}
	life := &fakeLifecycle{}
	worker, _ := New(repo, life, map[string]payment.ProviderStatusReader{"sandbox": fakeProvider{payment.PaymentPending}})
	result, err := worker.RunOnce(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if result.Deferred != 1 || repo.deferred != 1 || life.calls != 0 {
		t.Fatalf("result=%+v deferred=%d lifecycle=%d", result, repo.deferred, life.calls)
	}
}
