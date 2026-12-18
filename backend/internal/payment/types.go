package payment

import (
	"context"
	"encoding/json"
	"time"
)

type PaymentRequest struct {
	Amount        json.Number    `json:"amount"`
	Currency      string         `json:"currency"`
	PaymentMethod string         `json:"payment_method"`
	Customer      Customer       `json:"customer"`
	Metadata      map[string]any `json:"metadata"`
}
type Customer struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}
type ProviderAction struct {
	Type              string `json:"type"`
	Value             string `json:"value"`
	ProviderName      string `json:"-"`
	ProviderReference string `json:"-"`
}
type PaymentResponse struct {
	ID             string         `json:"id"`
	Status         string         `json:"status"`
	Amount         json.Number    `json:"amount"`
	ProviderAction ProviderAction `json:"provider_action"`
}
type ProviderRequest struct {
	PaymentID      string
	MerchantID     string
	Amount         Amount
	Currency       string
	Method         string
	Customer       Customer
	Metadata       map[string]any
	IdempotencyKey string
}
type Provider interface {
	CreatePayment(context.Context, ProviderRequest) (ProviderAction, error)
}
type Availability interface{ Available() bool }
type Principal struct {
	MerchantID string
	KeyID      string
}
type PaymentRecord struct {
	ProviderName      string         `json:"provider_name,omitempty"`
	ProviderReference string         `json:"provider_reference,omitempty"`
	ID                string         `json:"id"`
	MerchantID        string         `json:"merchant_id"`
	CustomerID        string         `json:"customer_id"`
	CustomerEmail     string         `json:"customer_email"`
	Amount            string         `json:"amount"`
	Currency          string         `json:"currency"`
	PaymentMethod     string         `json:"payment_method"`
	Status            string         `json:"status"`
	ProviderAction    ProviderAction `json:"provider_action"`
	Metadata          map[string]any `json:"metadata"`
	CreatedAt         time.Time      `json:"created_at"`
}
type ExecutionResult struct {
	Payment PaymentRecord
	Replay  bool
}
type Repository interface {
	ExecuteIdempotent(context.Context, string, string, string, func() (PaymentRecord, error)) (ExecutionResult, error)
}

// ProviderStatusReader is implemented by providers that can query the
// authoritative state of an existing payment for reconciliation.
type ProviderStatusReader interface {
	QueryStatus(context.Context, string) (PaymentStatus, error)
}

type ReconciliationCandidate struct {
	PaymentID         string
	MerchantID        string
	ProviderName      string
	ProviderReference string
}

type ReconciliationRepository interface {
	ListReconciliationCandidates(context.Context, int) ([]ReconciliationCandidate, error)
	DeferReconciliation(context.Context, string, string, time.Duration) error
}
