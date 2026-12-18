# Complete API endpoint inventory

> Generated from the three OpenAPI documents in this repository. Status is the document in which the operation is declared; it is not inferred from UI usage.

## Current totals

| Contract status | Paths | Operations |
|---|---:|---:|
| APPROVED | 1 | 1 |
| PROPOSED | 72 | 88 |
| DEPRECATED | 0 | 0 |
| **TOTAL** | **73** | **89** |

## Operations

| Status | Method | Path | operationId | Summary |
|---|---|---|---|---|
| APPROVED | `POST` | `/v1/payments` | `createPayment` | Create a payment |
| PROPOSED | `GET` | `/v1/admin/audit-logs` | `listAdminAuditLogs` | — |
| PROPOSED | `GET` | `/v1/admin/audit-logs/{id}` | `getAuditLog` | — |
| PROPOSED | `GET` | `/v1/admin/configuration` | `listAdminConfiguration` | — |
| PROPOSED | `PUT` | `/v1/admin/configuration` | `updateConfiguration` | — |
| PROPOSED | `GET` | `/v1/admin/fees` | `listAdminFees` | — |
| PROPOSED | `POST` | `/v1/admin/fees` | `createAdminFee` | — |
| PROPOSED | `GET` | `/v1/admin/fees/{id}` | `getFeeRule` | — |
| PROPOSED | `PATCH` | `/v1/admin/fees/{id}` | `updateFeeRule` | — |
| PROPOSED | `GET` | `/v1/admin/merchants` | `listAdminMerchants` | — |
| PROPOSED | `POST` | `/v1/admin/merchants` | `createAdminMerchant` | — |
| PROPOSED | `GET` | `/v1/admin/merchants/{id}` | `getAdminMerchant` | — |
| PROPOSED | `POST` | `/v1/admin/merchants/{id}/activate` | `activateMerchant` | — |
| PROPOSED | `POST` | `/v1/admin/merchants/{id}/suspend` | `suspendMerchant` | — |
| PROPOSED | `GET` | `/v1/admin/overview` | `getAdminOverview` | — |
| PROPOSED | `GET` | `/v1/admin/permissions` | `getAdminPermissionCatalog` | — |
| PROPOSED | `GET` | `/v1/admin/provider-configs` | `listAdminProviderConfigs` | — |
| PROPOSED | `PATCH` | `/v1/admin/provider-configs/{id}` | `updateAdminProviderConfig` | — |
| PROPOSED | `GET` | `/v1/admin/roles` | `listAdminRoles` | — |
| PROPOSED | `PATCH` | `/v1/admin/roles/{id}` | `updateAdminRole` | — |
| PROPOSED | `GET` | `/v1/admin/security-events` | `listAdminSecurityEvents` | — |
| PROPOSED | `GET` | `/v1/admin/security-events/{id}` | `getSecurityEvent` | — |
| PROPOSED | `POST` | `/v1/admin/security-events/{id}/acknowledge` | `acknowledgeSecurityEvent` | — |
| PROPOSED | `GET` | `/v1/admin/settlements` | `listAdminSettlements` | — |
| PROPOSED | `GET` | `/v1/admin/settlements/{id}` | `getAdminSettlement` | — |
| PROPOSED | `POST` | `/v1/admin/settlements/{id}/reconcile` | `reconcileAdminSettlement` | — |
| PROPOSED | `POST` | `/v1/admin/settlements/{id}/resolve` | `resolveAdminSettlement` | — |
| PROPOSED | `GET` | `/v1/admin/system-logs` | `listAdminSystemLogs` | — |
| PROPOSED | `GET` | `/v1/admin/system-logs/{id}` | `getSystemLog` | — |
| PROPOSED | `GET` | `/v1/admin/transactions` | `listAdminTransactions` | — |
| PROPOSED | `GET` | `/v1/admin/transactions/{id}` | `getAdminTransaction` | — |
| PROPOSED | `GET` | `/v1/admin/users` | `listAdminUsers` | — |
| PROPOSED | `POST` | `/v1/admin/users` | `createAdminUser` | — |
| PROPOSED | `GET` | `/v1/admin/users/{id}` | `getAdminUser` | — |
| PROPOSED | `PATCH` | `/v1/admin/users/{id}` | `updateAdminUser` | — |
| PROPOSED | `GET` | `/v1/admin/withdrawals` | `listAdminWithdrawals` | — |
| PROPOSED | `GET` | `/v1/admin/withdrawals/{id}` | `getAdminWithdrawal` | — |
| PROPOSED | `POST` | `/v1/admin/withdrawals/{id}/approve` | `approveAdminWithdrawal` | — |
| PROPOSED | `POST` | `/v1/admin/withdrawals/{id}/reject` | `rejectAdminWithdrawal` | — |
| PROPOSED | `GET` | `/v1/auth/csrf` | `getCsrfToken` | — |
| PROPOSED | `POST` | `/v1/auth/login` | `loginDashboardUser` | — |
| PROPOSED | `POST` | `/v1/auth/logout` | `logoutDashboardUser` | — |
| PROPOSED | `POST` | `/v1/auth/register` | `registerDashboardUser` | — |
| PROPOSED | `GET` | `/v1/auth/session` | `getDashboardSession` | — |
| PROPOSED | `POST` | `/v1/contact` | `submitContactMessage` | — |
| PROPOSED | `GET` | `/v1/events/stream` | `streamDashboardEvents` | — |
| PROPOSED | `GET` | `/v1/merchant/accounts` | `listMerchantAccounts` | — |
| PROPOSED | `GET` | `/v1/merchant/accounts/{id}` | `getMerchantAccount` | — |
| PROPOSED | `GET` | `/v1/merchant/api-keys` | `listMerchantApiKeys` | — |
| PROPOSED | `POST` | `/v1/merchant/api-keys` | `createMerchantApiKey` | — |
| PROPOSED | `POST` | `/v1/merchant/api-keys/{id}/revoke` | `revokeMerchantApiKey` | — |
| PROPOSED | `POST` | `/v1/merchant/api-keys/{id}/rotate` | `rotateMerchantApiKey` | — |
| PROPOSED | `GET` | `/v1/merchant/ledger` | `listMerchantLedger` | — |
| PROPOSED | `GET` | `/v1/merchant/overview` | `getMerchantOverview` | — |
| PROPOSED | `GET` | `/v1/merchant/payment-methods` | `listMerchantPaymentMethods` | — |
| PROPOSED | `GET` | `/v1/merchant/payment-methods/{id}` | `getPaymentMethod` | — |
| PROPOSED | `GET` | `/v1/merchant/permissions` | `getMerchantPermissionCatalog` | — |
| PROPOSED | `GET` | `/v1/merchant/provider-configs` | `listMerchantProviderConfigs` | — |
| PROPOSED | `POST` | `/v1/merchant/provider-configs` | `createMerchantProviderConfig` | — |
| PROPOSED | `PATCH` | `/v1/merchant/provider-configs/{id}` | `updateMerchantProviderConfig` | — |
| PROPOSED | `GET` | `/v1/merchant/reports` | `listMerchantReports` | — |
| PROPOSED | `POST` | `/v1/merchant/reports` | `createMerchantReportExport` | — |
| PROPOSED | `GET` | `/v1/merchant/reports/{id}/download` | `downloadMerchantReport` | — |
| PROPOSED | `GET` | `/v1/merchant/settings` | `listMerchantSettings` | — |
| PROPOSED | `PUT` | `/v1/merchant/settings` | `updateMerchantSettings` | — |
| PROPOSED | `GET` | `/v1/merchant/settlements` | `listMerchantSettlements` | — |
| PROPOSED | `GET` | `/v1/merchant/settlements/{id}` | `getMerchantSettlement` | — |
| PROPOSED | `GET` | `/v1/merchant/team` | `listMerchantTeamMembers` | — |
| PROPOSED | `POST` | `/v1/merchant/team` | `inviteMerchantTeamMember` | — |
| PROPOSED | `DELETE` | `/v1/merchant/team/{id}` | `removeMerchantTeamMember` | — |
| PROPOSED | `PATCH` | `/v1/merchant/team/{id}` | `updateMerchantTeamMember` | — |
| PROPOSED | `PUT` | `/v1/merchant/webhook-config` | `updateMerchantWebhookConfig` | — |
| PROPOSED | `GET` | `/v1/merchant/webhook-events` | `listMerchantWebhookEvents` | — |
| PROPOSED | `GET` | `/v1/merchant/webhook-events/{id}` | `getWebhookEvent` | — |
| PROPOSED | `POST` | `/v1/merchant/webhook-events/{id}/retry` | `retryWebhookEvent` | — |
| PROPOSED | `GET` | `/v1/merchant/withdrawals` | `listMerchantWithdrawals` | — |
| PROPOSED | `POST` | `/v1/merchant/withdrawals` | `createMerchantWithdrawal` | — |
| PROPOSED | `GET` | `/v1/payment-links` | `listPaymentLinks` | — |
| PROPOSED | `POST` | `/v1/payment-links` | `createPaymentLink` | — |
| PROPOSED | `GET` | `/v1/payment-links/{id}` | `getPaymentLink` | — |
| PROPOSED | `POST` | `/v1/payment-links/{id}/cancel` | `cancelPaymentLink` | — |
| PROPOSED | `GET` | `/v1/payment-requests` | `listPaymentRequests` | — |
| PROPOSED | `POST` | `/v1/payment-requests` | `createPaymentRequest` | — |
| PROPOSED | `GET` | `/v1/payment-requests/{id}` | `getPaymentRequest` | — |
| PROPOSED | `POST` | `/v1/payment-requests/{id}/cancel` | `cancelPaymentRequest` | — |
| PROPOSED | `GET` | `/v1/profile` | `getProfile` | — |
| PROPOSED | `PATCH` | `/v1/profile` | `updateProfile` | — |
| PROPOSED | `GET` | `/v1/transactions` | `listMerchantTransactions` | — |
| PROPOSED | `GET` | `/v1/transactions/{id}` | `getMerchantTransaction` | — |

## Registry consistency

- `src/lib/api/endpoints.ts` now registers every OpenAPI method/path pair in `OPERATIONS`.
- Collection routes exposed through `MERCHANT_ENDPOINTS` and `ADMIN_ENDPOINTS` reference the canonical operation registry instead of maintaining separate path literals.
- Static comparison result: **89/89 operations matched**, with no registry-only operation and no OpenAPI operation missing from the registry.
- The APPROVED operation remains `POST /v1/payments`; its method, path, and OpenAPI file were not changed.


## Stage 7.4–7.8 preservation note

No HTTP operation was added by the provider callback verifier, webhook worker, reconciliation worker, or operational CLIs. The inventory and OpenAPI sources remain unchanged: 1 APPROVED operation, 88 PROPOSED operations, and 0 DEPRECATED operations.
