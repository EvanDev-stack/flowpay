# TanStack Start to Next.js migration notes

TanStack Start is the current temporary host. Migration is a framework change, not a route-file rename; preserve the backend contract and move each framework boundary deliberately.

## Routing and layouts

1. Map public file routes to Next.js App Router `app/.../page.tsx` files while preserving every public, merchant, and admin URL.
2. Map `PublicShell`, merchant dashboard, and admin dashboard to explicit nested layouts. Keep route modules thin and domain/page services framework-independent.
3. Rebuild route metadata using Next.js `metadata`/`generateMetadata`; reproduce the current title, description, Open Graph, and Twitter metadata.
4. Recreate not-found and error boundaries with Next.js `not-found.tsx` and `error.tsx`; verify deep links and reloads for all 34 routes.

## SSR, client components, and data loading

1. Audit each current route and shared component for server/client responsibilities. The dashboard shell is client-only today because it uses React Query and browser auth state; retain an explicit client boundary or redesign session bootstrap safely.
2. Replace TanStack Router loaders and router context with a documented server/client data-loading strategy. Do not assume a `useQuery` call automatically becomes a server loader.
3. Rebuild QueryClient lifecycle and hydration/dehydration so request caches never leak between server requests and profile/session data is never publicly cached.
4. Preserve loading, empty, error, retry, and invalidation behavior; test mutation invalidations against each affected query key.

## Authentication, middleware, and security

1. Keep session issuance, cookie attributes, CSRF validation, role resolution, and permission enforcement in the external Go backend.
2. Port any UI route guard to Next.js middleware/layout only as a user-experience measure. Every backend endpoint must continue checking the session and permissions itself.
3. Preserve HttpOnly, Secure, SameSite cookies and credentials-included requests; do not move a merchant bearer key into client state or environment variables prefixed with `NEXT_PUBLIC_`.
4. Recheck CSRF token forwarding, sign-in/sign-out transitions, profile cache invalidation, and no-store/private cache headers with integration tests.

## Environment and build tooling

1. Rename browser-safe `VITE_API_BASE_URL` to a deliberately public `NEXT_PUBLIC_API_BASE_URL` only after confirming the deployed origin is non-secret; update Zod validation and deployment settings.
2. Keep private credentials in server-only environment variables, never in `NEXT_PUBLIC_*`.
3. Replace Vite/MSW dev-server asset serving and the current Vite production-exclusion plugin with Next-specific development wiring and an equivalent production-output assertion. MSW must remain disabled and absent from production bundles.
4. Replace Vite/Tailwind/shadcn integration only where Next's tooling requires it; verify CSS tokens, fonts, assets, and theme hydration.

## Framework-specific dependencies and completion checks

Review TanStack Router/Start, `ClientOnly`, router context, generated route tree, Vite plugins, SSR entry/config, and dev-only worker serving individually. Keep React Query, Zod, domain services, route-independent permissions, and API types if still appropriate. Before calling migration complete, run typecheck, production build, unit/API tests, route coverage, auth/profile checks, security review, and browser validation against the actual Go API staging contract.
