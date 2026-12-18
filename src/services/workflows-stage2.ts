import { apiRequest, buildQueryString } from "@/lib/api/client";
import { ADMIN_ENDPOINTS, MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import { idempotentRequest } from "@/lib/api/idempotent-request";
import {
  accountDataSchema,
  accountListSchema,
  adminUserDataSchema,
  adminUserListSchema,
  auditDataSchema,
  auditListSchema,
  configurationInputSchema,
  createAdminUserInputSchema,
  createFeeRuleInputSchema,
  createMerchantInputSchema,
  createPaymentLinkInputSchema,
  createPaymentRequestInputSchema,
  feeDataSchema,
  feeListSchema,
  configListSchema,
  ledgerListSchema,
  merchantDataSchema,
  merchantListSchema,
  paymentLinkDataSchema,
  paymentLinkListSchema,
  paymentMethodDataSchema,
  paymentMethodListSchema,
  paymentRequestDataSchema,
  paymentRequestListSchema,
  securityEventDataSchema,
  securityEventListSchema,
  systemLogDataSchema,
  systemLogListSchema,
  transactionDataSchema,
  transactionListSchema,
  updateAdminUserInputSchema,
  updateFeeRuleInputSchema,
  webhookConfigInputSchema,
  webhookEventDataSchema,
  webhookEventListSchema,
  merchantSettingsInputSchema,
  merchantSettingListSchema,
} from "@/schemas/workflows-stage2";
import type { DashboardArea } from "@/services/resources";

const PAGE_SIZE = 10;

type ListParams = { page: number; search?: string; status?: string };

// ---- Transactions ----------------------------------------------------------------------------
export async function listTransactions(
  area: DashboardArea,
  params: ListParams & { method?: string },
) {
  const base = area === "admin" ? ADMIN_ENDPOINTS.transactions : MERCHANT_ENDPOINTS.transactions;
  const raw = await apiRequest<unknown>(
    `${base}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
      method: params.method,
    })}`,
  );
  return transactionListSchema.parse(raw);
}

export async function getTransaction(area: DashboardArea, id: string) {
  const operation =
    area === "admin" ? OPERATIONS.getAdminTransaction : OPERATIONS.getMerchantTransaction;
  const raw = await apiRequest<unknown>(buildPath(operation.path, { id }));
  return transactionDataSchema.parse(raw).data;
}

// ---- Payment links ----------------------------------------------------------------------------
export async function listPaymentLinks(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS["payment-links"]}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return paymentLinkListSchema.parse(raw);
}

export async function getPaymentLink(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getPaymentLink.path, { id }));
  return paymentLinkDataSchema.parse(raw).data;
}

export async function createPaymentLink(
  input: { name: string; amount: number; description?: string | undefined },
  idempotencyKey: string,
) {
  const body = createPaymentLinkInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    MERCHANT_ENDPOINTS["payment-links"],
    { method: "POST", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return paymentLinkDataSchema.parse(raw).data;
}

export async function cancelPaymentLink(id: string, idempotencyKey: string) {
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.cancelPaymentLink.path, { id }),
    { method: "POST", body: "{}" },
    { idempotencyKey },
  );
  return paymentLinkDataSchema.parse(raw).data;
}

// ---- Payment requests -------------------------------------------------------------------------
export async function listPaymentRequests(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS["payment-requests"]}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return paymentRequestListSchema.parse(raw);
}

export async function getPaymentRequest(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getPaymentRequest.path, { id }));
  return paymentRequestDataSchema.parse(raw).data;
}

export async function createPaymentRequest(
  input: {
    customer_email: string;
    amount: number;
    description: string;
    due_at?: string | undefined;
  },
  idempotencyKey: string,
) {
  const body = createPaymentRequestInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    MERCHANT_ENDPOINTS["payment-requests"],
    { method: "POST", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return paymentRequestDataSchema.parse(raw).data;
}

export async function cancelPaymentRequest(id: string, idempotencyKey: string) {
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.cancelPaymentRequest.path, { id }),
    { method: "POST", body: "{}" },
    { idempotencyKey },
  );
  return paymentRequestDataSchema.parse(raw).data;
}

// ---- Payment methods --------------------------------------------------------------------------
export async function listPaymentMethods(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS["payment-methods"]}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return paymentMethodListSchema.parse(raw);
}

export async function getPaymentMethod(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getPaymentMethod.path, { id }));
  return paymentMethodDataSchema.parse(raw).data;
}

// ---- Balance: accounts and ledger --------------------------------------------------------------
export async function listAccounts() {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS.balance}${buildQueryString({ page: 1, page_size: 20 })}`,
  );
  return accountListSchema.parse(raw);
}

export async function getAccount(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getMerchantAccount.path, { id }));
  return accountDataSchema.parse(raw).data;
}

export async function listLedger(params: ListParams & { entry_type?: string }) {
  const raw = await apiRequest<unknown>(
    `${OPERATIONS.listMerchantLedger.path}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      entry_type: params.entry_type,
    })}`,
  );
  return ledgerListSchema.parse(raw);
}

// ---- Webhooks ----------------------------------------------------------------------------------
export async function listWebhookEvents(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS.webhooks}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return webhookEventListSchema.parse(raw);
}

export async function getWebhookEvent(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getWebhookEvent.path, { id }));
  return webhookEventDataSchema.parse(raw).data;
}

export async function retryWebhookEvent(id: string, idempotencyKey: string) {
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.retryWebhookEvent.path, { id }),
    { method: "POST", body: "{}" },
    { idempotencyKey },
  );
  return webhookEventDataSchema.parse(raw).data;
}

export async function saveWebhookConfig(input: { webhook_url: string }) {
  const body = webhookConfigInputSchema.parse(input);
  return apiRequest<unknown>(OPERATIONS.updateWebhookConfig.path, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function listMerchantSettings() {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS.settings}${buildQueryString({ page: 1, page_size: 100 })}`,
  );
  return merchantSettingListSchema.parse(raw);
}

