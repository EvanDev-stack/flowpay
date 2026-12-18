# Stage 7.4–7.8 — Provider, Webhooks, Reconciliation, and Staging Readiness

**Date:** 2026-12-18  
**Scope:** Continue from Stage 7.1–7.3 without changing the frontend, the approved payment contract, or any proposed HTTP operation.

## 7.4 Provider adapter and verified event ingestion

- The existing `payment.Provider` port remains the application boundary. `payment.ProviderStatusReader` is the optional status-inquiry port used by reconciliation.
- Added `internal/provider/sandbox`. It is available only when `PAYMENT_PROVIDER_MODE=sandbox` and `APP_ENV` is `development` or `test`. It returns a deliberately non-settling `FLOWPAY_SANDBOX_ONLY:<payment-id>` value. It is not a usable QRIS payload and cannot move money.
- API startup rejects unknown provider modes and rejects sandbox mode outside development/test. The default mode remains `disabled`.
- Added HMAC-SHA256 callback verification over `<unix-timestamp>.<raw-body>`, constant-time signature comparison, a five-minute timestamp window in the ingestion command, a strict normalized event parser, and a 64 KiB body limit.
- Added `Repository.ApplyProviderEvent`, which stores provider event ID and body hash, verifies that the event's provider matches the payment's recorded provider, and applies the status transition in the same PostgreSQL transaction. A repeated event with the same hash is a no-op; event-ID reuse with different content is rejected.
- `cmd/provider-event` is a controlled stdin-based normalized event ingestion utility. It is not a public callback HTTP endpoint and is not a substitute for a provider-specific webhook adapter.

## 7.5 Transactional outbox and webhook delivery

- Added `webhook_endpoints` and `webhook_deliveries` in migration `003_provider_webhooks_reconciliation.sql`.
- Added an outbox fan-out operation that atomically creates one delivery row per active endpoint and marks the source outbox event as fanned out. Delivery uniqueness is `(endpoint_id,event_id)`.
- Delivery claims use PostgreSQL row locking with `SKIP LOCKED`, leases, retry scheduling, and stable delivery IDs. Multiple worker replicas can claim different deliveries without intentionally processing the same live lease.
- Webhooks are signed with HMAC-SHA256 over `<unix-timestamp>.<raw-request-body>`. Headers: `X-FlowPay-Event-ID`, `X-FlowPay-Delivery-ID`, `X-FlowPay-Timestamp`, and `X-FlowPay-Signature` (`sha256=<hex>`).
- Delivery requires HTTPS. The sender rejects credentials/fragments, private/reserved/loopback/link-local/multicast addresses, disables environment proxies and redirects, and re-resolves/rechecks IPs at dial time to reduce SSRF and DNS-rebinding risk.
- Retry backoff is exponential, begins at one second, and is bounded. Ten failed attempts move a delivery to `FAILED`, which is the dead-letter state. Delivery is at-least-once; merchant consumers must deduplicate using event/delivery IDs.
- `cmd/webhook-add` validates an HTTPS public destination and encrypts the endpoint secret using the server AES-256-GCM key. Endpoint administration/replay HTTP routes remain unimplemented because those routes are still PROPOSED.

## 7.6 Reconciliation

- Added `reconcile_after` and an index for `PENDING`/`UNKNOWN` payments. New payments become candidates after five minutes; old pending/unknown records are backfilled once during migration 003.
- `internal/reconciliation.Worker` obtains due candidates, asks the matching provider's `ProviderStatusReader`, and sends only a recognized terminal provider state through `TransitionPayment`.
- `PENDING`/`UNKNOWN` responses and provider lookup failures are deferred. Terminal transitions are still guarded by the state machine and database row lock; a `SUCCEEDED` transition posts its ledger journal transactionally.
- The sandbox adapter conservatively reports `PENDING` when the worker process has no in-memory state. This prevents separate API/worker processes from falsely marking a payment paid.
- Provider statement ingestion, settlement batch matching, fee/MDR reconciliation, merchant payout, and real provider status inquiry remain pending until a provider and its official sandbox/live specification are selected.

