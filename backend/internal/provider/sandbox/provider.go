// Package sandbox contains an explicitly non-settling provider used only for
// local development and automated tests. It never creates a bank/QRIS payment.
package sandbox

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"flowpay/backend/internal/payment"
)

var ErrDisabled = errors.New("sandbox provider is disabled")

type Provider struct {
	enabled bool
	mu      sync.RWMutex
	states  map[string]payment.PaymentStatus
}

func New(enabled bool) *Provider {
	return &Provider{enabled: enabled, states: make(map[string]payment.PaymentStatus)}
}

func (p *Provider) Available() bool { return p.enabled }

func (p *Provider) CreatePayment(_ context.Context, req payment.ProviderRequest) (payment.ProviderAction, error) {
	if !p.enabled {
		return payment.ProviderAction{}, ErrDisabled
	}
	if strings.TrimSpace(req.PaymentID) == "" || strings.TrimSpace(req.MerchantID) == "" {
		return payment.ProviderAction{}, errors.New("sandbox payment identity is incomplete")
	}
	p.mu.Lock()
	p.states[req.PaymentID] = payment.PaymentPending
	p.mu.Unlock()
	return payment.ProviderAction{
		Type:              "QR_CODE",
		Value:             "FLOWPAY_SANDBOX_ONLY:" + req.PaymentID,
		ProviderName:      "sandbox",
		ProviderReference: fmt.Sprintf("sandbox_%s", req.PaymentID),
	}, nil
}

func (p *Provider) QueryStatus(_ context.Context, reference string) (payment.PaymentStatus, error) {
	if !p.enabled {
		return "", ErrDisabled
	}
	paymentID := strings.TrimPrefix(reference, "sandbox_")
	if paymentID == reference || paymentID == "" {
		return "", errors.New("invalid sandbox provider reference")
	}
	p.mu.RLock()
	status, ok := p.states[paymentID]
	p.mu.RUnlock()
	if !ok {
		// The sandbox API and worker may run in separate processes. An unknown
		// in-memory state is conservatively PENDING, never SUCCEEDED.
		return payment.PaymentPending, nil
	}
	return status, nil
}

// SetStatus is intentionally an in-process test/development control. No HTTP
// endpoint exposes it, and it must never be used as evidence of real settlement.
func (p *Provider) SetStatus(paymentID string, status payment.PaymentStatus) error {
	if !p.enabled {
		return ErrDisabled
	}
	if !payment.IsKnownStatus(status) {
		return payment.ErrInvalidTransition
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if _, ok := p.states[paymentID]; !ok {
		return payment.ErrPaymentNotFound
	}
	p.states[paymentID] = status
	return nil
}
