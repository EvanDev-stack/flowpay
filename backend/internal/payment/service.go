package payment

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/mail"
	"regexp"
	"strings"
	"time"
)

var idempotencyKeyPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

var (
	ErrValidation            = errors.New("validation failed")
	ErrProviderUnavailable   = errors.New("payment provider is unavailable")
	ErrPayloadMismatch       = errors.New("idempotency key payload mismatch")
	ErrIdempotencyUnknown    = errors.New("idempotency result is unknown; reconciliation required")
	ErrIdempotencyKeyInvalid = errors.New("idempotency key must be a UUID")
)

type Service struct {
	repo     Repository
	provider Provider
	now      func() time.Time
	newID    func() string
}

func NewService(repo Repository, provider Provider) *Service {
	return &Service{repo: repo, provider: provider, now: time.Now, newID: newPaymentID}
}

func (s *Service) Create(ctx context.Context, principal Principal, key string, req PaymentRequest) (ExecutionResult, error) {
	amount, err := ParseAmount(req.Amount)
	if err != nil {
		return ExecutionResult{}, fmt.Errorf("%w: amount", ErrValidation)
	}
	if req.Metadata == nil {
		return ExecutionResult{}, fmt.Errorf("%w: metadata", ErrValidation)
	}
	if req.Currency != "IDR" {
		return ExecutionResult{}, fmt.Errorf("%w: currency", ErrValidation)
	}
	switch req.PaymentMethod {
	case "QRIS", "BANK_TRANSFER", "E_WALLET", "CREDIT_CARD":
	default:
		return ExecutionResult{}, fmt.Errorf("%w: payment_method", ErrValidation)
	}
	if strings.TrimSpace(req.Customer.ID) == "" {
		return ExecutionResult{}, fmt.Errorf("%w: customer.id", ErrValidation)
	}
	if _, err := mail.ParseAddress(req.Customer.Email); err != nil {
		return ExecutionResult{}, fmt.Errorf("%w: customer.email", ErrValidation)
	}
	if !idempotencyKeyPattern.MatchString(key) {
		return ExecutionResult{}, ErrIdempotencyKeyInvalid
	}
	key = strings.ToLower(key)
	if s.provider == nil {
		return ExecutionResult{}, ErrProviderUnavailable
	}
	canonical, err := json.Marshal(struct {
		Amount        string         `json:"amount"`
		Currency      string         `json:"currency"`
		PaymentMethod string         `json:"payment_method"`
		Customer      Customer       `json:"customer"`
		Metadata      map[string]any `json:"metadata"`
	}{amount.String(), req.Currency, req.PaymentMethod, req.Customer, req.Metadata})
	if err != nil {
		return ExecutionResult{}, fmt.Errorf("%w: request", ErrValidation)
	}
	if s.provider == nil {
		return ExecutionResult{}, ErrProviderUnavailable
	}
	if availability, ok := s.provider.(Availability); ok && !availability.Available() {
		return ExecutionResult{}, ErrProviderUnavailable
	}
	digest := sha256.Sum256(canonical)
	fingerprint := hex.EncodeToString(digest[:])
	return s.repo.ExecuteIdempotent(ctx, principal.MerchantID, key, fingerprint, func() (PaymentRecord, error) {
		id := s.newID()
		if s.provider == nil {
			return PaymentRecord{}, ErrProviderUnavailable
		}
		action, err := s.provider.CreatePayment(ctx, ProviderRequest{PaymentID: id, MerchantID: principal.MerchantID, Amount: amount, Currency: req.Currency, Method: req.PaymentMethod, Customer: req.Customer, Metadata: req.Metadata, IdempotencyKey: key})
		if err != nil {
			return PaymentRecord{}, fmt.Errorf("%w: %v", ErrProviderUnavailable, err)
		}
		if action.Type != "QR_CODE" || strings.TrimSpace(action.Value) == "" || strings.TrimSpace(action.ProviderName) == "" || strings.TrimSpace(action.ProviderReference) == "" {
			return PaymentRecord{}, fmt.Errorf("%w: provider returned an incomplete action or reconciliation identity", ErrProviderUnavailable)
		}
		return PaymentRecord{ID: id, MerchantID: principal.MerchantID, CustomerID: req.Customer.ID, CustomerEmail: req.Customer.Email, Amount: amount.String(), Currency: req.Currency, PaymentMethod: req.PaymentMethod, Status: "PENDING", ProviderAction: action, ProviderName: action.ProviderName, ProviderReference: action.ProviderReference, Metadata: req.Metadata, CreatedAt: s.now()}, nil
	})
}

func newPaymentID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("txn_%d", time.Now().UnixNano())
	}
	return "txn_" + hex.EncodeToString(b)
}
