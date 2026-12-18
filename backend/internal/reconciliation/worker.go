package reconciliation

import (
	"context"
	"errors"
	"fmt"
	"time"

	"flowpay/backend/internal/payment"
)

type Worker struct {
	repo       payment.ReconciliationRepository
	lifecycle  payment.TransitionRepository
	providers  map[string]payment.ProviderStatusReader
	batchSize  int
	retryDelay time.Duration
}

type Result struct{ Checked, Changed, Deferred, Failed int }

func New(repo payment.ReconciliationRepository, lifecycle payment.TransitionRepository, providers map[string]payment.ProviderStatusReader) (*Worker, error) {
	if repo == nil || lifecycle == nil {
		return nil, errors.New("reconciliation repositories are required")
	}
	return &Worker{repo: repo, lifecycle: lifecycle, providers: providers, batchSize: 100, retryDelay: 5 * time.Minute}, nil
}

func (w *Worker) RunOnce(ctx context.Context) (Result, error) {
	var result Result
	candidates, err := w.repo.ListReconciliationCandidates(ctx, w.batchSize)
	if err != nil {
		return result, fmt.Errorf("list reconciliation candidates: %w", err)
	}
	for _, candidate := range candidates {
		result.Checked++
		provider := w.providers[candidate.ProviderName]
		if provider == nil {
			result.Failed++
			_ = w.repo.DeferReconciliation(ctx, candidate.PaymentID, candidate.MerchantID, w.retryDelay)
			continue
		}
		status, queryErr := provider.QueryStatus(ctx, candidate.ProviderReference)
		if queryErr != nil || !payment.IsKnownStatus(status) {
			result.Failed++
			_ = w.repo.DeferReconciliation(ctx, candidate.PaymentID, candidate.MerchantID, w.retryDelay)
			continue
		}
		if status == payment.PaymentPending || status == payment.PaymentUnknown {
			result.Deferred++
			if err = w.repo.DeferReconciliation(ctx, candidate.PaymentID, candidate.MerchantID, w.retryDelay); err != nil {
				result.Failed++
			}
			continue
		}
		transition, transitionErr := w.lifecycle.TransitionPayment(ctx, candidate.MerchantID, candidate.PaymentID, status, "provider_reconciliation", "reconcile_worker")
		if transitionErr != nil {
			result.Failed++
			continue
		}
		if transition.Changed {
			result.Changed++
		}
	}
	return result, nil
}
