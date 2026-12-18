# Stage 5 — API contract consistency & integration readiness

**Audit date:** 2026-12-17  
**Scope:** received ZIP `193188868cb64d5393034a717aa9d0bc.zip`; frontend only. No Go backend or staging origin was included.

## Executive status

> This report was first written for the Stage 5 frontend-only archive. Its Stage 5 statements below describe that historical snapshot; the Stage 6 addendum records the subsequent Go backend work.

Stage 5 is a contract-readiness pass, not a rebuild. Stage 1–4 UI and simulated workflows were retained. The APPROVED payment operation was not changed.

| Contract status | OpenAPI paths | Operations |
|---|---:|---:|
| APPROVED | 1 | 1 |
| PROPOSED | 72 | 88 |
| DEPRECATED | 0 | 0 |
| **TOTAL** | **73** | **89** |

The latest OpenAPI source contains **72 PROPOSED paths / 88 operations**, not the historical 52 / 64 values in the previous report. `docs/api/endpoint-inventory.md` is the operation-by-operation inventory.

## 1. OpenAPI and endpoint registry

- Parsed `openapi.approved.yaml`, `openapi.proposed.yaml`, and `openapi.deprecated.yaml` successfully.
- Registered all **89/89** method/path pairs in `src/lib/api/endpoints.ts`.
- Added explicit collection list/create operations that were previously represented only by `MERCHANT_ENDPOINTS` / `ADMIN_ENDPOINTS` path constants.
- Collection endpoint maps now reference the canonical `OPERATIONS` registry.
- Static comparison: no OpenAPI operation missing from the registry; no registry-only operation.
- The single APPROVED operation remains `POST /v1/payments`; its method/path/schema were not edited.
- No deprecated operations are currently declared.

### Request/response contract observations

- All 89 operations declare at least one 2xx response.
- Nine body-less mutation operations are intentional action/command endpoints: logout, API-key revoke, settlement reconcile, payment-link cancel, payment-request cancel, webhook retry, merchant suspend, merchant activate, and security-event acknowledge.
- The frontend services generally parse workflow responses through Zod schemas. Exceptions/gaps remain: `apiRequest<T>` itself is a generic JSON cast, `getOverview()` trusts a compile-time type without runtime parsing, and contact submission currently returns `unknown`. These are integration-hardening items, not proof that backend payloads match.
- Request/response examples and schemas still require Go-owner approval; OpenAPI PROPOSED is not a live contract.

## 2. API client and services

- REST calls are centralized in `src/lib/api/client.ts`; service modules use the endpoint registry.
- Stage 5 adds a unique `X-Request-ID` to each REST request, including CSRF bootstrap and report download. Retries keep the same `Idempotency-Key` but get a fresh request ID per HTTP attempt.
- `ApiError` reads `code`, `message`, and `request_id` from the error envelope. It does not currently parse every possible validation-field error shape.
- API base URL is read from `VITE_API_BASE_URL`; no browser-side provider secret or merchant bearer credential is configured.
- Static source audit found no localStorage/sessionStorage persistence of auth/API credentials. Theme preference is the only production localStorage use. Tests reference storage for assertions.
- The API client uses `credentials: "include"` and sends `X-CSRF-Token` on unsafe methods. CSRF token acquisition uses the proposed readable `csrf_token` cookie / `GET /v1/auth/csrf` flow.
- Backend must issue the session cookie as `HttpOnly; Secure; SameSite` with an agreed domain/path and must validate CSRF server-side. Frontend cannot enforce these cookie attributes.
- API download uses session cookies; the download path is GET and therefore does not send a CSRF token. It now sends `X-Request-ID`.

## 3. Page and workflow audit

The app has **34 user-facing pages**: 7 public, 14 merchant dashboard, and 13 admin dashboard pages. The route tree contains 39 `.tsx` route files including root/layout/index redirect files.

- Dashboard registry has 25 specialized merchant/admin page mappings plus two purpose-built overview pages.
- `GenericResourcePage` remains as a fallback only for an unregistered dashboard key. It is not the main implementation path for the 25 specialized workflows.
- Public routes and dashboard layout/index routes are purpose-built.
- Existing page-level filters, forms, dialogs/drawers, pagination, exports, loading/empty/error states are retained from Stage 1–4.
- This was a static component/route audit, not a full interactive browser QA pass of every control. Keyboard-only, screen-reader, responsive browser, and end-to-end interaction coverage remain open.

## 4. Idempotency proposal

See `docs/idempotency.md`. The browser sends one key per user intent. Stage 5 documents a concrete server proposal for retention, replay, mismatch rejection, secret redaction, and correlation. It is **not yet approved or implemented by Go**.

## 5. Security review

