# Frontend API integration

## Configuration

Set `VITE_API_BASE_URL` to the Go API origin, including scheme and host, without a trailing slash. Copy `.env.example` as a local template. The `.env*` files are ignored except `.env.example`. It is browser-visible configuration, never a secret. The app deliberately has no Lovable Cloud backend. A missing or invalid value produces an API error state; it does not switch to fabricated production data.

## Request behavior

- `src/lib/api/client.ts` is the single dashboard/public REST client. It uses `credentials: "include"`, JSON headers, and `X-CSRF-Token` for unsafe requests.
- The CSRF token is read from the backend's cookie when available; otherwise the client requests the proposed `GET /v1/auth/csrf` endpoint.
- `ApiError` preserves HTTP status, server code, and request ID when returned. Screens show loading, empty, retryable error, and success states.
- Query/service modules keep page UI separate from the Go API request details. List requests send `page`, `page_size`, `search`, and `status` when set.
- Session profile data contains `display_name`, `avatar_url`, and `preferences`; `role` and `permissions` remain separate. The profile update path is proposed and is persisted only through the Go API.
- Frontend permission checks hide unavailable actions for clarity; backend authorization is mandatory and authoritative.

## Contract boundary

Only `POST /v1/payments` is approved by the supplied blueprint. The browser dashboard does not call it with a merchant bearer key; payment creation with that credential belongs to a merchant server integration. All dashboard/auth/profile/contact paths are PROPOSED and marked as such in the interface and OpenAPI inventory. See `api/contract-proposal.md` before backend implementation.

## Current verification boundary

Automated MSW tests exercise the proposed request flow and explicitly label every simulated response. They do not prove that the external Go API accepts those proposals. No production API URL, credentials, or backend contract approval were supplied, so live authentication, profile persistence, and real data cannot be confirmed here.

## Workflow endpoints and safety rules (added 2026-12-16)

All of these are PROPOSED and listed in `api/openapi.proposed.yaml`; the registry in `src/lib/api/endpoints.ts` (`OPERATIONS`) is the only place paths are defined. `api-contract-coverage.test.ts` fails if a path used by the frontend is missing from OpenAPI, if `/v1/` literals appear elsewhere, or if an operation has no simulated handler.

- **Permissions:** `GET /v1/auth/session` returns `permissions`; menus, buttons and pages use only that list. Permission catalogs come from `GET /v1/merchant/permissions` and `GET /v1/admin/permissions`. Every mutation must still be authorized by the backend (403 on escalation, owner or self changes).
- **Idempotency-Key** is sent on: API key create/revoke/rotate, merchant withdrawal create, admin withdrawal approve/reject, settlement reconcile/resolve, report export, and generic POST creates. The key is kept per intent while an attempt is unresolved (network error, 5xx, 429) and released after success or a definitive 4xx. The backend must return the original result for a replayed key.
- **One-time secrets:** the API key `secret` appears only in the create/rotate response, is kept in component state only, and must be omitted on replay.
- **No browser arithmetic on money:** settlement and reconciliation figures (`difference`, totals) are displayed as returned. The only client-side total is the informational sum of provider routing weights.
- **Report download:** `GET /v1/merchant/reports/{id}/download` returns a file; the client saves it from a blob using a sanitized `Content-Disposition` filename.
- **Real-time:** `GET /v1/events/stream` (Server-Sent Events). The client is disabled by default; set `VITE_ENABLE_SSE=true` only after the backend approves the contract. Events (`transaction.updated`, `settlement.updated`, `withdrawal.updated`, `report.updated`) carry identifiers only; the client invalidates the matching queries and refetches through the normal endpoints.


## Stage 5 contract reference

- Full method/path inventory: `docs/api/endpoint-inventory.md`.
- OpenAPI documents are authoritative for the current proposal split: `openapi.approved.yaml`, `openapi.proposed.yaml`, and `openapi.deprecated.yaml`.
- Current totals: APPROVED 1 path / 1 operation; PROPOSED 72 paths / 88 operations; DEPRECATED 0 / 0.
- `src/lib/api/endpoints.ts` registers all 89 method/path pairs. `MERCHANT_ENDPOINTS` and `ADMIN_ENDPOINTS` are collection-path aliases to this registry.
- Only `POST /v1/payments` is APPROVED. All browser dashboard, auth, profile, contact, and SSE operations remain PROPOSED. The dashboard does not call the approved payment endpoint using browser credentials.

