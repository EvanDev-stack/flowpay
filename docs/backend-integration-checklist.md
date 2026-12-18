# Go backend integration checklist

Use a dedicated staging environment and non-production accounts only. Record the Go build SHA/version, environment, timestamp, test principal/role, request ID, response status, and sanitized response for each scenario. Never attach raw API keys, cookies, CSRF tokens, or provider secrets.

## Contract and endpoint inventory

- [ ] Review `docs/api/endpoint-inventory.md` and all 88 PROPOSED operations.
- [ ] Confirm `POST /v1/payments` remains the only APPROVED operation and is server-to-server only.
- [ ] Confirm request/response schemas, required fields, nullable fields, enums, status codes, and error codes.
- [ ] Confirm all collection endpoints and detail/action endpoints are implemented or explicitly deferred.
- [ ] Confirm no endpoint is implemented outside the OpenAPI contract.

## Authentication and session

- [ ] Login sets a new secure session cookie and rotates session identifier.
- [ ] Session endpoint returns profile, role, and backend-issued permissions.
- [ ] Logout revokes the server session and clears the cookie.
- [ ] Expired/revoked session returns consistent 401 envelope.
- [ ] Registration, profile update, renewal, and account recovery semantics are approved.
- [ ] Cookie attributes: HttpOnly, Secure, SameSite, Domain, Path, Max-Age/Expires are documented and verified.

## CSRF and CORS

- [ ] CSRF bootstrap issues a token bound to the session/origin.
- [ ] Unsafe methods reject missing, invalid, stale, or cross-origin CSRF tokens.
- [ ] Token rotation and concurrent-tab behavior are tested.
- [ ] CORS allowlist is explicit; wildcard origin is not used with credentials.
- [ ] Credentialed requests work only from approved origins.
- [ ] Allow headers include Content-Type, X-CSRF-Token, X-Request-ID, Idempotency-Key.
- [ ] Expose headers include X-Request-ID, Idempotent-Replay, and Content-Disposition when needed.

## Error envelope and correlation

- [ ] Every error includes stable `code`, safe `message`, and `request_id`.
- [ ] Go echoes the request's `X-Request-ID`; if absent, it generates one.
- [ ] Validation details use the approved field-error schema.
- [ ] Stack traces, secrets, tokens, database internals, and PII are not exposed.
- [ ] 401/403/404/409/422/429/5xx semantics are consistent across operations.

## Pagination and filtering

- [ ] Confirm page is 1-based or replace with a documented cursor contract.
- [ ] Confirm default and maximum page_size.
- [ ] Confirm stable ordering and tie-breaker.
- [ ] Confirm total/meta response shape and empty-page behavior.
- [ ] Confirm supported search/filter fields per endpoint; reject or explicitly ignore unknown filters.

## Idempotency

- [ ] Approve final policy in `docs/idempotency.md`.
- [ ] Concurrent same-key/same-payload calls cause one effect.
- [ ] Same key/same payload replay returns stored response and `Idempotent-Replay: true`.
- [ ] Same key/different payload rejects with the agreed mismatch error and no effect.
- [ ] Different keys with identical payloads remain distinct intents.
- [ ] Merchant/principal scoping prevents cross-tenant replay.
- [ ] Expired keys are not silently treated as new intents.
- [ ] One-time secrets are never replayed, logged, or persisted in plaintext.
- [ ] Crash/recovery tests prove idempotency record and business effect are atomic or transactionally reconciled.

## RBAC and data isolation

- [ ] Confirm canonical permission catalog and exact key strings.
- [ ] Test every endpoint with owner, staff, finance, developer, viewer, admin, auditor, and unauthorized roles as applicable.
- [ ] Backend checks permissions on every request; frontend state is not trusted.
- [ ] Test cross-merchant resource IDs return safe 404/403 behavior.
- [ ] Test owner/self/escalation restrictions and four-eyes controls for financial approvals.
- [ ] Confirm sensitive fields are redacted from list, detail, export, audit, and error responses.

## SSE

- [ ] Approve event names, schema version, event IDs, heartbeat, reconnect, and Last-Event-ID behavior.
- [ ] Verify session auth and per-tenant authorization for stream connection and events.
- [ ] Ensure event payloads contain minimal identifiers, not secrets or unnecessary PII.
- [ ] Verify reconnect/refetch behavior and backpressure.
- [ ] Keep `VITE_ENABLE_SSE` disabled until all checks pass.

## Workflow acceptance

- [ ] Auth/profile/contact.
- [ ] Merchant transactions, payment links, payment requests, payment methods, providers, API keys, webhooks, balance/ledger, settlements, withdrawals, reports, team, settings.
- [ ] Admin merchants, transactions, providers, fees, settlements, withdrawals, users, roles, system logs, audit logs, configuration, security.
- [ ] Verify each workflow's list, detail, create/update/action, filters, pagination, validation, empty/error/loading states, and permission denial.

## Release gate

