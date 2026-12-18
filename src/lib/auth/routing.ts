import type { AppRole } from "@/lib/auth/permissions";

export type RoleHomePath = "/merchant/overview" | "/admin/overview";

/**
 * Landing page for an authenticated session. The role always comes from the session the
 * backend returned (never from the form, the URL, or a client-side guess).
 */
export function homePathForRole(role: AppRole): RoleHomePath {
  return role === "admin" ? "/admin/overview" : "/merchant/overview";
}