## Authentication and session proposal

- Session transport: secure cookie, `HttpOnly; Secure; SameSite=Lax` (or stricter where compatible), scoped to the API host/path; exact cookie name, domain, renewal, and expiry are backend decisions.
- Browser REST calls use `credentials: "include"`.
- Login/register/logout/session/profile endpoints are PROPOSED. Backend must implement session fixation protection, rotation after login/privilege changes, expiry, logout revocation, and CSRF protection.
- Do not put session tokens, merchant API keys, provider secrets, signing keys, or private credentials in `VITE_*` variables or browser storage.
- Merchant API keys are for merchant server-to-server integrations, never for dashboard JavaScript.

## Error envelope proposal

Expected minimum error shape:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "request_id": "req_..."
}
```

- Preserve HTTP status as the primary transport signal.
- `code` is stable and machine-readable; `message` is safe for display and must not contain secrets or stack traces.
- Validation details may add a documented `details` array with field/path/code/message, but this shape needs backend approval.
- The frontend currently parses `code`, `message`, and `request_id`; field-level details are not yet modeled uniformly.

## Pagination proposal

- List endpoints use `page` (1-based) and `page_size` (bounded by backend policy).
- Search and filters are endpoint-specific; do not silently ignore unsupported filters.
- Proposed response shape should consistently expose `data` and `meta` with `page`, `page_size`, `total_items`, and `total_pages` (or explicitly document cursor pagination per endpoint).
- Confirm default/max page size, stable ordering, empty-page behavior, and filtering semantics with Go owners.

## Idempotency and request correlation

- See `docs/idempotency.md` for the proposed 24-hour completed-response retention, 7-day tombstone, replay, payload mismatch, concurrency, and secret-redaction policy.
- Every REST request now includes `X-Request-ID`; Go should echo it and include `request_id` in error envelopes.
- `Idempotency-Key` identifies one mutation intent; `X-Request-ID` identifies one HTTP attempt. Never substitute one for the other.

## SSE proposal

- `GET /v1/events/stream` remains PROPOSED and disabled by default (`VITE_ENABLE_SSE`).
- Backend must define cookie authentication, CSRF/origin policy for stream establishment, reconnect behavior, heartbeat, event IDs, replay/Last-Event-ID, event schema/versioning, and authorization per merchant/admin scope.
- Event payloads should contain identifiers and minimal state; the client should refetch authoritative resource data through REST.
- Do not enable SSE in production until OpenAPI approval and live staging tests pass.

## CORS and CSRF

- Allow only explicit dashboard origins; do not use wildcard origin with credentialed cookies.
- Set `Access-Control-Allow-Credentials: true`.
- Allow required headers: `Content-Type`, `X-CSRF-Token`, `X-Request-ID`, `Idempotency-Key`.
- Expose response headers: `X-Request-ID`, `Idempotent-Replay`, and `Content-Disposition` where downloads require it.
- Validate `Origin` (and appropriate `Referer` fallback) for unsafe requests; rotate/validate CSRF tokens and reject missing/invalid tokens.
- Configure cookie `SameSite`, `Secure`, `HttpOnly`, domain, and path deliberately. Frontend cannot compensate for permissive CORS or missing server-side CSRF checks.

## Permission matrix handoff

The permission catalog in `src/lib/auth/permissions.ts` is a frontend reference and `session.permissions` is used only to show/hide UI. Go must own the canonical permission catalog and enforce every endpoint. The backend must return permissions with the session and deny unauthorized operations regardless of UI state. Proposed keys include merchant workflow read/manage keys and admin read/manage keys; confirm exact names and role presets before implementation.

## Integration test execution

`docs/backend-integration-checklist.md` defines the required staging scenarios. Integration tests must use a dedicated non-production Go staging origin and test accounts. Current Vitest/MSW tests are simulated; they do not count as live integration.

## Stage 6 Go backend status

The monorepo now contains `backend/`. It implements the approved server-to-server `POST /v1/payments` route, merchant bearer-key hash lookup, strict request decoding, request correlation, explicit CORS allowlisting, PostgreSQL persistence, idempotency replay/mismatch/unknown states, and a transactional outbox insert. The approved OpenAPI document was not modified.

The Go backend uses `database/sql` with the pgx stdlib driver. Build the API with `go build -tags postgres ./cmd/api` from `backend/` after downloading modules. The ordinary `go test ./...` command tests the standard-library domain and HTTP layers without requiring a running PostgreSQL server.

**Provider integration is sandbox-only unless a real provider adapter is deliberately added.** The default `disabled` mode returns `503 PROVIDER_UNAVAILABLE`. The opt-in sandbox is accepted only when `APP_ENV` is `development` or `test` and returns a `FLOWPAY_SANDBOX_ONLY:` marker, never a real QR/payment instruction. The sandbox never transitions a payment to `SUCCEEDED` on its own. A real provider adapter requires a selected provider, its current API specification, sandbox credentials, callback/webhook requirements, and provider-side idempotency support. Unknown provider modes fail startup. Every adapter must return an internal provider name and provider reference for reconciliation; these fields are stored but not exposed in the merchant API response.

The error envelope and error codes in Go are provisional because the approved payment contract specifies the success response but not an error contract. They must be reviewed before being treated as approved API behavior.


### Approved payment endpoint CORS boundary

`POST /v1/payments` remains the only public OpenAPI operation and is designed for merchant server-to-server use. The Go transport middleware rejects any supplied `Origin` that is not in the exact configured allowlist. For an allowlisted origin it supports a narrow `OPTIONS` preflight for `POST` only, with explicit `Authorization`, `Content-Type`, `Idempotency-Key`, and `X-Request-ID` request headers. This preflight is transport middleware, not a new OpenAPI operation. It does not enable credentialed cookie CORS or dashboard sessions. Dashboard JavaScript must never hold or send merchant API keys; cookie authentication and CSRF belong to the separate dashboard session API proposal and remain unimplemented until those operations are approved.

---

## Stage 7 provider callback and merchant webhook conventions (internal/operational, not new OpenAPI routes)

These message conventions document backend worker seams. They do not add an HTTP operation to the public OpenAPI contract.

### Normalized provider event

The controlled `cmd/provider-event` ingestion utility accepts one JSON object:

```json
{
  "event_id": "provider-event-unique-id",
  "payment_id": "flowpay-payment-id",
  "status": "SUCCEEDED"
}
```

Allowed normalized states are `PENDING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, and `UNKNOWN`. The utility verifies an HMAC-SHA256 signature over `<unix-timestamp>.<raw-body>`, enforces a five-minute timestamp tolerance, requires a 32-byte-or-longer decoded secret, rejects unknown JSON fields, and caps the body at 64 KiB. The database stores `(provider_name, provider_event_id)` with a body hash. Same-ID/same-body retries are no-ops; same-ID/different-body events are rejected. The recorded provider name must match the payment's provider.

