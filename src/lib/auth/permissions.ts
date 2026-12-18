/**
 * Permission model.
 *
 * AUTHORITY: the Go backend is the only authority for authorization. The session
 * returned by `GET /v1/auth/session` carries `permissions: string[]`; the UI only
 * uses that list to decide what to *show* (navigation, buttons). Every operation is
 * re-checked server-side, and the UI must surface 403 responses from the backend.
 *
 * `ROLE_PERMISSIONS` below is NOT used to authorize anything in the UI. It is a
 * reference catalog of the permission keys the frontend knows about, kept for tests,
 * documentation and the development-only MSW fixtures.
 */
export type AppRole = "merchant" | "admin";

export type Permission =
  // Merchant (existing keys)
  | "merchant:dashboard:read"
  | "merchant:transactions:read"
  | "merchant:links:write"
  | "merchant:requests:write"
  | "merchant:providers:manage"
  | "merchant:keys:manage"
  | "merchant:webhooks:manage"
  | "merchant:balance:read"
  | "merchant:settlements:read"
  | "merchant:withdrawals:manage"
  | "merchant:reports:read"
  | "merchant:team:manage"
  | "merchant:settings:manage"
  // Merchant (PROPOSED additions)
  | "merchant:reports:export"
  // Admin (existing keys)
  | "admin:system:read"
  | "admin:merchants:manage"
  | "admin:transactions:read"
  | "admin:providers:manage"
  | "admin:fees:manage"
  | "admin:settlements:manage"
  | "admin:withdrawals:approve"
  | "admin:users:manage"
  | "admin:roles:manage"
  | "admin:logs:read"
  | "admin:audit:read"
  | "admin:configuration:manage"
  | "admin:security:read"
  | "admin:security:manage"
  // Admin (PROPOSED additions: read-only counterparts so auditors can view without acting)
  | "admin:providers:read"
  | "admin:settlements:read"
  | "admin:withdrawals:read"
  | "admin:roles:read";

/** Reference catalog only. See the note at the top of this file. */
export const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  merchant: [
    "merchant:dashboard:read",
    "merchant:transactions:read",
    "merchant:links:write",
    "merchant:requests:write",
    "merchant:providers:manage",
    "merchant:keys:manage",
    "merchant:webhooks:manage",
    "merchant:balance:read",
    "merchant:settlements:read",
    "merchant:withdrawals:manage",
    "merchant:reports:read",
    "merchant:reports:export",
    "merchant:team:manage",
    "merchant:settings:manage",
  ],
  admin: [
    "admin:system:read",
    "admin:merchants:manage",
    "admin:transactions:read",
    "admin:providers:read",
    "admin:providers:manage",
    "admin:fees:manage",
    "admin:settlements:read",
    "admin:settlements:manage",
    "admin:withdrawals:read",
    "admin:withdrawals:approve",
    "admin:users:manage",
    "admin:roles:read",
    "admin:roles:manage",
    "admin:logs:read",
    "admin:audit:read",
    "admin:configuration:manage",
    "admin:security:read",
    "admin:security:manage",
  ],
};

/** A permission requirement: a single key, or "any of" a list of keys. */
export type PermissionRequirement = Permission | readonly Permission[];

/** Anything that carries the backend-issued permission list (e.g. the dashboard session). */
export type PermissionHolder = { readonly permissions: readonly string[] };

/**
 * @deprecated Static role lookup. Use {@link sessionHasPermission} so the backend-issued
 * permission list decides what the UI shows.
 */
export function hasPermission(role: AppRole | null, permission: Permission): boolean {
  return role !== null && ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * @deprecated Static role lookup. Use {@link sessionHasAnyPermission}.
 */
export function hasAnyPermission(
  role: AppRole | null,
  permissions: readonly Permission[],
): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}

/** True when the backend-issued session permissions include `permission`. */
export function sessionHasPermission(
  holder: PermissionHolder | null | undefined,
  permission: string,
): boolean {
  return holder != null && holder.permissions.includes(permission);
}

/** True when the backend-issued session permissions include at least one of `permissions`. */
export function sessionHasAnyPermission(
  holder: PermissionHolder | null | undefined,
  permissions: readonly string[],
): boolean {
  return permissions.some((permission) => sessionHasPermission(holder, permission));
}

/** Evaluates a {@link PermissionRequirement} against a session. */
export function sessionSatisfies(
  holder: PermissionHolder | null | undefined,
  requirement: PermissionRequirement | string | readonly string[],
): boolean {
  return typeof requirement === "string"
    ? sessionHasPermission(holder, requirement)
    : sessionHasAnyPermission(holder, requirement);
}
