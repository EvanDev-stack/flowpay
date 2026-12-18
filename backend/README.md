# FlowPay Go Backend

This is the Go backend foundation for the FlowPay monorepo. It implements only the single currently APPROVED operation: `POST /v1/payments`. The 88 PROPOSED operations remain unimplemented and are not promoted to approved contracts.

## Architecture

- Go 1.23 HTTP API using `net/http`.
- Modular boundaries: `internal/payment`, `internal/httpapi`, and `internal/platform/postgres`.
- PostgreSQL persistence through `database/sql` and the pgx stdlib driver.
- Payment creation is delegated through a provider interface. The default `disabled` mode returns `503 PROVIDER_UNAVAILABLE`; opt-in development/test sandbox mode returns only a `FLOWPAY_SANDBOX_ONLY:` marker, never a real payment QR payload. The sandbox also supplies an internal provider name/reference so reconciliation can be exercised without a real payment.
- Provider adapters must return a non-empty internal provider name and provider reference for every created payment. These values are stored for reconciliation and are not exposed in the merchant response.
- Stage 7 adds normalized signed provider-event ingestion through the `cmd/provider-event` operator utility, not a public callback HTTP route. A provider-specific HTTP callback adapter remains unimplemented until a provider is selected.
- Payment, idempotency response, and outbox event are persisted in one PostgreSQL transaction. The provider adapter must honor the same idempotency key because an external provider effect cannot be rolled back if a database commit fails.
- Merchant API keys are high-entropy bearer secrets. Only SHA-256 hashes are stored.

## Requirements

- Go 1.23+
- PostgreSQL 15+ (Compose example pins PostgreSQL 16)
- Network access to download `github.com/jackc/pgx/v5` when building the PostgreSQL-tagged binary
- Docker Compose for the local PostgreSQL service
- pgx module download access for the PostgreSQL-tagged API and migration runner

## Local setup

From `backend/`:

```bash
go mod download
go test ./...
go vet ./...
go build -tags postgres ./cmd/api
```

Start a local PostgreSQL 16 instance from the monorepo root:

```bash
cp stage7.env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a strong local-only value.
docker compose up --build -d
```

Apply all ordered migrations with checksum tracking:

```bash
cd backend
go run -tags postgres ./cmd/migrate
```

The migration runner uses a PostgreSQL advisory lock, applies each migration in a transaction, records a SHA-256 checksum, rejects edited historical migrations, and safely skips already-applied files. It includes both `001_core.sql` and `002_payment_lifecycle_ledger.sql`.

Create a merchant record using an approved onboarding process, then generate a key:

```bash
go run ./cmd/keygen
```

The command prints a `sk_test_` raw key once and a SQL statement containing only its hash. Replace `<MERCHANT_ID>` in that statement with the existing merchant ID, then execute it. Do not put the raw key in source control, frontend variables, or logs. Generate a 32-byte key once with `openssl rand -base64 32`, then store and reuse it in a server secret manager. `PII_ENCRYPTION_KEY` must remain stable across restarts and deployments; losing it makes encrypted customer emails, provider actions, and idempotency replay records unreadable. Customer email, provider action payload, and replay record are encrypted with AES-256-GCM before storage. Merchant-supplied metadata remains JSONB and must not contain passwords, API keys, card data, or other secrets.

Run the API after setting:

```bash
export DATABASE_URL='postgres://...'
export HTTP_ADDR=':8080'
export ALLOWED_ORIGINS='https://dashboard.example.com'
export PAYMENT_PROVIDER_MODE='disabled'
export PII_ENCRYPTION_KEY='<stable-base64-key-from-secret-manager>'
go run -tags postgres ./cmd/api
```

The API defaults to provider mode disabled. For local-only API tests, explicitly set `APP_ENV=development` and `PAYMENT_PROVIDER_MODE=sandbox`; responses contain a `FLOWPAY_SANDBOX_ONLY:` marker and cannot move money. The PostgreSQL build requires the pinned pgx module to be downloaded first; the standard `go build ./...` command deliberately excludes the tagged driver and is only a source compilation check, not the deployable binary. Unknown provider modes fail startup, and sandbox mode is rejected outside development/test.

## Approved request

```http
POST /v1/payments
Authorization: Bearer <merchant-api-key>
Idempotency-Key: 00000000-0000-4000-8000-000000000001
Content-Type: application/json
X-Request-ID: req-client-generated
```

