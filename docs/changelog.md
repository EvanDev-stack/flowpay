# Changelog

## 2026-12-17 — Stage 2 advanced fintech frontend engineering

Dilanjutkan dari kode Stage 1; tidak ada yang dibangun ulang dan tidak ada fitur lama yang dihapus. Semua data tetap SIMULATED/dev-only dan tidak ada pembayaran atau settlement nyata.

- **Audit 34 halaman:** seluruh halaman terdaftar dipetakan di `src/features/dashboard/specialized-pages.tsx`; `GenericResourcePage` hanya menjadi fallback dan tidak lagi dipakai empat belas halaman target bisnis. Dua overview memakai `OverviewContent` khusus.
- **Workflow khusus baru:** Transaksi, Payment Links, Payment Requests, Payment Methods (read-only), Saldo/Buku besar (read-only), Webhooks, Pengaturan merchant; admin: Merchants, Fees, Users, Configuration, Audit Logs (read-only), Security Monitoring, System Logs (read-only), serta halaman penarikan merchant.
- **UX server-driven:** filter lanjutan dan pencarian yang dikirim ke backend, pagination server-side, detail drawer, ConfirmDialog, aksi massal di transaksi, ekspor CSV bertanda `SIMULATED`, dan state loading/empty/error/sukses pada tiap halaman.
- **Idempotency:** kunci intent eksplisit per komponen (`useIntentKey`); retry transient memakai kunci sama; `commit()`/`reset()` menerbitkan kunci baru; dua payload identik pada dua intent tidak digabung; lifecycle empat fase di `docs/idempotency.md`.
- **Kontrak:** operasi Stage 2 ditambahkan sebagai `status: PROPOSED`; `openapi.approved.yaml` tidak berubah; handler validasi membalas 422/403/409 dan tidak ada jalur tak-terbantu yang menjawab 501.
- **Aksesibilitas/responsif:** label terasosiasi, `aria-invalid`/`aria-describedby`, tombol/filter keyboard-operable, grid responsif (`sm:`/`lg:`), drawer/ dialog Radix, dan pembatasan aksi untuk auditor read-only (PermissionNotice atau tombol ditiadakan).
- **Test baru:** `stage4-services.test.ts` (17, termasuk pembuktian dua payload identik dengan kunci berbeda tetap dua baris), `stage4-ui.test.tsx` (15), `stage4-intent-key.test.tsx` (4); dua tes lama di `forms-and-routes.test.tsx` disesuaikan ke dialog/drawer baru.
- **Hardening kecil:** form generic `CreateRecordForm` kini memakai `useIntentKey` (kunci eksplisit saat submit, reset pada validasi/4xx, commit pada 2xx); fallback generic tetap ada sebagai pengaman, bukan jalur bisnis aktif.
- **Dokumentasi:** audit halaman diperbarui di `audit-report.md`; sisa pekerjaan backend dan verifikasi live dicatat di `pending-work.md`.

## 2026-12-13

- Continued from commit `94f6541` without rebuilding the existing 34 route files.
- Added separate APPROVED, PROPOSED, and DEPRECATED OpenAPI inventories, with the supplied payment operation kept unchanged and the deprecated inventory empty until a real deprecation is identified.
- Tightened SIMULATED MSW response labels and dashboard session/CSRF checks; added auth/profile, permissions, form, route, and production-exclusion tests.
- Added API integration, component, framework dependency, Next.js migration, MSW, and pending-work documentation.
- No live Go backend integration was performed; proposed contracts remain subject to architecture review.

## 2026-12-14

- Fixed the MSW Node test option for the installed MSW 3 API (`onUnhandledFrame`) and added a `test:production` command.
- Made the mock-worker import depend on a compile-time development-only condition so production output no longer includes MSW runtime modules or fixtures.
- Automatic typecheck/build check reported `build OK`; the full suite passed 11/11 tests, and the dedicated production build plus bundle-exclusion test passed.
- Browser smoke checks confirmed the login and registration pages render and reject an empty registration form before sending a request.
- Auth, CSRF, logout, registration, and profile round-trip coverage remains SIMULATED; live Go API staging integration is still pending.

## 2026-12-16 — Audit and improvement (stages 0–5)

Continued from the existing project; nothing was rebuilt and no feature was removed. See `audit-report.md` for evidence.

- **Session and routing:** login redirects by the role in the real session (`/admin/overview` or `/merchant/overview`); a signed-in visitor on `/login` is redirected; the wrong role sees an explicit notice. `/merchant` and `/admin` redirect to their overview.
- **Permissions:** UI visibility derives from `session.permissions` (backend-provided). The static role table is deprecated and reference-only. The backend stays authoritative; the simulated backend re-checks every call (401/403).
- **MSW:** rewritten with four separate simulated accounts (full admin, read-only admin, merchant owner, limited merchant) and a handler for every endpoint the frontend calls, including `POST /v1/contact`. Unmocked `/v1/` paths answer 501.
- **New workflows (all PROPOSED):** API keys (one-time secret, revoke, rotate with grace period), admin withdrawals (detail, approve, reject with reason), settlements (detail, reconcile, resolve discrepancy), providers (status, weight), team and permission matrix, admin roles, report export (queue, poll, download).
- **Forms:** per-field errors, `aria-invalid`/`aria-describedby`, numeric payloads sent as numbers, optional fields no longer block submission, `http(s)`-only avatar URL, https-only webhook URL (localhost allowed), role pattern, integer/range checks.
- **Idempotency:** financial and secret-bearing mutations send an `Idempotency-Key`, kept per intent across retries (`src/lib/api/idempotent-request.ts`).
- **SSE:** client for `GET /v1/events/stream`, **disabled** unless `VITE_ENABLE_SSE=true`; keep it off until the contract is approved.
- **OpenAPI:** fixed an unparseable proposed file; documented every endpoint the frontend uses (52 paths, 64 operations). `openapi.approved.yaml` is unchanged.
- **Fixes found by tests/review:** theme provider crashed when `localStorage` was blocked; contact form labels were not tied to inputs; 403 errors had a misleading heading; blank rotate grace period revoked the old key immediately; invite dialog allowed double submit.
- Formatting: `prettier --write` over `src` (531 lint errors to 0).


