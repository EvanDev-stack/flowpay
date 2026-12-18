/**
 * Single registry of every HTTP operation the frontend can issue.
 *
 * - Every path here MUST be documented in `docs/api/openapi.approved.yaml` or
 *   `docs/api/openapi.proposed.yaml` (enforced by `src/test/api-contract-coverage.test.ts`).
 * - Services must build URLs from this registry; hard-coded `/v1/...` literals elsewhere in
 *   `src/` fail the same test, so no endpoint can be used without being recorded.
 * - Only `POST /v1/payments` is APPROVED. Everything else is PROPOSED until the Go team
 *   approves it. Adding an entry here never changes that status.
 */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type ContractStatus = "APPROVED" | "PROPOSED";

export type ApiOperation = {
  readonly method: HttpMethod;
  /** OpenAPI-style template, e.g. `/v1/admin/withdrawals/{id}/approve`. */
  readonly path: string;
  readonly status: ContractStatus;
};

const proposed = (method: HttpMethod, path: string): ApiOperation => ({
  method,
  path,
  status: "PROPOSED",
});

export const OPERATIONS = {
  // Approved (server-to-server only; the dashboard never calls it with a browser credential)
  createPayment: { method: "POST", path: "/v1/payments", status: "APPROVED" },

  // Session, profile, public
  getCsrfToken: proposed("GET", "/v1/auth/csrf"),
  getSession: proposed("GET", "/v1/auth/session"),
  login: proposed("POST", "/v1/auth/login"),
  register: proposed("POST", "/v1/auth/register"),
  logout: proposed("POST", "/v1/auth/logout"),
  getProfile: proposed("GET", "/v1/profile"),
  updateProfile: proposed("PATCH", "/v1/profile"),
  submitContact: proposed("POST", "/v1/contact"),

  // Overviews
  merchantOverview: proposed("GET", "/v1/merchant/overview"),
  adminOverview: proposed("GET", "/v1/admin/overview"),

  // Merchant workflows
  updateWebhookConfig: proposed("PUT", "/v1/merchant/webhook-config"),
  revokeApiKey: proposed("POST", "/v1/merchant/api-keys/{id}/revoke"),
  rotateApiKey: proposed("POST", "/v1/merchant/api-keys/{id}/rotate"),
  updateMerchantProvider: proposed("PATCH", "/v1/merchant/provider-configs/{id}"),
  getMerchantSettlement: proposed("GET", "/v1/merchant/settlements/{id}"),
  getMerchantPermissionCatalog: proposed("GET", "/v1/merchant/permissions"),
  updateTeamMember: proposed("PATCH", "/v1/merchant/team/{id}"),
  removeTeamMember: proposed("DELETE", "/v1/merchant/team/{id}"),
  createReportExport: proposed("POST", "/v1/merchant/reports"),
  downloadReport: proposed("GET", "/v1/merchant/reports/{id}/download"),

  // Admin workflows
  updateAdminProvider: proposed("PATCH", "/v1/admin/provider-configs/{id}"),
  getAdminSettlement: proposed("GET", "/v1/admin/settlements/{id}"),
  reconcileAdminSettlement: proposed("POST", "/v1/admin/settlements/{id}/reconcile"),
  resolveAdminSettlement: proposed("POST", "/v1/admin/settlements/{id}/resolve"),
  getAdminWithdrawal: proposed("GET", "/v1/admin/withdrawals/{id}"),
  approveAdminWithdrawal: proposed("POST", "/v1/admin/withdrawals/{id}/approve"),
  rejectAdminWithdrawal: proposed("POST", "/v1/admin/withdrawals/{id}/reject"),
  getAdminPermissionCatalog: proposed("GET", "/v1/admin/permissions"),
  updateAdminRole: proposed("PATCH", "/v1/admin/roles/{id}"),

  // Stage 2 specialized dashboard workflows (all PROPOSED; no live contract yet)
  getMerchantTransaction: proposed("GET", "/v1/transactions/{id}"),
  getAdminTransaction: proposed("GET", "/v1/admin/transactions/{id}"),
  getPaymentLink: proposed("GET", "/v1/payment-links/{id}"),
  cancelPaymentLink: proposed("POST", "/v1/payment-links/{id}/cancel"),
  getPaymentRequest: proposed("GET", "/v1/payment-requests/{id}"),
  cancelPaymentRequest: proposed("POST", "/v1/payment-requests/{id}/cancel"),
  getPaymentMethod: proposed("GET", "/v1/merchant/payment-methods/{id}"),
  listMerchantLedger: proposed("GET", "/v1/merchant/ledger"),
  getMerchantAccount: proposed("GET", "/v1/merchant/accounts/{id}"),
  getWebhookEvent: proposed("GET", "/v1/merchant/webhook-events/{id}"),
  retryWebhookEvent: proposed("POST", "/v1/merchant/webhook-events/{id}/retry"),
  updateMerchantSettings: proposed("PUT", "/v1/merchant/settings"),
  getAdminMerchant: proposed("GET", "/v1/admin/merchants/{id}"),
  suspendMerchant: proposed("POST", "/v1/admin/merchants/{id}/suspend"),
  activateMerchant: proposed("POST", "/v1/admin/merchants/{id}/activate"),
  getFeeRule: proposed("GET", "/v1/admin/fees/{id}"),
  updateFeeRule: proposed("PATCH", "/v1/admin/fees/{id}"),
  getAdminUser: proposed("GET", "/v1/admin/users/{id}"),
  updateAdminUser: proposed("PATCH", "/v1/admin/users/{id}"),
  updateConfiguration: proposed("PUT", "/v1/admin/configuration"),
  getAuditLog: proposed("GET", "/v1/admin/audit-logs/{id}"),
  getSecurityEvent: proposed("GET", "/v1/admin/security-events/{id}"),
  acknowledgeSecurityEvent: proposed("POST", "/v1/admin/security-events/{id}/acknowledge"),
  getSystemLog: proposed("GET", "/v1/admin/system-logs/{id}"),


  // Collection operations used by list/create services (registered explicitly in Stage 5).
  listAdminAuditLogs: proposed("GET", "/v1/admin/audit-logs"),
  listAdminConfiguration: proposed("GET", "/v1/admin/configuration"),
  listAdminFees: proposed("GET", "/v1/admin/fees"),
  listAdminMerchants: proposed("GET", "/v1/admin/merchants"),
  listAdminProviderConfigs: proposed("GET", "/v1/admin/provider-configs"),
  listAdminRoles: proposed("GET", "/v1/admin/roles"),
  listAdminSecurityEvents: proposed("GET", "/v1/admin/security-events"),
  listAdminSettlements: proposed("GET", "/v1/admin/settlements"),
  listAdminSystemLogs: proposed("GET", "/v1/admin/system-logs"),
  listAdminTransactions: proposed("GET", "/v1/admin/transactions"),
  listAdminUsers: proposed("GET", "/v1/admin/users"),
  listAdminWithdrawals: proposed("GET", "/v1/admin/withdrawals"),
  listMerchantAccounts: proposed("GET", "/v1/merchant/accounts"),
  listMerchantApiKeys: proposed("GET", "/v1/merchant/api-keys"),
  listMerchantPaymentMethods: proposed("GET", "/v1/merchant/payment-methods"),
  listMerchantProviderConfigs: proposed("GET", "/v1/merchant/provider-configs"),
  listMerchantReports: proposed("GET", "/v1/merchant/reports"),
  listMerchantSettings: proposed("GET", "/v1/merchant/settings"),
  listMerchantSettlements: proposed("GET", "/v1/merchant/settlements"),
  listMerchantTeam: proposed("GET", "/v1/merchant/team"),
  listMerchantWebhookEvents: proposed("GET", "/v1/merchant/webhook-events"),
  listMerchantWithdrawals: proposed("GET", "/v1/merchant/withdrawals"),
  listPaymentLinks: proposed("GET", "/v1/payment-links"),
  listPaymentRequests: proposed("GET", "/v1/payment-requests"),
  listTransactions: proposed("GET", "/v1/transactions"),
  createAdminFees: proposed("POST", "/v1/admin/fees"),
  createAdminMerchants: proposed("POST", "/v1/admin/merchants"),
  createAdminUsers: proposed("POST", "/v1/admin/users"),
  createMerchantApiKeys: proposed("POST", "/v1/merchant/api-keys"),
  createMerchantProviderConfigs: proposed("POST", "/v1/merchant/provider-configs"),
  createMerchantTeam: proposed("POST", "/v1/merchant/team"),
  createMerchantWithdrawals: proposed("POST", "/v1/merchant/withdrawals"),
  createPaymentLinks: proposed("POST", "/v1/payment-links"),
  createPaymentRequests: proposed("POST", "/v1/payment-requests"),

  // Real-time (Server-Sent Events). The client is gated off until the contract is approved.
  eventStream: proposed("GET", "/v1/events/stream"),
} as const satisfies Record<string, ApiOperation>;