```json
{
  "amount": 150000.00,
  "currency": "IDR",
  "payment_method": "QRIS",
  "customer": { "id": "cust_123", "email": "customer@example.com" },
  "metadata": { "order_id": "ORD-998877" }
}
```

The response schema remains the approved OpenAPI schema. Error envelopes and error-code mappings are provisional because the approved blueprint did not specify them.

## Idempotency policy in this implementation

- Scope: merchant + fixed route + UUID key.
- Fingerprint: SHA-256 of normalized decimal amount, currency, method, customer, and metadata.
- Completed response body retention: 24 hours.
- Tombstone retention: at least 7 days after response-body expiry; expired keys are rejected, never treated as new intents. Tombstones are not purged by this slice.
- Same key + same fingerprint: stored payment is replayed with `Idempotent-Replay: true`.
- Same key + different fingerprint: `422 IDEMPOTENCY_KEY_BODY_MISMATCH`.
- Provider outcome uncertainty: persist `UNKNOWN`; do not retry provider execution blindly.
- A provider adapter must support idempotency and use the supplied key for provider-side deduplication.

The retention values are implemented defaults but remain subject to backend-owner approval, as the policy document is still PROPOSED.

## Tests

```bash
go test ./...
go test -race ./...
go test -v -tags integration ./integration
go test -v -tags postgres ./integration -run 'TestPostgres'
```

The payment API staging test requires `FLOWPAY_STAGING_URL` and `FLOWPAY_STAGING_API_KEY`. It refuses hosts that are not named staging, localhost, or 127.0.0.1. It exercises create, replay, and payload mismatch against a dedicated staging API. Do not point it at production. The PostgreSQL lifecycle/ledger integration tests require `FLOWPAY_TEST_DATABASE_URL` pointing to a dedicated disposable PostgreSQL database; they apply migrations and insert unique test records. Do not use production data or credentials.

## Stage 7 payment core

The Stage 7.1–7.3 slice adds:

- Ordered, embedded PostgreSQL migrations with advisory locking and immutable SHA-256 migration checksums (`cmd/migrate`).
- Payment lifecycle transition rules: `PENDING -> SUCCEEDED|FAILED|CANCELLED|UNKNOWN` and `UNKNOWN -> SUCCEEDED|FAILED|CANCELLED`; terminal states cannot move backward. Same-state retries are no-ops.
- Database-enforced transition guard, monotonically increasing payment version, and append-only status history containing reason and request correlation ID.
- Exact-decimal ledger journal construction. A successful payment debits provider clearing (asset) and credits merchant payable (liability) for the gross amount. Fees are not calculated until an approved fee contract exists.
- Atomic payment transition, status event, ledger journal, and outbox insert in one PostgreSQL transaction.
- Database constraints/triggers that reject unbalanced journals, cross-currency entries, and mutations to posted journals/entries.

`Service.TransitionStatus` is an internal application method only. No PROPOSED HTTP status endpoint was added or promoted. A trusted, signature-verified provider callback/reconciliation worker must call it after those modules are implemented.

## Stage 7.4–7.8 modules now present

- Development/test-only non-settling sandbox provider and `ProviderStatusReader` port.
- HMAC-SHA256 normalized provider event verification, timestamp checks, strict parsing, and transactionally deduplicated provider events. `cmd/provider-event` is an internal stdin tool, not a public callback route.
- Outbox fan-out, encrypted webhook endpoint secrets, signed HTTPS webhook delivery, leased retries, and `FAILED` dead-letter state.
- Provider status reconciliation worker for due PENDING/UNKNOWN payments.
- `cmd/worker`, `cmd/webhook-add`, and Docker Compose/Dockerfile targets for PostgreSQL, migrations, API, worker, and optional operational tools.

## Still not implemented or not verified

- Named/licensed live provider adapter (QRIS/bank/e-wallet/card), official provider callback ingress, statement import, settlement, fees/MDR, refunds, disputes, merchant payout, and provider certification.
- Dashboard session login/register/logout, cookie auth, CSRF, profile, and RBAC endpoints. Those remain PROPOSED.
- Manual webhook DLQ replay, endpoint update/secret rotation UI, rate limiting, KMS integration, operational metrics, distributed tracing, alerting, backup/restore drills, and security/compliance assessment.
- PostgreSQL migration/worker runtime tests, pgx-tagged binaries, Docker image build, and live staging evidence. The pgx module could not be downloaded in this environment.

Do not describe this backend as live-integrated or production-ready for real-money processing until provider, database, staging, legal/compliance, and operational release gates are complete.