## 2026-12-17 — Stage 5 API contract readiness

- Corrected the latest audit totals from the OpenAPI source: 1 APPROVED path/operation, 72 PROPOSED paths/88 operations, 0 DEPRECATED.
- Added a complete 89-operation endpoint inventory.
- Expanded the canonical endpoint registry to cover all 89 OpenAPI method/path pairs and routed collection aliases through it.
- Added a contract coverage test requiring exact registry/OpenAPI status parity.
- Added per-request `X-Request-ID` generation for REST, CSRF bootstrap, and file downloads.
- Defined a concrete Go idempotency proposal covering 24-hour response retention, 7-day tombstones, payload mismatch, replay, one-time secret redaction, and request correlation.
- Added `.env.example`, ignored local `.env*` files, and validated `VITE_ENABLE_SSE`.
- Added Go staging integration checklist, known limitations, and Stage 5 test report.
- No Stage 1–4 feature was removed; no APPROVED API operation was changed.

## 2026-12-17 — Stage 6 Go backend foundation

- Added `backend/` to the existing monorepo without rebuilding or deleting the Stage 1–5 frontend.
- Added Go payment domain, HTTP handler, PostgreSQL repository adapter, migration, merchant API-key generation utility, and staging integration-test harness.
- Implemented the single APPROVED `POST /v1/payments` route only; all 88 PROPOSED operations remain unchanged.
- Added merchant bearer-key hash lookup, decimal-safe amount parsing, request IDs, explicit CORS allowlist, idempotency replay/mismatch/unknown-state handling, and transactional payment/idempotency/outbox persistence.
- Provider integration remains disabled by design; API returns `503 PROVIDER_UNAVAILABLE` until a real provider adapter and sandbox credentials are supplied.
- Added backend setup, idempotency implementation, test evidence, limitations, and remaining-work documentation.

## 2026-12-17 — Stage 7.1–7.3 PostgreSQL, payment lifecycle, and ledger core

- Added PostgreSQL 16 local Compose service with loopback binding, persistent volume, health check, and environment-supplied password.
- Added embedded ordered SQL migration runner with advisory locking, per-migration transaction, SHA-256 checksums, and immutable-applied-migration check.
- Added payment status state machine with explicit allowed transitions, terminal states, idempotent same-state no-op, version increment, and append-only status history carrying reason/request ID.
- Added database enforcement triggers so direct invalid status changes are rejected.
- Added exact-decimal double-entry payment-success journal: debit provider clearing (asset), credit merchant payable (liability), gross amount only.
- Added atomic PostgreSQL transition + ledger journal + outbox transaction; database constraints reject unbalanced journals, currency mismatch, and posted-ledger mutation.
- Added opt-in disposable-PostgreSQL integration tests and updated backend, audit, pending-work, known-limitations, and test documentation.
- No frontend source, APPROVED OpenAPI operation, or PROPOSED endpoint status was changed. PostgreSQL runtime and real-provider integration remain unverified because Docker/PostgreSQL and network access to the pinned pgx module were unavailable.

## 2026-12-18 — Stage 7.4–7.8 provider sandbox, outbox/webhooks, reconciliation

- Added `ProviderStatusReader` and a development/test-only sandbox adapter. It returns a visibly non-settling `FLOWPAY_SANDBOX_ONLY:` value; production mode remains disabled by default.
- Added normalized provider callback HMAC-SHA256 verification, five-minute timestamp validation at the ingestion command, strict event parsing, and atomic provider-event deduplication with lifecycle/ledger/outbox transitions.
- Added migration 003 for provider references, reconciliation schedules, provider event dedupe, webhook endpoints, and webhook delivery attempts.
- Added outbox fan-out, leased delivery claims, signed webhook delivery, HTTPS/public destination validation, no-proxy/no-redirect transport, exponential retries, and terminal dead-letter state.
- Added provider status reconciliation worker and tools for registering webhook endpoints and ingesting normalized signed provider events.
- Added Docker multi-target build and Compose services for PostgreSQL, migrations, API, worker, and optional operations tools.
- Added explicit CORS preflight behavior limited to the approved POST method and request header allowlist.
- Updated API integration, backend setup, audit, test, pending-work, known-limitations, roadmap, and staging checklist documentation.
- No frontend source or OpenAPI contract file was changed; no public HTTP route was added; the single APPROVED `POST /v1/payments` operation remains unchanged and 88 PROPOSED operations remain PROPOSED.
- Default-tag tests, race tests, vet, and build passed. PostgreSQL-tagged builds, live DB migration/integration, Docker builds, and provider/staging verification remain blocked by unavailable pgx download and external systems.

## 2026-12-18 — Stage 7.4–7.8 final hardening

- Enforced provider identity (provider name/reference) before accepting a successful provider adapter result.
- Added regression coverage for missing reconciliation identity.
- Reconciled API CORS documentation with the narrow, exact-origin POST preflight middleware; no HTTP or OpenAPI operation was added.
- Re-ran Go tests/race/vet/build and contract-preservation comparisons; see `docs/test-report.md` for precise evidence and environment blockers.
