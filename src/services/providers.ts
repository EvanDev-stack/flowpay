import { apiRequest, buildQueryString } from "@/lib/api/client";
import { ADMIN_ENDPOINTS, MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import {
  adminProviderUpdateSchema,
  merchantProviderUpdateSchema,
  providerListSchema,
  providerResponseSchema,
} from "@/schemas/workflows";
import type { DashboardArea } from "@/services/resources";

export async function listProviders(area: DashboardArea) {
  const base = area === "admin" ? ADMIN_ENDPOINTS.providers : MERCHANT_ENDPOINTS.providers;
  const raw = await apiRequest<unknown>(`${base}${buildQueryString({ page: 1, page_size: 100 })}`);
  return providerListSchema.parse(raw);
}

export async function updateMerchantProvider(
  id: string,
  input: { status?: "ACTIVE" | "INACTIVE"; routing_weight?: number },
) {
  const body = merchantProviderUpdateSchema.parse(input);
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.updateMerchantProvider.path, { id }), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return providerResponseSchema.parse(raw).data;
}

export async function updateAdminProvider(id: string, input: { status: "ACTIVE" | "INACTIVE" }) {
  const body = adminProviderUpdateSchema.parse(input);
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.updateAdminProvider.path, { id }), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return providerResponseSchema.parse(raw).data;
}