## 7.7 Tests and integration harness

- Added unit tests for sandbox-only actions, HMAC verification/timestamp expiry, normalized provider events, webhook signing/destination policy/2xx handling, outbox retry behavior, CORS preflight, and reconciliation terminal/deferred outcomes.
- Added a PostgreSQL integration test for callback deduplication, content mismatch rejection, atomic transition, and single ledger journal. It is compiled only with the `postgres` build tag and requires a disposable database.
- Existing `integration`-tagged API staging test remains available for create/replay/mismatch against a dedicated staging URL and API key.
- No live provider or staging environment was supplied in this work session; no live integration claim is made.

## 7.8 Local container topology

- Added `backend/Dockerfile` multi-target images for API, worker, migration runner, webhook endpoint registration, and normalized provider event ingestion.
- Expanded `compose.yaml` to run PostgreSQL 16, migration runner, API, and worker. The API is bound to host loopback by default; the worker is not exposed as a network service. Tooling services use the `tools` profile.
- Root `.env.example` and `stage7.env.example` document required local values. Real environments must use a secret manager, TLS reverse proxy, restricted network policy, backup/restore, monitoring, and a reviewed deployment configuration.

## Contract preservation

- No new HTTP routes were added.
- `POST /v1/payments` remains the only APPROVED operation.
- The 88 PROPOSED operations remain PROPOSED and are not silently implemented or promoted.
- The frontend tree and all three OpenAPI files are intended to remain byte-for-byte unchanged from Stage 7.1–7.3.

## Explicit remaining limitations

1. No named/accredited provider adapter (Midtrans, Xendit, bank, card, e-wallet) is implemented. Sandbox only.
2. No inbound provider HTTP callback route is exposed. The normalized HMAC ingestion CLI is an internal integration seam; a provider-specific ingress adapter and contract/security review are still required.
3. PostgreSQL migrations and SQL worker queries were not executed against a live PostgreSQL server in this environment.
4. The pgx-tagged binaries and Docker image build could not be verified because the pinned Go module download was blocked by DNS/network access.
5. `cmd/provider-event` and `cmd/webhook-add` are operational CLIs; there is no dashboard/API administration for endpoints or manual dead-letter replay.
6. Reconciliation does not import settlement files or calculate fees/payouts.
7. Redis/NATS, rate limiting, KMS-backed key management/rotation, distributed tracing, metrics/alerts, backup/restore drills, and PCI/security assessment remain release work.
8. No live provider credentials, provider certification, or staging credentials were supplied.

This stage is implementation-complete as a **sandbox and worker foundation**, not as a real-money gateway. Production or real-money use is blocked until the remaining provider, database, security, regulatory, and operational gates are closed.

## Final contract hardening and verification (2026-12-18)

- Payment service now rejects a provider success response unless it contains a QR action value plus non-empty internal `ProviderName` and `ProviderReference`. This prevents a payment from being persisted without the identifiers required by the reconciliation adapter. Those fields remain excluded from merchant response JSON.
- The CORS documentation clarifies that exact-origin allowlisted preflight is middleware only; `POST /v1/payments` remains the sole registered route and sole APPROVED OpenAPI operation. Cookie credentials/dashboard CSRF are not enabled by this handler.
- Fresh final run: `go test -count=1 ./...` recorded 50 passes, 0 failures, 0 skips; `go test -race -count=1 ./...`, `go vet ./...`, default-tag `go build ./...`, and gofmt check passed. Compose YAML parsed. Frontend `src/` and the three OpenAPI documents were byte-identical to the Stage 7.1–7.3 baseline.
- The staging harness compiled but skipped because no staging URL/API key were provided. Docker is unavailable; pgx module download is blocked by network DNS, so PostgreSQL-tagged binaries, live migrations/queries, Docker images and real provider integration remain unverified.