| Area | Frontend finding | Backend / release requirement |
|---|---|---|
| Session | Cookie-based credentialed requests; no browser token persistence found | Go must issue/revoke/rotate secure HttpOnly session cookies and enforce expiry |
| CSRF | Unsafe methods obtain/send `X-CSRF-Token` | Confirm cookie/header names, token rotation, Origin/Referer checks, and rejection behavior |
| RBAC | UI reads backend-issued `session.permissions`; static role map is deprecated/reference-only | Enforce every permission and resource scope in Go; never trust UI visibility |
| Secret redaction | API-key secret shown in component state only; replay redaction covered in MSW docs/tests | Go must never log secrets or re-emit one-time secrets on replay |
| API credentials | No merchant/provider secret is configured in Vite/browser env | Keep provider keys and merchant API keys server-side; use server-to-server auth |
| MSW | Development/test only; production bundle guard exists | Re-run production artifact scan in release CI and verify no mock worker/fixtures ship |
| Request tracing | `X-Request-ID` generated per HTTP attempt | Go should echo it and include matching `request_id` in error envelopes/logs |

This is a static frontend review, not a penetration test or compliance assessment.

## 6. Dependencies and environment

- Runtime: React 19, TanStack Start/Router, TypeScript, Tailwind CSS 4, Vite 8, Zod 4.
- UI/runtime dependencies include React Hook Form, Recharts, date-fns, Lucide, Sonner, and the existing shadcn/ui component set.
- Test/build tooling includes Vitest 4, Testing Library, jsdom, ESLint 9, Prettier 3, MSW 3, and YAML 2.
- `bun.lock` is present; `package.json` defines `dev`, `build`, `lint`, `test`, and `test:production`.
- `src/lib/env.ts` validates `VITE_API_BASE_URL`, `VITE_ENABLE_MSW`, and `VITE_ENABLE_SSE`. Stage 5 adds a safe `.env.example` and ignores local `.env*` files while allowing the example template.
- Dependency versions are pinned/ranged in `package.json` and `bun.lock`; no live vulnerability/advisory scan was run in this environment. Review lockfile changes and run the package manager's audit in CI before release.
- Never put API secrets, cookie secrets, signing keys, or provider credentials in `VITE_*` variables.

## 7. Go integration readiness

`docs/api-integration.md` and `docs/backend-integration-checklist.md` now define the handoff for OpenAPI, auth, errors, pagination, idempotency, SSE, CORS/CSRF, and permissions.

- No Go source, Go staging URL, test credentials, or staging deployment was included.
- No live request was sent to a Go backend.
- SSE remains disabled by default and must stay disabled until its contract and auth behavior are approved.
- The frontend is **not live-integrated and not production-ready for real money movement**.

## 8. Test report

See `docs/test-report.md`.

- Historical project report records 19 Vitest files and 203 passing tests for the previous Stage 2 snapshot. Those are project-reported historical results, not a Stage 5 test run.
- Stage 5 static checks performed in this audit: ZIP integrity, YAML parsing, OpenAPI operation counts, and exact registry/OpenAPI method-path comparison.
- Bun and `node_modules` were not available in the execution environment; TypeScript, ESLint, Vitest, and production build were therefore **not run** after Stage 5 edits.

## Known limitations

1. No Go backend/staging endpoint was supplied; live integration is unverified.
2. PROPOSED endpoint contracts, permissions, auth cookie details, error envelope, and pagination semantics need backend approval.
3. Generic `apiRequest<T>` JSON casts and overview/contact response validation should be tightened.
4. UI audit is static; exhaustive browser interaction, accessibility, and viewport checks remain.
5. No dependency vulnerability scan, DAST, penetration test, or PCI/security compliance assessment was performed.
6. Idempotency retention/replay/mismatch rules are proposals only until implemented and contract-tested in Go.
7. SSE is disabled and not verified against a live event source.

## Files updated in Stage 5

- `docs/audit-report.md`
- `docs/pending-work.md`
- `docs/api-integration.md`
- `docs/api/endpoint-inventory.md`
- `docs/idempotency.md`
- `docs/test-report.md`
- `docs/known-limitations.md`
- `docs/backend-integration-checklist.md`
- `src/lib/api/endpoints.ts`
- `src/lib/api/client.ts`

---

# Stage 6 addendum — Go backend foundation

**Date:** 2026-12-17  
**Workspace:** Stage 5 completed archive expanded into a monorepo; all existing frontend source and Stage 1–5 documentation retained. A hash comparison confirmed that all files under `src/` are byte-for-byte unchanged, and the APPROVED OpenAPI file is unchanged.

## Architecture decision

Backend is located at `backend/` in the same repository. The frontend remains TanStack Start / React / TypeScript. Go backend code is separated into payment domain, HTTP adapter, and PostgreSQL adapter packages. This is a modular-monolith foundation with explicit provider and repository ports.

## Implemented scope