- [ ] Run frontend lint, tests, production build, and production MSW exclusion test.
- [ ] Run all staging integration tests and attach sanitized evidence.
- [ ] Scan dependencies and production artifacts.
- [ ] Verify no MSW handlers, simulated fixtures, secrets, or test accounts ship.
- [ ] Complete browser responsive and accessibility QA.
- [ ] Obtain backend owner approval and security/release sign-off.
- [ ] Do not call the platform live-integrated or production-ready for real-money movement until every required gate is satisfied.

## Stage 6 implementation evidence (local only)

- [x] Monorepo backend directory created at `backend/`; frontend files retained.
- [x] Approved `POST /v1/payments` route implemented with merchant bearer-key hash lookup.
- [x] Request ID echoed as `X-Request-ID`; error envelope includes `request_id`.
- [x] Explicit CORS allowlist; wildcard credentialed origins are not used.
- [x] UUID idempotency key, normalized request fingerprint, completed replay, payload mismatch, unknown-state protection, 24-hour response retention and 7-day tombstone defaults implemented.
- [x] PostgreSQL schema migration includes merchant keys, payments, idempotency, ledger foundation, and outbox.
- [x] Local Go unit/HTTP tests cover amount precision, validation, replay, mismatch, provider uncertainty, bearer authentication path, CORS rejection, and numeric response amount.
- [x] Staging integration test harness added behind the `integration` build tag.
- [ ] PostgreSQL migration and transaction tests run against a real PostgreSQL instance.
- [ ] pgx-tagged API binary built in an environment that can download Go modules.
- [ ] Real payment provider adapter and sandbox tests.
- [ ] Backend-owner approval for provisional error and idempotency policy.
- [ ] Session/CSRF/RBAC endpoints; these remain PROPOSED and are not implemented by this approved payment slice.
- [ ] Outbox publisher, ledger posting, webhook delivery, reconciliation, and operational controls.
- [ ] Live staging integration evidence.


## Stage 7.1–7.3 implementation evidence (code present; DB runtime still pending)

- [x] PostgreSQL 16 Compose service uses persistent storage, health checks, loopback-only binding, and environment-supplied password.
- [x] Ordered embedded migration runner uses PostgreSQL advisory locking and per-file SHA-256 checksums.
- [x] Payment state machine has explicit pending/unknown/terminal transitions in Go and a PostgreSQL guard trigger.
- [x] Payment status version and append-only audit history record reason and request ID.
- [x] Payment-success journal debits provider clearing and credits merchant payable for the exact gross amount.
- [x] Ledger journal, payment transition, status history, and outbox event are written in the same database transaction.
- [x] Deferred database constraints reject unbalanced posted journals; posted ledger entries and journals are immutable.
- [x] A disposable PostgreSQL integration test is provided behind the `postgres` build tag.
- [ ] Run `go run -tags postgres ./cmd/migrate` against PostgreSQL 15+ and retain the migration log.
- [ ] Run `go test -tags postgres ./integration -run TestPostgres` and retain sanitized test output.
- [ ] Run race detector and PostgreSQL concurrent transition tests in a CI runner with enough build time.
- [ ] Add provider signature verification before any external callback can invoke `TransitionStatus`.
- [ ] Implement and operate the outbox publisher, webhook worker, and reconciliation worker.

The `[x]` items above describe source implementation and default-tag test evidence only. They do not mean PostgreSQL runtime behavior has already been verified.

## Stage 7.4–7.8 source implementation (runtime proof still pending)

- [x] Sandbox provider is explicitly non-settling and gated to development/test mode.
- [x] Provider callback HMAC/timestamp verifier and strict normalized event parser are implemented.
- [x] Provider event ID/body-hash deduplication is atomic with payment transition and ledger/outbox side effects.
- [x] PostgreSQL migration 003 adds provider references, reconciliation scheduling, provider events, webhook endpoints, and delivery rows.
- [x] Outbox worker fans out to active endpoints using uniqueness and row locks/leases.
- [x] Webhook sender uses HMAC signatures, HTTPS-only destinations, public-IP validation, no redirects/proxy, and retry/dead-letter state.
- [x] Reconciliation worker only applies terminal provider states through the locked lifecycle interface.
- [x] Compose includes PostgreSQL, migration, API, and worker services; optional tool containers are under the `tools` profile.
- [ ] Run migrations 001–003 against a dedicated PostgreSQL 16 database.
- [ ] Run `go test -tags postgres ./integration` in a runner with pgx module access and disposable DB.
- [ ] Build Docker targets and run API/worker/migration smoke tests.
- [ ] Select an accredited provider; implement its real request, status inquiry, webhook ingress/signature, settlement file, and certification flows.
- [ ] Test webhook signature interoperability against a controlled external HTTPS receiver and verify retries/dead-letter behavior using PostgreSQL.
- [ ] Run provider sandbox end-to-end staging and reconcile provider-side transaction IDs against ledger entries.
- [ ] Complete settlement, KMS/secrets rotation, observability, backup/restore, compliance, and independent security assessment.

No endpoint was added to OpenAPI. The provider-event CLI is a normalized internal seam, not a provider HTTP ingress. Do not use this source implementation as evidence of live provider or PostgreSQL runtime verification.
