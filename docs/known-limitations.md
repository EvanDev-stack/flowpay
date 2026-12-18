# Known limitations — Stage 5 and Stage 6

> The first ten items describe the historical Stage 5 frontend snapshot; the Stage 6 backend addendum follows.

1. No Go backend, staging URL, or non-production credentials were included. Live integration is unverified.
2. All dashboard/auth/profile/contact/SSE endpoints remain PROPOSED except the single approved server-to-server `POST /v1/payments`.
3. The Go backend has not approved the proposed 24-hour idempotency result retention and 7-day tombstone.
4. Generic `apiRequest<T>` casts JSON without runtime schema validation. Workflow services generally validate with Zod, but overview and contact are gaps.
5. Error parsing currently handles `code`, `message`, and `request_id`; field-level validation detail shape is not modeled consistently.
6. UI audit was static. Full interaction tests across every control and browser viewport, keyboard-only, and screen-reader checks remain.
7. No live dependency CVE scan, DAST, penetration test, or formal PCI/security compliance assessment was performed.
8. SSE remains disabled by default and is not tested against a live event source.
9. `GenericResourcePage` remains as a fallback for an unregistered dashboard key, although current dashboard routes map to dedicated pages or purpose-built overview pages.
10. Historical test counts in earlier reports are not Stage 5 test evidence.

## Stage 6 backend limitations (historical; updated by the Stage 7 addendum below)

- Only the single APPROVED operation `POST /v1/payments` is implemented. The 88 PROPOSED operations remain proposals and are not implemented or promoted.
- The provider adapter is deliberately disabled. Payment creation returns `503 PROVIDER_UNAVAILABLE`; no real QR code, bank transfer, wallet, or card payment is created.
- The Go API uses a pgx driver behind the `postgres` build tag. Go module download was unavailable in the current environment, so the tagged production binary and PostgreSQL connection were not built or exercised here.
- The migration was inspected but not applied to a live PostgreSQL server. `customer_email`, provider action payloads, and idempotency replay records are encrypted with AES-256-GCM; merchant-supplied metadata remains JSONB and must not contain secrets or sensitive card data.
- Unit and HTTP tests use test doubles for the repository/provider. They do not prove PostgreSQL locking, transaction crash recovery, or external provider behavior.
- The ledger tables are schema foundation only. There is no ledger posting or balance service yet.
- The transactional outbox row is written with payment creation, but no publisher/worker consumes it yet.
- There is no webhook delivery/verification worker, settlement engine, refund/dispute module, admin API, session login, CSRF cookie flow, or backend RBAC in this slice.
- The error envelope/status mapping and idempotency retention defaults are provisional and require backend-owner approval because the approved OpenAPI contract does not define them.
- No live staging integration test was run; staging URL and credentials were not supplied.


## Stage 7.1–7.3 current limitations

- PostgreSQL migrations and lifecycle/ledger integration tests are implemented but were not run against a real database in this environment. Docker, `psql`, and `FLOWPAY_TEST_DATABASE_URL` were unavailable.
- The pinned pgx module could not be downloaded because network DNS access to `proxy.golang.org` was blocked; the PostgreSQL-tagged binary and migration CLI were not built here.
- The race-detector command exceeded the execution timeout during compilation; race verification remains open.
- `TransitionStatus` is an internal method. No public callback/status endpoint exists, and it must not be called by unverified webhook input.
- A successful payment currently creates only the gross-value clearing/payable journal. MDR, tax, refunds, reversals, settlement and withdrawals are not calculated or posted.
- The outbox is written transactionally but no publisher/consumer worker exists yet.
- No real provider sandbox, webhook signature check, reconciliation statement, staging request, legal review, PCI assessment, DAST, or penetration test has been performed.
- No production readiness or live money movement claim is made.

## Stage 7.4–7.8 current limitations (supersedes the historical Stage 6/7.1–7.3 statements above where they conflict)

- The provider abstraction and a non-settling sandbox adapter exist. No named live/sandbox provider adapter is implemented; the sandbox payload is explicitly `FLOWPAY_SANDBOX_ONLY:` and cannot represent a usable QRIS/payment instruction.
- Provider callback HMAC verification, timestamp checking, strict normalized event parsing, and database event deduplication exist as an internal ingestion seam. There is no provider-specific public HTTP callback receiver; a real provider ingress adapter and contract/security review are required.
- Outbox fan-out, signed webhook delivery, HTTPS/public-IP destination checks, retry, leases, and a `FAILED` dead-letter state exist in source. Endpoint registration is CLI-only; no dashboard API, endpoint update/rotation, or manual DLQ replay workflow is implemented.
- Reconciliation polls through a provider status-reader interface. No provider settlement statement importer, matching rules, MDR/fee/tax calculation, merchant settlement, or payout engine exists.
- PostgreSQL migration 003 and SQL worker operations are implemented in source but were not executed against a live PostgreSQL server. The pgx-tagged build and integration tests remain blocked by the unavailable module download.
- Docker Compose configuration and Dockerfile targets were added, but Docker image builds and container runtime were not executed in this environment.
- Race tests and default-tag tests are now verified for the 7.4–7.8 source changes; historical Stage 7.1–7.3 race-timeout note remains a record of that earlier run.
- API contract remains one APPROVED `POST /v1/payments` operation and 88 PROPOSED operations. No new HTTP routes were added, and dashboard session/CSRF/RBAC APIs remain PROPOSED.
- No live provider account, provider certification, staging environment, PostgreSQL runtime, secrets manager/KMS, security assessment, regulatory review, or PCI scope assessment was supplied/performed.

Current overall status: sandbox and worker foundation implemented in source; **not live-integrated and not production-ready for real-money processing**.

## Stage 7.4–7.8 final verification update (2026-12-18)

The final local run now passes the full default-tag Go test suite (50 test/subtest passes, 0 failures), race detector, `go vet`, default-tag build, gofmt check, and Compose YAML parse. The staging harness compiles but skips without staging credentials. Frontend `src/` and all three OpenAPI files are unchanged. This supersedes earlier historical statements in this document that race verification timed out.

Still unverified: Docker builds/service startup (Docker unavailable), PostgreSQL migration/SQL runtime and postgres-tagged tests (no server and pgx download blocked), and any provider/staging live integration (no selected provider or credentials). These are hard blockers before real-money use.
