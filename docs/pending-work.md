# Pending work after Stage 7.4–7.8

## Current implementation status

| Area | Status | Evidence / boundary |
|---|---|---|
| Go backend foundation | Implemented | `backend/`; default Go tests/build/vet pass locally |
| PostgreSQL migrations | Source implemented; runtime not verified | Ordered migrations 001–003; runtime database unavailable here |
| Payment state machine | Implemented in source | Go transition rules, PostgreSQL trigger, append-only status history |
| Double-entry success journal | Implemented in source; DB runtime not verified | Exact decimal debit/credit journal in same transaction as status/outbox |
| Provider abstraction | Implemented | `payment.Provider` and `ProviderStatusReader` ports |
| Sandbox provider | Implemented; non-settling only | Returns `FLOWPAY_SANDBOX_ONLY:` marker; enabled only for APP_ENV development/test |
| Provider callback verification | Implemented as internal ingestion seam | HMAC-SHA256, timestamp window, strict event parser, DB event dedupe; no public HTTP callback route |
| Transactional outbox fan-out | Implemented in source | Claims outbox rows with locking and creates unique endpoint delivery rows |
| Webhook delivery/retry/DLQ | Implemented in source | HTTPS-only SSRF-aware sender, HMAC signature, leases, exponential retry, FAILED terminal state |
| Reconciliation worker | Implemented against status-reader port | Polls due PENDING/UNKNOWN payments and applies terminal states via trusted lifecycle boundary |
| Provider settlement reconciliation | Not implemented | No provider selected, no statement format, no settlement account/fee contract |
| Container topology | Source configured | PostgreSQL, migration runner, API, worker, optional tools in Compose; Docker build not executed here |
| PostgreSQL runtime | Not verified | No server/container available and pgx module download blocked |
| Live provider/staging | Not run | No provider choice, credentials, staging URL, or verified database supplied |

## Blocking work before any real-money use

1. Select an appropriately licensed/accredited provider and obtain current official API, sandbox, idempotency, callback signature, inquiry, refund, settlement, and certification documentation.
2. Implement that provider's actual adapter: create payment, query status, map provider status, preserve provider reference, classify timeout/unknown outcomes, and verify callback signing exactly as documented by the provider.
3. Add an approved inbound callback route or a separately reviewed ingress adapter. Do not expose an untracked HTTP route or promote a PROPOSED API operation without contract approval.
4. Run migrations 001–003 on a dedicated disposable PostgreSQL instance. Run `go test -tags postgres ./integration`, concurrency tests, rollback tests, and crash-recovery tests.
5. Build all `postgres`-tagged binaries and Docker targets in a network-enabled CI runner; pin dependencies and commit `go.sum`.
6. Run the API staging harness with a provider sandbox, then capture sanitized request IDs, response statuses, replay behavior, callback verification, ledger balance, and webhook delivery evidence.
7. Add settlement statement ingestion, provider-vs-ledger reconciliation, fee/MDR policy approval, merchant settlement/payout controls, and dual-control approval.
8. Add secret-manager/KMS integration and key rotation, rate limiting, alerting, metrics, tracing, database backups/restore drills, incident response, and independent security review.
9. Obtain legal/regulatory and PCI scope assessment before processing real payment credentials or funds. Do not claim PCI DSS compliance without independent assessment and applicable controls.
10. Obtain approval for all 88 PROPOSED HTTP operations before implementing them. `POST /v1/payments` remains the only APPROVED operation.

## Frontend and contract integration

- All 88 PROPOSED operations remain PROPOSED; no fabricated production behavior was introduced.
- Dashboard auth/session/CSRF/RBAC/profile endpoints remain PROPOSED and are not implemented in the Go API.
- `VITE_ENABLE_SSE` remains disabled until SSE is approved, authenticated, and tested in staging.
- Keep all provider credentials, PII keys, webhook secrets, and merchant API keys server-side; never place them in `VITE_*` variables.

## Local verification still required

```bash
# In backend/ after dependency access is available
go mod download
go test -count=1 ./...
go test -race ./...
go vet ./...
go build -tags postgres ./cmd/api ./cmd/worker ./cmd/migrate ./cmd/webhook-add ./cmd/provider-event
go test -tags postgres ./integration

# In repository root, with Docker and a disposable .env configured
docker compose config
docker compose up --build -d
docker compose ps
docker compose logs --no-color migrate api worker
```

Set `FLOWPAY_TEST_DATABASE_URL` to a dedicated disposable PostgreSQL database for database integration tests. Set `FLOWPAY_STAGING_URL` and `FLOWPAY_STAGING_API_KEY` only for a dedicated non-production Go staging instance. Never use production credentials or data for these tests.

## Release gate

FlowPay is **not live-integrated and not production-ready for real-money processing**. The code now contains a sandbox adapter, callback verification boundary, outbox/webhook worker, and reconciliation worker, but actual provider integration, PostgreSQL runtime proof, staging evidence, settlement, compliance, and operational sign-off remain mandatory.
