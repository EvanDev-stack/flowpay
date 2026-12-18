import { apiRequest, buildQueryString } from "@/lib/api/client";
import { ADMIN_ENDPOINTS, MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import {
  adminPermissionCatalogSchema,
  adminRoleListSchema,
  adminRoleResponseSchema,
  inviteTeamMemberInputSchema,
  merchantPermissionCatalogSchema,
  teamListSchema,
  teamMemberResponseSchema,
  updateAdminRoleInputSchema,
  updateTeamMemberInputSchema,
} from "@/schemas/workflows";

export async function listTeam() {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS.team}${buildQueryString({ page: 1, page_size: 100 })}`,
  );
  return teamListSchema.parse(raw);
}

export async function getMerchantPermissionCatalog() {
  return merchantPermissionCatalogSchema.parse(
    await apiRequest<unknown>(OPERATIONS.getMerchantPermissionCatalog.path),
  );
}

export async function inviteTeamMember(input: { email: string; role: string }) {
  const body = inviteTeamMemberInputSchema.parse(input);
  const raw = await apiRequest<unknown>(MERCHANT_ENDPOINTS.team, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return teamMemberResponseSchema.parse(raw).data;
}

export async function updateTeamMember(
  id: string,
  input: { role?: string; permissions?: string[]; status?: "ACTIVE" | "SUSPENDED" },
) {
  const body = updateTeamMemberInputSchema.parse(input);
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.updateTeamMember.path, { id }), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return teamMemberResponseSchema.parse(raw).data;
}

export async function removeTeamMember(id: string) {
  await apiRequest<unknown>(buildPath(OPERATIONS.removeTeamMember.path, { id }), {
    method: "DELETE",
  });
}

export async function listAdminRoles() {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.roles}${buildQueryString({ page: 1, page_size: 100 })}`,
  );
  return adminRoleListSchema.parse(raw);
}

export async function getAdminPermissionCatalog() {
  return adminPermissionCatalogSchema.parse(
    await apiRequest<unknown>(OPERATIONS.getAdminPermissionCatalog.path),
  );
}

export async function updateAdminRole(id: string, input: { permissions: string[] }) {
  const body = updateAdminRoleInputSchema.parse(input);
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.updateAdminRole.path, { id }), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return adminRoleResponseSchema.parse(raw).data;
}
