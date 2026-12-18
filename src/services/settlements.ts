import { apiRequest, buildQueryString } from "@/lib/api/client";
import { ADMIN_ENDPOINTS, MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import { idempotentRequest } from "@/lib/api/idempotent-request";
import {
  resolveSettlementInputSchema,
  settlementDetailResponseSchema,
  settlementListSchema,
} from "@/schemas/workflows";
import type { DashboardArea } from "@/services/resources";

export async function listSettlements(
  area: DashboardArea,
  params: { page: number; status?: string; reconciliation_status?: string },
) {
  const base = area === "admin" ? ADMIN_ENDPOINTS.settlements : MERCHANT_ENDPOINTS.settlements;
  const raw = await apiRequest<unknown>(
    `${base}${buildQueryString({
      page: params.page,
      page_size: 10,
      status: params.status,
      reconciliation_status: params.reconciliation_status,
    })}`,
  );
  return settlementListSchema.parse(raw);
}

export async function getSettlement(area: DashboardArea, id: string) {
  const operation =
    area === "admin" ? OPERATIONS.getAdminSettlement : OPERATIONS.getMerchantSettlement;
  const raw = await apiRequest<unknown>(buildPath(operation.path, { id }));
  return settlementDetailResponseSchema.parse(raw).data;
}

export async function reconcileSettlement(id: string) {
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.reconcileAdminSettlement.path, { id }),
    {
      method: "POST",
    },
  );
  return settlementDetailResponseSchema.parse(raw).data;
}

export async function resolveSettlement(id: string, input: { note: string }) {
  const body = resolveSettlementInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.resolveAdminSettlement.path, { id }),
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return settlementDetailResponseSchema.parse(raw).data;
}