export type OperationName = keyof typeof OPERATIONS;

export const MERCHANT_ENDPOINTS = {
  overview: OPERATIONS.merchantOverview.path,
  transactions: OPERATIONS.listTransactions.path,
  "payment-links": OPERATIONS.listPaymentLinks.path,
  "payment-requests": OPERATIONS.listPaymentRequests.path,
  "payment-methods": OPERATIONS.listMerchantPaymentMethods.path,
  providers: OPERATIONS.listMerchantProviderConfigs.path,
  "api-keys": OPERATIONS.listMerchantApiKeys.path,
  webhooks: OPERATIONS.listMerchantWebhookEvents.path,
  balance: OPERATIONS.listMerchantAccounts.path,
  settlements: OPERATIONS.listMerchantSettlements.path,
  withdrawals: OPERATIONS.listMerchantWithdrawals.path,
  reports: OPERATIONS.listMerchantReports.path,
  team: OPERATIONS.listMerchantTeam.path,
  settings: OPERATIONS.listMerchantSettings.path,
} as const;

export const ADMIN_ENDPOINTS = {
  overview: OPERATIONS.adminOverview.path,
  merchants: OPERATIONS.listAdminMerchants.path,
  transactions: OPERATIONS.listAdminTransactions.path,
  providers: OPERATIONS.listAdminProviderConfigs.path,
  fees: OPERATIONS.listAdminFees.path,
  settlements: OPERATIONS.listAdminSettlements.path,
  withdrawals: OPERATIONS.listAdminWithdrawals.path,
  users: OPERATIONS.listAdminUsers.path,
  roles: OPERATIONS.listAdminRoles.path,
  "system-logs": OPERATIONS.listAdminSystemLogs.path,
  "audit-logs": OPERATIONS.listAdminAuditLogs.path,
  configuration: OPERATIONS.listAdminConfiguration.path,
  security: OPERATIONS.listAdminSecurityEvents.path,
} as const;

export const AUTH_ENDPOINTS = {
  csrf: OPERATIONS.getCsrfToken.path,
  session: OPERATIONS.getSession.path,
  login: OPERATIONS.login.path,
  register: OPERATIONS.register.path,
  logout: OPERATIONS.logout.path,
  profile: OPERATIONS.getProfile.path,
} as const;

export type MerchantPageKey = keyof typeof MERCHANT_ENDPOINTS;
export type AdminPageKey = keyof typeof ADMIN_ENDPOINTS;

/** Fills `{param}` placeholders with URL-encoded values; throws if a value is missing. */
export function buildPath(template: string, params: Record<string, string> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined || value === "") {
      throw new Error(`Parameter path "${name}" wajib diisi.`);
    }
    return encodeURIComponent(value);
  });
}
