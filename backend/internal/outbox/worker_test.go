package outbox

import (
	"context"
	"errors"
	"testing"
	"time"

	"flowpay/backend/internal/webhook"
)

type fakeStore struct {
	deliveries         []webhook.Delivery
	successes, retries int
	delay              time.Duration
	max                int
}

func (s *fakeStore) DispatchOutboxEvents(context.Context, int) (int, error) { return 2, nil }
func (s *fakeStore) ClaimWebhookDeliveries(context.Context, int) ([]webhook.Delivery, error) {
	return s.deliveries, nil
}
func (s *fakeStore) CompleteWebhookDelivery(context.Context, string, int) error {
	s.successes++
	return nil
}
func (s *fakeStore) RetryWebhookDelivery(_ context.Context, _ string, _ int, _ string, d time.Duration, m int) error {
	s.retries++
	s.delay = d
	s.max = m
	return nil
}

type fakeSender struct{ err error }

func (s fakeSender) Deliver(context.Context, webhook.Delivery) (int, error) { return 204, s.err }
func TestRunOnceDispatchesAndDeliversWithAtLeastOncePolicy(t *testing.T) {
	store := &fakeStore{deliveries: []webhook.Delivery{{ID: "d1", Attempts: 1}, {ID: "d2", Attempts: 3}}}
	worker, _ := New(store, fakeSender{})
	result, err := worker.RunOnce(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if result.EventsDispatched != 2 || result.DeliveriesSucceeded != 2 || store.successes != 2 {
		t.Fatalf("result=%+v store=%+v", result, store)
	}
}
func TestRunOnceSchedulesRetryWithoutLeakingErrorDetails(t *testing.T) {
	store := &fakeStore{deliveries: []webhook.Delivery{{ID: "d1", Attempts: 2}}}
	worker, _ := New(store, fakeSender{err: errors.New("secret URL token must not be stored")})
	result, err := worker.RunOnce(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if result.DeliveriesRetried != 1 || store.retries != 1 || store.delay != 2*time.Second || store.max != 10 {
		t.Fatalf("result=%+v store=%+v", result, store)
	}
}
