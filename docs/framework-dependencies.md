# Framework and dependency boundaries

## Runtime stack

- React 19 and TypeScript provide the interface and domain-safe request types.
- TanStack Start/Router host file-based routes and SSR temporarily; TanStack Query manages API request freshness and mutation invalidation.
- Vite builds and serves the app; Tailwind CSS v4 and shadcn/Radix primitives implement the shared visual system.
- Zod validates public form input and proposed API/session shapes.
- Recharts renders backend-supplied metrics/series only.
- MSW is a development/test-only tool, enabled by a strict environment gate and excluded by the production build guard.

## Framework-independent boundary

Keep API paths, request/response schemas, permission definitions, validation rules, and service semantics independent from TanStack route modules. Do not put payment business logic or a substitute Go backend in TanStack server functions. Do not place merchant API keys or provider secrets in `VITE_*` variables or browser code.

## Dependencies to review before adding

Prefer existing React, TanStack, Zod, Tailwind, shadcn/Radix, Recharts, and MSW packages. New packages that perform server-side work require a runtime/worker compatibility review. Dependency names and versions are listed in `package.json`; there are no new production dependencies for the API contract or tests in this delivery.
