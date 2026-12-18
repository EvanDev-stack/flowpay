# Stage 7.1–7.3 — PostgreSQL, payment state machine, and ledger core

**Date:** 2026-12-17  
**Scope:** Continue from the Stage 6 monorepo without rebuilding frontend pages or changing the approved OpenAPI operation.

## 7.1 PostgreSQL integration foundation

- Added `compose.yaml` with PostgreSQL 16, a persistent named volume, loopback-only port binding, and a health check.
- Added `stage7.env.example`; a local `.env` must be created and its password replaced before running Compose.
- Added embedded, ordered SQL migrations under `backend/migrations/`.
- Added `go run -tags postgres ./cmd/migrate` migration runner. It acquires a session advisory lock, applies each migration transactionally, records SHA-256 checksums, and rejects edits to already-applied migration files.
- Added `002_payment_lifecycle_ledger.sql` with versioned payment status, append-only transition history, legal transition enforcement, ledger entry currency checks, posted-journal immutability, and deferred balance checks.

## 7.2 Double-entry ledger

A successful payment is posted as a gross-value journal:

| Account | Type | Direction | Amount |
|---|---|---|---|
| Provider clearing | Asset | Debit | Payment gross amount |
| Merchant payable | Liability | Credit | Payment gross amount |

All amounts are handled as decimal strings and exact rational arithmetic in domain validation. No binary floating point is used. Fee/tax/settlement deductions are deliberately excluded until the fee contract and provider settlement semantics are approved.

The posting runs in the same PostgreSQL transaction as the status change, status history, and outbox event. If any step fails, the transaction rolls back. Journal identity is deterministic per payment and protected by the database's unique reference constraint.

## 7.3 Payment state machine

Allowed changes:

- `PENDING` → `SUCCEEDED`, `FAILED`, `CANCELLED`, or `UNKNOWN`.
- `UNKNOWN` → `SUCCEEDED`, `FAILED`, or `CANCELLED` after trusted reconciliation.
- Repeating the current state is an idempotent no-op.
- `SUCCEEDED`, `FAILED`, and `CANCELLED` are terminal in this slice.

Both the Go domain and PostgreSQL trigger enforce the transition rules. The database increments `version` and records an append-only audit event with reason and request ID on every actual status change.

`SUCCEEDED` triggers a balanced ledger post. Failure/cancellation/unknown states do not create a payment-success journal.

## Interfaces

- `payment.CanTransition(from, to)` is the domain transition rule.
- `payment.Service.TransitionStatus(...)` is the internal use-case entry point.
- `postgres.Repository.TransitionPayment(...)` locks the merchant-owned payment row, validates the transition, updates status, posts ledger where applicable, emits the outbox event, and commits atomically.
- `ledger.NewPaymentSuccessJournal(...)` creates the deterministic two-entry journal.
- `ledger.Validate(...)` verifies exact debit/credit equality, account distinction, currency consistency, and positive precision-limited amounts.

No new public HTTP route has been added. All 88 proposed operations stay PROPOSED; only `POST /v1/payments` remains APPROVED. A trusted provider webhook/reconciliation worker still needs signature verification before calling the lifecycle use case.

## Verification status

The default Go suite, race detector, vet, and source build are run separately and recorded in `docs/test-report.md`. Migration SQL parsing is tested, but PostgreSQL itself is not available in the build container. PostgreSQL integration tests are provided behind the `postgres` build tag and require `FLOWPAY_TEST_DATABASE_URL`. They are not reported as passed until run against a real disposable PostgreSQL database.

## Not included

- No real payment provider or QRIS/VA/e-wallet action.
- No public status-transition endpoint.
- No fee calculation, refund, reversal, settlement, or merchant withdrawal accounting.
- No webhook signature verification, outbox publisher, reconciliation worker, or live staging evidence.
- No claim of PCI DSS certification, compliance approval, or production readiness.
