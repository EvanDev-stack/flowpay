package payment

import (
	"context"
	"errors"
)

// TransitionStatus delegates persistence, locking, status history and any
// success ledger posting to one repository transaction.
func (s *Service) TransitionStatus(ctx context.Context, merchantID, paymentID string, to PaymentStatus, reason, requestID string) (PaymentTransition, error) {
	if !IsKnownStatus(to) {
		return PaymentTransition{}, ErrInvalidTransition
	}
	repo, ok := s.repo.(TransitionRepository)
	if !ok {
		return PaymentTransition{}, ErrLifecycleUnavailable
	}
	return repo.TransitionPayment(ctx, merchantID, paymentID, to, reason, requestID)
}

var ErrLifecycleUnavailable = errors.New("payment lifecycle repository is unavailable")