export async function saveMerchantSettings(
  input: {
    business_name: string;
    support_email?: string | undefined;
    settlement_cutoff?: string | undefined;
  },
  idempotencyKey: string,
) {
  const body = merchantSettingsInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    OPERATIONS.updateMerchantSettings.path,
    { method: "PUT", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return recordDataAsRecord(raw);
}

function recordDataAsRecord(raw: unknown) {
  const body = raw as { data?: Record<string, unknown> };
  return body.data ?? ({} as Record<string, unknown>);
}

// ---- Admin: merchants --------------------------------------------------------------------------
export async function listMerchants(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.merchants}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return merchantListSchema.parse(raw);
}

export async function getMerchant(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getAdminMerchant.path, { id }));
  return merchantDataSchema.parse(raw).data;
}

export async function createMerchant(
  input: { name: string; email: string },
  idempotencyKey: string,
) {
  const body = createMerchantInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    ADMIN_ENDPOINTS.merchants,
    { method: "POST", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return merchantDataSchema.parse(raw).data;
}

export async function setMerchantStatus(
  id: string,
  action: "suspend" | "activate",
  idempotencyKey: string,
) {
  const operation = action === "suspend" ? OPERATIONS.suspendMerchant : OPERATIONS.activateMerchant;
  const raw = await idempotentRequest<unknown>(
    buildPath(operation.path, { id }),
    { method: "POST", body: "{}" },
    { idempotencyKey },
  );
  return merchantDataSchema.parse(raw).data;
}

// ---- Admin: fees -------------------------------------------------------------------------------
export async function listFees(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.fees}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return feeListSchema.parse(raw);
}

export async function getFeeRule(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getFeeRule.path, { id }));
  return feeDataSchema.parse(raw).data;
}

export async function createFeeRule(
  input: { merchant_id: string; rate: number },
  idempotencyKey: string,
) {
  const body = createFeeRuleInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    ADMIN_ENDPOINTS.fees,
    { method: "POST", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return feeDataSchema.parse(raw).data;
}

export async function updateFeeRule(
  id: string,
  input: { rate?: number; status?: "ACTIVE" | "INACTIVE" },
) {
  const body = updateFeeRuleInputSchema.parse(input);
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.updateFeeRule.path, { id }), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return feeDataSchema.parse(raw).data;
}

// ---- Admin: users ------------------------------------------------------------------------------
export async function listAdminUsers(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.users}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return adminUserListSchema.parse(raw);
}

export async function getAdminUser(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getAdminUser.path, { id }));
  return adminUserDataSchema.parse(raw).data;
}

export async function createAdminUser(
  input: { email: string; role: string },
  idempotencyKey: string,
) {
  const body = createAdminUserInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(
    ADMIN_ENDPOINTS.users,
    { method: "POST", body: JSON.stringify(body) },
    { idempotencyKey },
  );
  return adminUserDataSchema.parse(raw).data;
}

export async function updateAdminUser(
  id: string,
  input: { status?: "ACTIVE" | "SUSPENDED"; role?: string },
) {
  const body = updateAdminUserInputSchema.parse(input);
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.updateAdminUser.path, { id }), {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return adminUserDataSchema.parse(raw).data;
}

// ---- Admin: configuration -----------------------------------------------------------------------
export async function listConfiguration() {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.configuration}${buildQueryString({ page: 1, page_size: 100 })}`,
  );
  return configListSchema.parse(raw);
}

export async function saveConfiguration(values: Record<string, string>, idempotencyKey: string) {
  const body = configurationInputSchema.parse(values);
  return idempotentRequest<unknown>(
    OPERATIONS.updateConfiguration.path,
    { method: "PUT", body: JSON.stringify(body) },
    { idempotencyKey },
  );
}

// ---- Admin: audit logs, security events, system logs ---------------------------------------------
export async function listAuditLogs(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS["audit-logs"]}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return auditListSchema.parse(raw);
}

export async function getAuditLog(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getAuditLog.path, { id }));
  return auditDataSchema.parse(raw).data;
}

export async function listSecurityEvents(params: ListParams) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS.security}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      status: params.status,
    })}`,
  );
  return securityEventListSchema.parse(raw);
}

export async function getSecurityEvent(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getSecurityEvent.path, { id }));
  return securityEventDataSchema.parse(raw).data;
}

export async function acknowledgeSecurityEvent(id: string, idempotencyKey: string) {
  const raw = await idempotentRequest<unknown>(
    buildPath(OPERATIONS.acknowledgeSecurityEvent.path, { id }),
    { method: "POST", body: "{}" },
    { idempotencyKey },
  );
  return securityEventDataSchema.parse(raw).data;
}

export async function listSystemLogs(params: ListParams & { level?: string; service?: string }) {
  const raw = await apiRequest<unknown>(
    `${ADMIN_ENDPOINTS["system-logs"]}${buildQueryString({
      page: params.page,
      page_size: PAGE_SIZE,
      search: params.search,
      level: params.level,
      service: params.service,
    })}`,
  );
  return systemLogListSchema.parse(raw);
}

export async function getSystemLog(id: string) {
  const raw = await apiRequest<unknown>(buildPath(OPERATIONS.getSystemLog.path, { id }));
  return systemLogDataSchema.parse(raw).data;
}
