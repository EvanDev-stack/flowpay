# Stage 5 test and verification report

**Date:** 2026-12-17  
**Source:** `193188868cb64d5393034a717aa9d0bc.zip`

## Executed checks

| Check | Result | Evidence |
|---|---|---|
| ZIP integrity | PASS | Archive test returned no corrupt member |
| OpenAPI YAML parse | PASS | All three OpenAPI YAML files parsed |
| OpenAPI count | PASS | APPROVED 1/1, PROPOSED 72/88, DEPRECATED 0/0 (paths/operations) |
| Endpoint registry comparison | PASS | 89/89 OpenAPI method/path pairs match `OPERATIONS`; no extra registry pair |
| Route structure inventory | PASS (static) | 34 user-facing routes identified: 7 public + 14 merchant + 13 admin; 39 route TSX files including shell/index/root |
| Specialized page mapping | PASS (static) | 25 specialized dashboard mappings plus 2 purpose-built overview pages; generic resource page remains only fallback |
| Source-level environment/security review | REVIEWED | Static review only; see `audit-report.md` |

## Not executed in Stage 5 runtime

The execution environment did not contain Bun or `node_modules`, and no Go staging backend was supplied. Therefore these commands were **not run** after Stage 5 edits:

- Global `tsc --noEmit` was attempted but stopped before project checking because `vite/client` and `vitest/globals` type definitions are unavailable without installed dependencies.\n- `bun run lint`
- `bun run test`
- `bun run build`
- `bun run test:production`
- Any browser E2E / accessibility suite
- Any Go staging integration suite

The prior `docs/audit-report.md` recorded 203 passing Vitest tests across 19 files for an earlier snapshot. That is historical project-reported evidence and must not be represented as a Stage 5 test result.

## Required project-environment verification

Run from the repository root after installing exactly from `bun.lock`:

```bash
bun install --frozen-lockfile
bun run lint
bun run test
bun run build
bun run test:production
```

Then execute the Go staging scenarios in `backend-integration-checklist.md`. Save raw command output and the staging build/version in the release evidence.

---

# Stage 6 Go backend verification

**Date:** 2026-12-17  
**Scope:** Go backend foundation under `backend/`.

## Executed

| Command / check | Result | Notes |
|---|---|---|
| `go test ./...` (from `backend/`) | PASS | Payment amount/domain tests and HTTP handler tests passed; no PostgreSQL server required. |
| `go test -race ./...` | PASS | All Go packages passed under the race detector. |
| `go vet ./...` | PASS | No vet findings. |
| `go build ./...` | PASS | Default-tag source build; it does not link the pgx driver and is not the deployable PostgreSQL binary. |
| `go test -tags integration ./integration` | COMPILED / SKIPPED | Test harness compiled; skipped because `FLOWPAY_STAGING_URL` and `FLOWPAY_STAGING_API_KEY` were not supplied. |

## Tests added

The backend contains 14 local unit/HTTP tests plus one staging integration test (compiled but skipped without staging configuration).

- Decimal parsing preserves exact decimal precision and rejects zero, negative, exponent, malformed, and over-precision values.
- Same merchant/key/payload replays the same payment without a second provider call.
- Same key with changed payload is rejected; equivalent decimal representations normalize to the same fingerprint.
- Concurrent identical requests execute the provider once in the in-memory concurrency test.
- Uncertain provider failure is not blindly retried; disabled provider does not reserve an idempotency key.
- HTTP handler returns numeric `amount`, emits `Idempotent-Replay: true`, requires bearer authentication, emits request correlation, rejects unknown CORS origins, and does not echo a submitted API key.
- AES-GCM encryption/decryption authenticates ciphertext and rejects tampering.

## Blocked / not verified

- `go build -tags postgres ./cmd/api` could not be completed because `go.sum` cannot be generated without downloading `github.com/jackc/pgx/v5`; `go mod download github.com/jackc/pgx/v5@v5.7.2` failed because DNS/network access to `proxy.golang.org` is unavailable.
- PostgreSQL migration was not applied; no PostgreSQL service or credentials were supplied.
- PostgreSQL concurrency, locking, rollback, and crash-recovery tests were not executed.
- Real provider sandbox tests and live staging integration were not executed.
- Frontend Bun/TypeScript/ESLint/Vitest/build commands were not rerun in this Go-only change; Bun and installed frontend dependencies are not present in the environment.

