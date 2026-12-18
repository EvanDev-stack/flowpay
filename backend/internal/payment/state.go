package payment

import (
	"context"
	"errors"
)

type PaymentStatus string

const (
	PaymentPending   PaymentStatus = "PENDING"
	PaymentSucceeded PaymentStatus = "SUCCEEDED"
	PaymentFailed    PaymentStatus = "FAILED"
	PaymentCancelled PaymentStatus = "CANCELLED"
	PaymentUnknown   PaymentStatus = "UNKNOWN"
)

var (
	ErrPaymentNotFound   = errors.New("payment not found")
	ErrInvalidTransition = errors.New("payment status transition is not allowed")
)

func IsKnownStatus(status PaymentStatus) bool {
	switch status {
	case PaymentPending, PaymentSucceeded, PaymentFailed, PaymentCancelled, PaymentUnknown:
		return true
	default:
		return false
	}
}

// CanTransition describes the only state changes accepted by the payment
// lifecycle. Repeating the current state is an idempotent no-op.
func CanTransition(from, to PaymentStatus) bool {
	if !IsKnownStatus(from) || !IsKnownStatus(to) {
		return false
	}
	if from == to {
		return true
	}
	switch from {
	case PaymentPending:
		return to == PaymentSucceeded || to == PaymentFailed || to == PaymentCancelled || to == PaymentUnknown
	case PaymentUnknown:
		return to == PaymentSucceeded || to == PaymentFailed || to == PaymentCancelled
	default:
		return false
	}
}

type PaymentTransition struct {
	PaymentID string
	From      PaymentStatus
	To        PaymentStatus
	Changed   bool
	Version   int64
}

type TransitionRepository interface {
	TransitionPayment(ctx context.Context, merchantID, paymentID string, to PaymentStatus, reason, requestID string) (PaymentTransition, error)
}

// ProviderEventApplier is a durable deduplication boundary for verified
// provider callbacks. It must atomically store the event and payment transition.
type ProviderEventApplier interface {
	ApplyProviderEvent(ctx context.Context, providerName, eventID, paymentID, payloadHash string, to PaymentStatus, requestID string) (PaymentTransition, bool, error)
}