- Only the existing APPROVED `POST /v1/payments` operation is implemented. The OpenAPI APPROVED file was not edited.
- Merchant bearer API-key authentication hashes the presented high-entropy key with SHA-256 and looks up only active keys for active merchants.
- Strict JSON decoding, request body limit, amount parsing without `float64`, payment method/currency/customer/metadata validation.
- `X-Request-ID` is accepted when safe or generated, echoed on every response, and included in error envelopes.
- Origin allowlist rejects untrusted browser-originated requests. The approved payment API remains server-to-server and exposes no browser CORS headers or preflight operation; merchant API keys must never be sent from dashboard JavaScript.
- PostgreSQL migration for merchants, API-key hashes, payments, idempotency, ledger schema foundation, and transactional outbox. Customer email, provider action, and idempotency replay records are encrypted using AES-256-GCM with a required server-side key.
- Idempotency defaults: merchant + route + UUID scope; normalized request fingerprint; completed response replay; payload mismatch rejection; unknown provider result protection; 24-hour response retention and 7-day tombstone.
- Payment row, encrypted idempotency response, and outbox event are written in one PostgreSQL transaction.
- `DisabledProvider` deliberately returns `503 PROVIDER_UNAVAILABLE`. No fake QR payload is produced and no live payment is claimed.
- Staging integration test harness added behind the `integration` build tag.

## Not implemented / not approved

- The 88 PROPOSED operations remain unimplemented and remain PROPOSED.
- Dashboard session login/register/logout, cookie session, CSRF, profile, and RBAC APIs are not implemented. They are not part of the currently approved payment endpoint.
- Real payment provider adapters, webhook verification/delivery, settlement, ledger posting, outbox worker, reconciliation, rate limiting, metrics, tracing, and deployment automation are not implemented.
- Ledger tables are schema foundation only; this API does not post journal entries or mutate balances.

## Verification boundary

Local Go standard-library tests and HTTP tests were run. The pgx driver is isolated behind the `postgres` build tag. `go test ./...`, `go test -race ./...`, `go vet ./...`, and default-tag `go build ./...` passed. Module download was blocked by unavailable network DNS in this environment; therefore the tagged binary, PostgreSQL migration, live DB transaction behavior, and provider integration were not executed. No staging URL or credentials were supplied. See `docs/test-report.md` for exact commands and results.

**Status:** backend foundation added; not live-integrated and not production-ready for real-money processing.

---

# Stage 7 addendum — PostgreSQL, payment lifecycle, and ledger core

**Date:** 2026-12-17  
**Scope:** Stage 7.1–7.3, continuing from the Stage 6 archive. Frontend source and all three OpenAPI contract files were retained. No APPROVED endpoint was changed and no PROPOSED endpoint was promoted.

## 7.1 PostgreSQL integration foundation

- Added `compose.yaml` for PostgreSQL 16 with a persistent volume, health check, and loopback-only host binding. Database password must be supplied through a local `.env`; no password is committed.
- Added embedded SQL migrations and `backend/cmd/migrate`, protected by a PostgreSQL advisory lock. Each migration and its SHA-256 checksum record commit atomically; changed historical migration files are rejected.
- Added migration `002_payment_lifecycle_ledger.sql` for status versioning, append-only status history, legal status transitions, currency-safe ledger entries, posted-ledger immutability, and deferred balance enforcement.

PostgreSQL was not available in this execution environment. The migration runner and migration SQL parser are unit-tested, but migrations were **not applied to a PostgreSQL server** in this run.

## 7.2 Double-entry ledger

- Added exact-decimal journal domain validation using rational arithmetic, not binary floating point.
- Successful payment accounting debits provider clearing (ASSET) and credits merchant payable (LIABILITY) by the gross amount.
- Fee deductions are excluded because there is no approved fee/MDR contract or provider settlement semantics in the current approved API.
- PostgreSQL repository posts the journal, status history, and outbox event in the same transaction as the payment status change. A failure in any part rolls the full transaction back.
- Database triggers reject unbalanced posted journals, currency mismatches, and changes to posted journal entries.

## 7.3 Payment state machine

Allowed transitions:

- `PENDING` → `SUCCEEDED`, `FAILED`, `CANCELLED`, `UNKNOWN`.
- `UNKNOWN` → `SUCCEEDED`, `FAILED`, `CANCELLED` after trusted provider inquiry/reconciliation.
- Same-state requests are idempotent no-ops.
- `SUCCEEDED`, `FAILED`, and `CANCELLED` are terminal in this implementation.

Both Go domain and PostgreSQL enforce these rules. Database status updates increment a version and automatically append an audit event with reason and request ID. `SUCCEEDED` triggers the balanced ledger journal. `Service.TransitionStatus` is an internal method only; no PROPOSED HTTP route was introduced.

## Verification and limitations

