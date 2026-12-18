import { idempotentRequest } from "@/lib/api/idempotent-request";
import {
  ADMIN_ENDPOINTS,
  MERCHANT_ENDPOINTS,
  OPERATIONS,
  type AdminPageKey,
  type MerchantPageKey,
} from "@/lib/api/endpoints";
import { apiRequest, buildQueryString } from "@/lib/api/client";
import type { ProposedList, ProposedOverview, ProposedRecord } from "@/types/proposed";

export type DashboardArea = "merchant" | "admin";

export function getEndpoint(area: DashboardArea, page: string): string {
  if (area === "merchant" && page in MERCHANT_ENDPOINTS) {
    return MERCHANT_ENDPOINTS[page as MerchantPageKey];
  }
  if (area === "admin" && page in ADMIN_ENDPOINTS) {
    return ADMIN_ENDPOINTS[page as AdminPageKey];
  }
  throw new Error("Halaman tidak memiliki endpoint API yang terdaftar.");
}

export async function getOverview(area: DashboardArea, page: string): Promise<ProposedOverview> {
  return apiRequest<ProposedOverview>(getEndpoint(area, page));
}

export async function getRecords(
  area: DashboardArea,
  page: string,
  params: { page: number; page_size: number; search?: string; status?: string },
): Promise<ProposedList<ProposedRecord>> {
  const query = buildQueryString(params);
  return apiRequest<ProposedList<ProposedRecord>>(`${getEndpoint(area, page)}${query}`);
}

export async function createRecord(
  area: DashboardArea,
  page: string,
  payload: Record<string, string | number>,
  options: { idempotencyKey?: string } = {},
): Promise<ProposedRecord> {
  const isWebhookConfig = area === "merchant" && page === "webhooks";
  const body = JSON.stringify(payload);
  if (isWebhookConfig) {
    return apiRequest<ProposedRecord>(OPERATIONS.updateWebhookConfig.path, { method: "PUT", body });
  }
  return idempotentRequest<ProposedRecord>(
    getEndpoint(area, page),
    { method: "POST", body },
    options,
  );
}