Do not interpret local fake-provider tests as a real payment-provider integration result.

---

# Stage 7.1–7.3 verification report

**Date:** 2026-12-17  
**Scope:** Go PostgreSQL migration runner, payment lifecycle domain, ledger domain, and PostgreSQL adapter source.

## Commands executed in this environment

| Command | Result | Evidence / limitation |
|---|---|---|
| `go test -count=1 ./...` (from `backend/`) | PASS | 34 test cases passed; 0 failed; 0 skipped across default-tag packages, including lifecycle, ledger, and migration parser tests |
| `go vet ./...` (from `backend/`) | PASS | Exit code 0; no findings |
| `go build ./...` (from `backend/`) | PASS | Exit code 0; default-tag source build only; PostgreSQL driver is build-tagged |
| PyYAML parse of `compose.yaml` | PASS | Parsed `postgres` service definition |
| Embedded migration SQL parser tests | PASS | Both `001_core.sql` and `002_payment_lifecycle_ledger.sql` split into statements without breaking dollar-quoted PL/pgSQL bodies |
| `go test -race ./...` | NOT VERIFIED | Command exceeded the execution timeout while race-instrumented packages were compiling; no pass is claimed |
| `go build -tags postgres ./cmd/api ./cmd/migrate` | BLOCKED | Pinned pgx module could not be downloaded |
| `go test -tags postgres ./integration -run TestPostgres` | NOT RUN | Requires pgx module and a disposable PostgreSQL database |

## New default-tag tests

- Payment state transition matrix, including terminal-state and unknown-target rejection.
- Same-state transition idempotency.
- Application service delegation and rejection of unsupported target state.
- Deterministic success journal identity.
- Exact debit/credit balance validation and rejection of unequal totals.
- Rejection of zero, negative, malformed, exponent, over-precision, and out-of-range decimal amounts.
- Migration statement splitting across quoted strings, comments, and dollar-quoted PostgreSQL function bodies.
- Parsing of every embedded migration file.

## PostgreSQL integration tests supplied but not executed

`backend/integration/postgres_ledger_test.go` (build tag `postgres`) verifies on a real disposable database:

- Apply migrations through the checksum/advisory-lock runner.
- `PENDING -> SUCCEEDED` updates version and writes append-only status history.
- Payment success writes exactly two equal-value ledger entries and one journal.
- Repeating `SUCCEEDED` does not duplicate status history or ledger posting.
- `SUCCEEDED -> FAILED` and direct database terminal-state regression are rejected.
- Posted ledger entries cannot be modified.
- An unbalanced journal cannot commit as `POSTED`.

They require `FLOWPAY_TEST_DATABASE_URL` and a network-enabled Go environment that can download the pinned pgx module. These test cases must be run before considering PostgreSQL integration verified.

## External systems not available

- No PostgreSQL server, Docker daemon, or `psql` binary was available.
- DNS/network access to `proxy.golang.org` was blocked, so pgx could not be downloaded and no `go.sum` was generated in this environment.
- No provider sandbox or Go staging credentials were supplied.
- Frontend Bun/TypeScript/Vitest/build commands were not rerun because this Stage 7 slice changed backend/docs only and Bun dependencies are not installed here.

---

# Stage 7.4–7.8 verification report

**Date:** 2026-12-18  
**Scope:** Sandbox provider, provider callback signature/event parser, reconciliation worker, webhook sender/outbox worker, CORS preflight, and migration 003 source.

## Commands executed

| Command | Result | Evidence / limitation |
|---|---|---|
| `go test ./...` (from `backend/`) | PASS | Default-tag test packages passed, including new sandbox, signature, reconciliation, webhook, outbox, and CORS tests |
| `go test -race ./...` (from `backend/`) | PASS | Race-instrumented tests completed with no race reports |
| `go vet ./...` (from `backend/`) | PASS | Exit code 0 |
| `go build ./...` (from `backend/`) | PASS | Default-tag source build only; PostgreSQL driver remains build-tagged |
| `go test -tags integration ./integration` | PASS / test skipped | Harness compiled; staging test skipped because staging URL and API key were not supplied |
| Migration parser test | PASS | Embedded SQL parser accepts migration 003 including its transaction boundaries |
| Compose YAML parse | PASS | Service definitions parsed with PyYAML; this does not execute Docker Compose or build images |
| `go test -tags postgres ./integration` | BLOCKED | Missing `go.sum` entry because pgx module download failed due DNS/network denial to `proxy.golang.org` |
| `go build -tags postgres ...` | NOT VERIFIED | Same pgx dependency download blocker |
| PostgreSQL migrations/integration tests | NOT RUN | No PostgreSQL server, Docker daemon, or database DSN available |
| Live provider callback/webhook/staging | NOT RUN | No provider contract/credentials or staging endpoint available |
| Frontend lint/tests/build | NOT RUN | Frontend source was not modified; Bun dependencies are unavailable in this execution environment |

