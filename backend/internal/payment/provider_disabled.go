package payment

import "context"

// DisabledProvider is intentionally safe: it never fabricates QR payloads or
// claims a payment was created by a real provider.
type DisabledProvider struct{}

func (DisabledProvider) Available() bool { return false }

func (DisabledProvider) CreatePayment(context.Context, ProviderRequest) (ProviderAction, error) {
	return ProviderAction{}, ErrProviderUnavailable
}
