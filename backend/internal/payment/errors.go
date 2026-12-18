package payment

import "errors"

var (
	ErrUnauthenticated       = errors.New("unauthenticated")
	ErrIdempotencyExpired    = errors.New("idempotency key expired")
	ErrIdempotencyInProgress = errors.New("idempotency request is in progress")
)