## New test coverage

- Sandbox mode produces an explicit non-settling marker; disabled sandbox cannot create a payment.
- Provider HMAC signature accepts valid body/timestamp, rejects body tampering, and rejects stale timestamps.
- Reconciliation only transitions terminal provider states; pending states are deferred.
- Webhook destination validation rejects non-HTTPS, credentials, loopback/private and reserved ranges.
- Webhook sender signs the exact raw request body and accepts only 2xx responses.
- Outbox worker marks success, applies bounded exponential retry, and does not persist arbitrary provider/destination error strings.
- CORS preflight accepts only the configured origin, POST, and explicit request headers.
- PostgreSQL integration test source covers provider event deduplication, payload mismatch rejection, atomic transition, and single journal. It remains unexecuted until a disposable PostgreSQL database and pgx dependency are available.

## Important interpretation

A passing default-tag Go test suite proves local code paths and interfaces only. It does not prove SQL correctness on a running PostgreSQL instance, Docker image buildability, provider certification, signed callback interoperability with a named provider, webhook reachability in production, or live money movement. Those remain release gates.

# Stage 7.4–7.8 final verification rerun

**Date:** 2026-12-18  
**Scope:** Final source audit after provider identity enforcement and CORS documentation reconciliation.

| Command / check | Result | Evidence / limitation |
|---|---|---|
| `go test -count=1 ./...` | PASS | JSON event count: 50 test/subtest passes, 0 failures, 0 skips across 10 tested packages. |
| `go test -race -count=1 ./...` | PASS | All 10 tested packages pass under the race detector. |
| `go vet ./...` | PASS | Exit code 0; no findings. |
| `go build ./...` | PASS | Default build tags only; this does not compile the pgx-tagged runtime binaries. |
| `go test -tags integration -v ./integration` | COMPILED / SKIPPED | The staging test skipped because `FLOWPAY_STAGING_URL` and `FLOWPAY_STAGING_API_KEY` were not supplied. |
| `gofmt -l cmd internal migrations` | PASS | No unformatted Go files. |
| PyYAML parse of root `compose.yaml` | PASS | Parsed `postgres`, `migrate`, `api`, `worker`, `webhook-add`, and `provider-event` services. |
| Frontend tree comparison against Stage 7.1–7.3 baseline | PASS | `src/` is unchanged. |
| OpenAPI comparison against Stage 7.1–7.3 baseline | PASS | `openapi.approved.yaml`, `openapi.proposed.yaml`, and `openapi.deprecated.yaml` are byte-identical. |
| HTTP route inventory | PASS | Only `POST /v1/payments` is registered; CORS `OPTIONS` is middleware preflight only. |

## Final blockers (not locally verifiable)

- Docker is not installed in this environment; Compose could be parsed as YAML but `docker compose config`, image builds, and service startup were not run.
- No PostgreSQL server is available. Migration application, SQL query execution, transaction/locking behavior, and the `postgres`-tagged integration suite remain unverified.
- The pinned `github.com/jackc/pgx/v5` dependency could not be downloaded because DNS/network access to `proxy.golang.org` is blocked. No deployable pgx-tagged binary is claimed.
- No named provider, provider documentation, sandbox credentials, callback endpoint, or staging account was supplied. The sandbox is deliberately non-settling and does not emulate a successful real payment.
- The one staging test is present and compiles under its build tag, but was skipped for missing staging URL/key.

The provider service now rejects any adapter result missing its internal provider name or provider reference; these identifiers are required for reconciliation and are intentionally omitted from the merchant response. The API documentation now correctly describes the narrow allowlisted `POST` CORS preflight middleware without treating it as an OpenAPI operation.
