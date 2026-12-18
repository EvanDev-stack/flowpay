package payment

import (
	"context"
	"testing"
)

func TestPaymentStateMachineAllowsOnlyReconciliationTransitions(t *testing.T) {
	cases := []struct {
		from, to PaymentStatus
		want     bool
	}{
		{PaymentPending, PaymentSucceeded, true},
		{PaymentPending, PaymentFailed, true},
		{PaymentPending, PaymentCancelled, true},
		{PaymentPending, PaymentUnknown, true},
		{PaymentUnknown, PaymentSucceeded, true},
		{PaymentUnknown, PaymentFailed, true},
		{PaymentUnknown, PaymentCancelled, true},
		{PaymentSucceeded, PaymentFailed, false},
		{PaymentFailed, PaymentSucceeded, false},
		{PaymentCancelled, PaymentSucceeded, false},
		{PaymentSucceeded, PaymentPending, false},
	}
	for _, tc := range cases {
		t.Run(string(tc.from)+"_to_"+string(tc.to), func(t *testing.T) {
			if got := CanTransition(tc.from, tc.to); got != tc.want {
				t.Fatalf("CanTransition(%q, %q)=%v, want %v", tc.from, tc.to, got, tc.want)
			}
		})
	}
}

func TestPaymentSameStateIsIdempotentButUnknownTargetIsRejected(t *testing.T) {
	if !CanTransition(PaymentPending, PaymentPending) {
		t.Fatal("same-state transition must be idempotent")
	}
	if CanTransition(PaymentPending, PaymentStatus("REFUNDED")) {
		t.Fatal("unknown target state must be rejected")
	}
}

type lifecycleTestRepository struct {
	called bool
	gotTo  PaymentStatus
}

func (r *lifecycleTestRepository) ExecuteIdempotent(context.Context, string, string, string, func() (PaymentRecord, error)) (ExecutionResult, error) {
	return ExecutionResult{}, nil
}

func (r *lifecycleTestRepository) TransitionPayment(_ context.Context, _, paymentID string, to PaymentStatus, _, _ string) (PaymentTransition, error) {
	r.called = true
	r.gotTo = to
	return PaymentTransition{PaymentID: paymentID, From: PaymentPending, To: to, Changed: true, Version: 2}, nil
}

func TestServiceTransitionStatusDelegatesAndRejectsUnknownState(t *testing.T) {
	repo := &lifecycleTestRepository{}
	service := NewService(repo, nil)
	result, err := service.TransitionStatus(context.Background(), "merchant", "txn_1", PaymentSucceeded, "provider confirmed", "req_1")
	if err != nil {
		t.Fatal(err)
	}
	if !repo.called || repo.gotTo != PaymentSucceeded || result.Version != 2 {
		t.Fatalf("transition was not delegated correctly: repo=%+v result=%+v", repo, result)
	}
	repo.called = false
	if _, err = service.TransitionStatus(context.Background(), "merchant", "txn_1", PaymentStatus("REFUNDED"), "", ""); err != ErrInvalidTransition {
		t.Fatalf("unknown target returned %v, want ErrInvalidTransition", err)
	}
	if repo.called {
		t.Fatal("repository must not be called for an unknown state")
	}
}
