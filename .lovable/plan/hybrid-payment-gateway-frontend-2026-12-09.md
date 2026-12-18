# Hybrid Payment Gateway Frontend

## Goal
Build the approved 34-page frontend in TanStack Start/React/TypeScript, keeping the Go backend external and all production data API-backed. Do not enable Lovable Cloud or invent an alternate backend.

## Implementation
1. Document the immutable `POST /v1/payments` contract separately from proposed dashboard/auth/admin endpoints. Add reviewed OpenAPI files, proposal rationale, consistent error/auth conventions, framework/migration notes, component and API-integration docs, MSW guidance, changelog, and pending work.
2. Add validated public API configuration, a centralized cookie-credential API client, typed API errors, schemas/types, and domain service/query layers. Frontend dashboard authentication uses secure HttpOnly cookie sessions and backend permission enforcement; no merchant API keys or secrets enter the browser.
3. Establish semantic fintech design tokens, persistent light/dark theme behavior, shared public/merchant/admin shells, reusable data/form/state components, and responsive navigation.
4. Implement public pages (Landing, Features, Pricing, Documentation, Contact, Login, Register), 14 merchant pages, and 13 admin pages. Each connected view uses API requests and clear loading, empty, error, and success states; disconnected production APIs show an explicit backend-unreachable state, never fabricated production data.
5. Add route guards and a centralized permission map. The profile-dependent auth structure remains on hold until the user answers the profile question.
6. Add development/test-only MSW fixtures clearly marked `SIMULATED`, with runtime/build guards preventing production activation or inclusion. Keep approved payment request behavior distinct from proposed endpoints.
7. Add tests for API client/session behavior, route coverage, permissions, forms and MSW production exclusion; run relevant tests and report actual results. Verify the app's public and dashboard navigation and inspect build/runtime diagnostics.

## Technical decisions
- Keep TanStack Start as the temporary host; keep service, type, schema, and OpenAPI contracts framework-independent where practical.
- Read browser-safe API origin from `VITE_API_BASE_URL`; send requests with `credentials: "include"` and CSRF protection for state-changing session requests. Never use TanStack server functions for payment business logic.
- Treat every endpoint not explicitly approved in the supplied blueprint as `PROPOSED`; do not present proposals as finalized backend integration.
- A live Go backend URL/credentials are not supplied, so live-data verification is limited to the explicit API-unreachable experience unless connectivity is provided.
