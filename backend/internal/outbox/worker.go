// Package outbox drives durable event fan-out and webhook delivery. Delivery is
// at-least-once; consumers must deduplicate on the stable event/delivery IDs.
package outbox

import (
	"context"
	"errors"
	"fmt"
	"time"

	"flowpay/backend/internal/webhook"
)

type Store interface {
	DispatchOutboxEvents(context.Context, int) (int, error)
	ClaimWebhookDeliveries(context.Context, int) ([]webhook.Delivery, error)
	CompleteWebhookDelivery(context.Context, string, int) error
	RetryWebhookDelivery(context.Context, string, int, string, time.Duration, int) error
}
type Sender interface {
	Deliver(context.Context, webhook.Delivery) (int, error)
}

type Worker struct {
	store       Store
	sender      Sender
	batchSize   int
	maxAttempts int
}
type Result struct {
	EventsDispatched    int
	DeliveriesClaimed   int
	DeliveriesSucceeded int
	DeliveriesRetried   int
	DeliveriesFailed    int
}

func New(store Store, sender Sender) (*Worker, error) {
	if store == nil || sender == nil {
		return nil, fmt.Errorf("outbox store and sender are required")
	}
	return &Worker{store: store, sender: sender, batchSize: 20, maxAttempts: 10}, nil
}

func (w *Worker) RunOnce(ctx context.Context) (Result, error) {
	var result Result
	dispatched, err := w.store.DispatchOutboxEvents(ctx, w.batchSize)
	if err != nil {
		return result, fmt.Errorf("dispatch outbox events: %w", err)
	}
	result.EventsDispatched = dispatched
	deliveries, err := w.store.ClaimWebhookDeliveries(ctx, w.batchSize)
	if err != nil {
		return result, fmt.Errorf("claim webhook deliveries: %w", err)
	}
	result.DeliveriesClaimed = len(deliveries)
	for _, delivery := range deliveries {
		statusCode, sendErr := w.sender.Deliver(ctx, delivery)
		err = sendErr
		if err == nil {
			if markErr := w.store.CompleteWebhookDelivery(ctx, delivery.ID, statusCode); markErr != nil {
				result.DeliveriesFailed++
				continue
			}
			result.DeliveriesSucceeded++
			continue
		}
		delay := retryDelay(delivery.Attempts)
		if statusCode == 0 {
			var statusErr interface{ HTTPStatusCode() int }
			if errors.As(err, &statusErr) {
				statusCode = statusErr.HTTPStatusCode()
			}
		}
		if retryErr := w.store.RetryWebhookDelivery(ctx, delivery.ID, statusCode, "delivery attempt failed", delay, w.maxAttempts); retryErr != nil {
			result.DeliveriesFailed++
			continue
		}
		if delivery.Attempts >= w.maxAttempts {
			result.DeliveriesFailed++
		} else {
			result.DeliveriesRetried++
		}
	}
	return result, nil
}

func retryDelay(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	if attempt > 10 {
		attempt = 10
	}
	d := time.Second * time.Duration(1<<uint(attempt-1))
	if d > 15*time.Minute {
		return 15 * time.Minute
	}
	return d
}