## Stage 7.4–7.8: provider sandbox, webhook worker, and reconciliation

The next modules are now present in source:

- `internal/provider/sandbox` is non-settling and returns the visible `FLOWPAY_SANDBOX_ONLY:` marker. Enable it only with `PAYMENT_PROVIDER_MODE=sandbox` and `APP_ENV=development` or `test`. Production defaults to `disabled`.
- `internal/provider/signature` verifies provider HMAC-SHA256 signatures over `<unix-timestamp>.<raw-body>` and parses a strict normalized event format.
- `Repository.ApplyProviderEvent` deduplicates provider event IDs and atomically applies trusted payment transitions with ledger/outbox effects.
- `internal/outbox` and `internal/webhook` fan out outbox events, sign merchant notifications, enforce HTTPS/public destinations, retry failures, and send terminal failures to the `FAILED` dead-letter state.
- `internal/reconciliation` checks due PENDING/UNKNOWN payments through `ProviderStatusReader`; only terminal provider results advance payment status.
- `cmd/worker` runs outbox and reconciliation loops. `cmd/webhook-add` registers a webhook endpoint while encrypting its secret. `cmd/provider-event` ingests a normalized signed event from stdin. Neither CLI creates a public API route.

### Compose deployment (local only)

From the repository root:

```bash
cp stage7.env.example .env
# Replace POSTGRES_PASSWORD and make the DATABASE_URL password match it.
# Generate the 32-byte encryption key with: openssl rand -base64 32
# Put that value in PII_ENCRYPTION_KEY. Do not commit .env.
docker compose config
docker compose up --build -d
docker compose ps
docker compose logs --no-color migrate api worker
```

The sample sets `APP_ENV=development` and `PAYMENT_PROVIDER_MODE=sandbox`. Change this to `APP_ENV=production` and `PAYMENT_PROVIDER_MODE=disabled` outside local testing unless a reviewed provider adapter is configured. The API host port binds to `127.0.0.1` by default. Put a reviewed TLS reverse proxy and firewall in front before any shared staging use.

Generate a merchant API key only after provisioning an ACTIVE merchant. `go run ./cmd/keygen` prints the raw key once and a SQL statement containing its hash. Never put the raw key in the frontend or logs.

### Registering a webhook endpoint

Set `MERCHANT_ID`, `WEBHOOK_URL` (HTTPS public endpoint), and `WEBHOOK_SECRET` (base64 for at least 32 random bytes) in the local secret environment, then run `docker compose run --rm webhook-add` (the service is under the `tools` profile). The secret is encrypted at rest with `PII_ENCRYPTION_KEY`. Endpoint configuration is operational CLI-only; no PROPOSED dashboard endpoint was activated.

The webhook HMAC header is `X-FlowPay-Signature: sha256=<hex>` and signs `<X-FlowPay-Timestamp>.<raw-body>`. Verify with constant-time HMAC comparison and enforce a timestamp window. Deduplicate using `X-FlowPay-Event-ID` or `X-FlowPay-Delivery-ID`; delivery is at-least-once.

### Provider callback ingestion boundary

`cmd/provider-event` consumes a strict normalized JSON payload from stdin containing `event_id`, `payment_id`, and `status`. It requires `PROVIDER_NAME`, `PROVIDER_CALLBACK_SECRET`, `PROVIDER_CALLBACK_TIMESTAMP`, and `PROVIDER_CALLBACK_SIGNATURE`. The callback secret must be at least 32 bytes when decoded from base64. This is an internal CLI seam, not a provider-specific HTTP receiver. With an event JSON file and matching signature environment values, run `docker compose run --rm -T provider-event < event.json`. A named provider still requires its official callback adapter and a reviewed ingress method.

### Integration tests

```bash
# Standard library/default-tag tests
cd backend
go test -count=1 ./...
go test -race ./...
go vet ./...
go build ./...

# PostgreSQL/provider event integration; requires pgx module access and a disposable DB
FLOWPAY_TEST_DATABASE_URL='postgres://.../flowpay_test?sslmode=disable' go test -tags postgres ./integration

# API staging harness; use a dedicated non-production staging instance only
FLOWPAY_STAGING_URL='https://your-staging-host' FLOWPAY_STAGING_API_KEY='sk_test_...' go test -tags integration ./integration
```

No live provider adapter is included. The sandbox marker must never be presented to a customer as a real QR/payment instruction. PostgreSQL and provider-specific integration must be verified before real-money use.