- Default Go unit/HTTP/migration parser suite passed locally.
- `go vet ./...` passed.
- `go build ./...` passed for default tags; this does **not** link the PostgreSQL pgx driver.
- Race detector compilation timed out in this environment; no PASS is claimed.
- `go mod download github.com/jackc/pgx/v5@v5.7.2` failed because DNS/network access to `proxy.golang.org` is blocked. Therefore the `postgres`-tagged migration command and real PostgreSQL integration tests could not be compiled or run here.
- Docker and `psql` are not installed. No PostgreSQL service, provider sandbox, or staging credentials were supplied.

Stage 7.1–7.3 implementation is present, but PostgreSQL runtime behavior remains unverified until the dedicated DB integration tests pass. This is not a live payment-provider integration or production-readiness claim.

---

# Stage 7.4–7.8 addendum — Provider sandbox, webhook engine, reconciliation

**Date:** 2026-12-18  
**Scope:** Provider abstraction implementation, sandbox-only adapter, signed event ingestion, transactional outbox fan-out, webhook delivery worker, reconciliation worker, and container topology. No frontend or OpenAPI changes were made intentionally.

## Implemented source

- Added provider status inquiry port and explicit sandbox provider. Sandbox mode requires `APP_ENV=development|test` and emits a `FLOWPAY_SANDBOX_ONLY:` marker; default production mode remains disabled.
- Added callback HMAC-SHA256 verification with timestamp window support, strict event parsing, and event body size limit.
- Added PostgreSQL provider event deduplication. Event identity, body hash, provider/payment match, payment transition, ledger success journal, and outbox write are transactionally coordinated.
- Added migration 003 for provider identifiers/reconciliation schedule, provider event records, webhook endpoints, and webhook delivery rows.
- Added transactional outbox fan-out and leased webhook delivery claims using PostgreSQL `SKIP LOCKED`.
- Added signed webhook sender, HTTPS-only destination validation, private/reserved IP blocking, proxy/redirect denial, and DNS re-check at connection time.
- Added exponential delivery retry and terminal `FAILED` dead-letter state after ten attempts.
- Added reconciliation worker using the provider status inquiry interface. It only sends terminal provider states through the locked payment lifecycle boundary.
- Added CLI tools for webhook endpoint registration and normalized signed provider event ingestion. They do not add public HTTP routes.
- Added multi-target backend Dockerfile and Compose services for PostgreSQL, migrations, API, worker, and optional tools.
- CORS now supports only the required `POST` preflight with an explicit header allowlist; unknown origins and headers remain rejected.

## Contract and preservation checks

- `POST /v1/payments` remains the only APPROVED operation.
- No HTTP route was added; callback ingestion is an internal CLI seam pending provider-specific ingress design/approval.
- The 88 PROPOSED operations remain PROPOSED.
- Frontend source and OpenAPI contract files were retained unchanged in this slice.

## Current verification boundary

Default-tag Go tests, race tests, vet, build, integration-harness compilation, and Compose YAML parsing were run locally and recorded in `docs/test-report.md`. PostgreSQL-tagged tests, pgx builds, migrations against a live database, Docker image builds, and live provider/staging tests could not be run because pgx module download was blocked and no PostgreSQL/Docker/staging/provider credentials were available.

**Conclusion:** Stage 7.4–7.8 sandbox/worker foundation is implemented in source. This is not a real provider integration, not live-integrated, and not production-ready for real-money processing.

## Stage 7.4–7.8 final verification correction — 2026-12-18

A final source pass enforced non-empty internal `ProviderName` and `ProviderReference` on every successful provider adapter response, because reconciliation cannot query an unnamed provider or a payment without its provider-side reference. The fields remain internal and are excluded from the merchant response. Test providers were updated, and a regression test verifies incomplete provider identity is rejected conservatively.

The earlier Stage 6 CORS prose was corrected: only the allowlisted `POST /v1/payments` operation is registered in HTTP routing; `OPTIONS` is handled by narrow transport middleware for preflight only, allowing `POST` and the explicit headers `Authorization`, `Content-Type`, `Idempotency-Key`, and `X-Request-ID` for exact configured origins. It is not an additional OpenAPI operation and does not enable credentialed dashboard sessions.

Fresh final verification: 50 test/subtest passes, 0 failures, 0 skips from `go test -count=1 ./...`; race suite passed; `go vet ./...` passed; default-tag `go build ./...` passed; `gofmt` clean; Compose YAML parsed; frontend `src/` and all three OpenAPI files compared byte-for-byte against the Stage 7.1–7.3 baseline and were unchanged. The staging harness compiled but skipped because staging URL/key were absent.

**Still not verified:** pgx-tagged build, migrations and SQL on a live PostgreSQL instance, Docker image/service startup, real provider sandbox callbacks, and staging integration. Docker is absent and pgx download is blocked by network DNS. No live or production readiness claim is made.
