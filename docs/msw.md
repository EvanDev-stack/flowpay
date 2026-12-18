# Development and test MSW

MSW is for development and automated tests only. Every response includes the `X-Data-Mode: SIMULATED` header and a `data_mode: "SIMULATED"` body field where a body exists. It cannot post to a real ledger or change a production balance. Nothing under `src/mocks/` (except `config.ts` and `production-guard.ts`) may reach a production bundle.

## Enable in local development

```text
VITE_API_BASE_URL=http://localhost:8080
VITE_ENABLE_MSW=true
```

Restart the dev server after changing environment values. The app shows a persistent `SIMULATED DATA · DEVELOPMENT ONLY · NO LIVE FUNDS` banner and waits for the worker before rendering API-backed screens. MSW starts only when Vite is in development mode and the flag is exactly `true`; a production build ignores the flag.

## Simulated accounts (documentation only; never shown in the login UI)

All accounts share the password `Simulated-Pass-2026!`. They exist only in the mock layer.

| Email                   | Area                         | What it can do                                                                          |
| ----------------------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| `admin@example.test`    | admin                        | Everything, including withdrawal approval, reconciliation, provider and role management |
| `auditor@example.test`  | admin                        | Read-only admin: sees detail pages, every mutation answers 403                          |
| `merchant@example.test` | merchant (`sim_merchant_01`) | Owner: all merchant permissions                                                         |
| `staff@example.test`    | merchant                     | Limited: dashboard, transactions, balance, settlements and reports read only            |

Merchant and admin accounts are separated: an admin session on a merchant route (or the reverse) gets `403 FORBIDDEN_AREA`. Merchant data is scoped per merchant (another merchant's record answers 404).

## What the simulation covers

- Auth: CSRF, login (`401 INVALID_CREDENTIALS`), register, session, logout, profile read/update, contact form (`202`, or `422` on invalid input).
- Every list/overview endpoint used by the dashboard, plus create endpoints, with per-merchant scoping, pagination, search and status filters.
- Workflows: API keys, withdrawals, settlements and reconciliation, providers, team and permissions, admin roles, report export (jobs advance QUEUED to PROCESSING to READY on successive list reads).
- Idempotency: replaying the same `Idempotency-Key` returns the original result with `Idempotent-Replay: true`; the one-time API key secret is omitted on a replay.
- Event stream `GET /v1/events/stream` (browser only; jsdom/Node have no `EventSource`).
- Anything else under `/v1/` answers `501 SIMULATED_ENDPOINT_NOT_MOCKED`.

The one-time API key value in the mock looks like `np_sim_live_001_SIMULATED_ONLY_NOT_A_REAL_SECRET` and is not a credential.

## Automated tests and production guard

- `src/mocks/test-server.ts` runs the same handlers in Node; unhandled network frames are errors.
- `bun run test` runs all tests (unit, MSW integration, UI).
- `bun run build` then `bun run test` also runs `production-bundle.test.ts`, which scans the build output for the MSW runtime, simulated accounts, secrets, IDs and fixtures. The scanner has a positive-control test. Vite also fails the build if MSW modules enter the module graph.

Do not treat simulated responses as contract approval, demo customer data or financial truth.