There is no generic public callback URL. A provider-specific adapter must be reviewed against that provider's official signing and retry documentation before exposing ingress.

### Merchant webhook delivery

Outbox messages are fanned out to active merchant webhook endpoints. Each delivery includes stable event/delivery IDs and is at-least-once. The worker sends:

- `X-FlowPay-Event-ID`: stable source outbox event ID.
- `X-FlowPay-Delivery-ID`: stable endpoint/event delivery ID.
- `X-FlowPay-Timestamp`: Unix timestamp in seconds.
- `X-FlowPay-Signature`: `sha256=` followed by lowercase hex HMAC-SHA256 of `<timestamp>.<raw-body>`.

Recipients must verify the signature with constant-time comparison, reject stale timestamps, and deduplicate the event/delivery ID. A 2xx response marks the delivery successful. Non-2xx/network failures retry with bounded exponential backoff; after ten attempts the delivery becomes `FAILED` (dead-letter state). The worker does not automatically replay a dead-letter row.

Webhook endpoint URLs must use HTTPS and resolve only to public, non-reserved addresses. Redirects are not followed. Endpoint secrets are encrypted at rest using the server AES-256-GCM key.

### Contract status

`POST /v1/payments` remains the only APPROVED HTTP operation. Webhook endpoint CRUD, provider callback HTTP ingress, admin/payment workflows, session APIs, and SSE remain PROPOSED until separately approved.
