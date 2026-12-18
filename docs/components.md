# Shared interface components

## Layouts

- `PublicShell` provides the public navigation and footer for the landing, information, contact, and auth pages.
- `MerchantDashboardLayout` and `AdminDashboardLayout` use a shared dashboard shell with role-specific navigation, a profile avatar/name, a theme control, and sign-out.
- Dashboard route files stay declarative: they select the shared shell/page configuration rather than implementing a second navigation or permission system.

## Data and states

- `DataTable` renders columns inferred from returned records; fields that resemble secrets, credentials, API keys, passwords, tokens, private keys, or hashes are filtered out.
- `Pagination` reflects the backend's `meta` counts; the page request is refreshed when the selected page changes.
- Resource pages provide search/status filters, a create form where configured, and overview charts only from API responses.
- `LoadingState`, `EmptyState`, `ErrorState`, and `SuccessMessage` distinguish pending, genuinely empty, failed, and accepted requests. Empty data is not filled with production-looking fixtures.
- Form schemas validate public auth/contact and configured resource fields before network writes. The backend still validates every request.
- `ROLE_PERMISSIONS` centralizes the UI's merchant/admin permission map. It is not a security boundary and does not replace backend checks.

## Visual system

Use the semantic Tailwind/shadcn theme tokens in `src/styles.css`, preserving the premium, minimal fintech direction and light/dark theme behavior. Keep responsive navigation and semantic labels when extending these shared pieces.
