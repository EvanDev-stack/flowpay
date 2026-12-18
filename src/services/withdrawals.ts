import { apiRequest, buildQueryString } from "@/lib/api/client";
import { ADMIN_ENDPOINTS, MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import { idempotentRequest } from "@/lib/api/idempotent-request";
import {
  approveWithdrawalInputSchema,
  merchantWithdrawalInputSchema,
  rejectWithdrawalInputSchema,
  withdrawalDetailResponseSchema,
  withdrawalListSchema,
  withdrawalSummarySchema,
} from "@/schemas/workflows";

export async function listAdminWithdrawals(params: { page: number; status?: string }) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.withdrawals}${buildQueryString({ page: params.page, page_size: 10, status: params.status })}`,
  );
  return withdrawalListSchema.parse(raw);
}

export async function getAdminWithdrawal(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getAdminWithdrawal.path, { id }));
  return withdrawalDetailResponseSchema.parse(raw).data;
}

export async function listMerchantWithdrawals(params: { page: number; status?: string }) {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS.withdrawals}${buildQueryString({ page: params.page, page_size: 10, status: params.status })}`,
  );
  return withdrawalListSchema.parse(raw);
}

export async function createMerchantWithdrawal(
  input: { amount: number; bank_account_id: string },
  idempotencyKey: string,
) {
  const body = merchantWithdrawalInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    MERCHANT_ENDPOINTS.withdrawals,
    { method: "POST", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return withdrawalSummarySchema.parse((raw as { data: unknown }).data);
}

export async function approveAdminWithdrawal(id: string, input: { note?: string | undefined }) {
  const body = approveWithdrawalInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.approveAdminWithdrawal.path, { id }),
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return withdrawalDetailResponseSchema.parse(raw).data;
}

export async function rejectAdminWithdrawal(id: string, input: { reason: string }) {
  const body = rejectWithdrawalInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.rejectAdminWithdrawal.path, { id }),
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  return withdrawalDetailResponseSchema.parse(raw).data;
}
