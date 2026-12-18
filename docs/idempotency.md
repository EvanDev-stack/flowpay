# Idempotency-Key lifecycle and Go backend proposal

**Status: PROPOSED — requires Go/backend-owner approval.** This document defines the intended contract for browser mutations. The current MSW implementation is only a simulation; it is not evidence of backend behavior.

## Client contract

- One `Idempotency-Key` is generated per explicit user intent.
- A retry of the same unresolved intent reuses the same key.
- A distinct intent always receives a new key, even if method, path, and JSON payload are identical.
- The key is scoped by authenticated principal/merchant, HTTP method, normalized route, and key value.
- Each HTTP attempt receives a unique `X-Request-ID`. This is for tracing, not deduplication.
- The frontend does not derive keys from payloads and does not persist keys as long-lived browser credentials.

## Proposed server policy

| Concern | Proposed behavior |
|---|---|
| Required methods | Require key for all non-idempotent mutation endpoints, especially payment/ledger/settlement/withdrawal/API-key operations. |
| Key format | Opaque client-generated UUID; reject empty, malformed, or oversized values with `400 IDEMPOTENCY_KEY_REQUIRED` / `400 IDEMPOTENCY_KEY_INVALID`. |
| Scope | `(principal_id, merchant_id when applicable, HTTP method, normalized route, idempotency_key)`. Tenant isolation is mandatory. |
| Payload fingerprint | Store a cryptographic hash of canonicalized request body plus relevant content type. |
| In-progress duplicate | Return `409 IDEMPOTENCY_IN_PROGRESS` with retry guidance; never run the effect twice. |
| Same key, same payload, completed | Replay the stored HTTP status and response representation; include `Idempotent-Replay: true`. Do not repeat the side effect. |
| Same key, different payload | Reject with `422 IDEMPOTENCY_KEY_BODY_MISMATCH`; do not mutate or overwrite the original record. |
| Retention | Keep completed response records for at least **24 hours** from first terminal completion. |
| Expiry safety | Keep a non-sensitive key tombstone for **7 days** after response-body retention. A request using an expired/tombstoned key is rejected with `409 IDEMPOTENCY_KEY_EXPIRED`; it must not be treated as a new intent. |
| Failed validation/auth | Do not cache validation/auth failures that occur before the mutation is accepted. Return the ordinary 4xx error. |
| Transient server failure | If the server cannot prove whether the transaction committed, preserve an IN_PROGRESS/UNKNOWN state and reconcile internally; do not execute again blindly. |
| Atomicity | Persist idempotency state and the business effect in one transaction or through a transactionally safe outbox/state machine. |
| One-time secrets | Never store or replay raw API/provider secrets. A replay of a secret-creation response returns a redacted representation and a stable reference/status; the secret is available only in the original successful response. |
| Concurrency | Enforce a unique database constraint on the complete scope tuple; do not rely on in-memory locks alone. |

The 24-hour response window and 7-day tombstone are recommendations for review, not backend-approved guarantees. Owners may change them before implementation, but must document the final values.

## Response headers and correlation

- `Idempotent-Replay: true` on a replay; omit or return `false` on the original execution.
- `X-Request-ID: <id>` is sent by the frontend for every HTTP attempt.
- Go should echo `X-Request-ID` in every response and include the same value as `request_id` in error envelopes.
- `X-Request-ID` is not an idempotency key. Multiple request IDs may map to one idempotency key across retries.
- CORS must allow `X-Request-ID`, `Idempotency-Key`, and `X-CSRF-Token`; expose `X-Request-ID` and `Idempotent-Replay` to browser clients.

## Client implementation notes

`src/lib/api/idempotent-request.ts` keeps explicit intent keys in the calling workflow state. Its implicit fallback map is in-memory and scoped by method/path for service callers without explicit keys; new user-facing mutation workflows should pass an explicit key. A page refresh can lose an in-memory key, so backend deduplication is still the authority.

`src/lib/api/client.ts` now adds `X-Request-ID` to REST, CSRF-bootstrap, and download requests. The idempotency key is preserved across retries by `idempotentRequest`; each underlying HTTP attempt gets a fresh request ID.

## Required Go integration tests

1. Two concurrent identical requests with the same scope/key produce exactly one business effect.
2. Same key + same payload returns stored status/body and `Idempotent-Replay: true`.
3. Same key + different payload returns `422 IDEMPOTENCY_KEY_BODY_MISMATCH` and does not mutate.
4. Different keys + identical payloads produce two distinct effects when both intents are valid.
5. Tenant/principal scope prevents cross-merchant replay or data disclosure.
6. In-progress, terminal, expired, and tombstoned key states behave as documented.
7. One-time API-key secret is not persisted in logs, audit payloads, or replay response.
8. A transaction crash between business write and idempotency write cannot cause duplicate execution.

## Stage 6 backend implementation status

`backend/internal/platform/postgres/repository.go` implements the proposed defaults for the approved payment route:

- Scope is `(merchant_id, route, idempotency_key)`; the route is fixed to `POST /v1/payments`.
- The key must be a UUID.
- The request fingerprint is SHA-256 over normalized decimal amount, currency, payment method, customer, and metadata.
- Completed response records are retained for 24 hours; the tombstone window is 7 days after completion.
- A completed request replays the stored payment representation and the HTTP layer emits `Idempotent-Replay: true`.
- A payload mismatch returns `422 IDEMPOTENCY_KEY_BODY_MISMATCH`.
- An uncertain provider result is persisted as `UNKNOWN` and is not automatically executed again.
- The payment row, idempotency response, and outbox event are committed in the same PostgreSQL transaction.

These are implemented defaults, not final architecture approval. The provider adapter must also deduplicate using the supplied key: a database transaction cannot roll back an external provider action if the database commit fails after the provider accepts the request. Full PostgreSQL concurrency and crash-recovery evidence remains outstanding.
