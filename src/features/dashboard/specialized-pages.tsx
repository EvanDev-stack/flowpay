import type { ComponentType } from "react";
import { ApiKeysPage } from "@/features/api-keys/api-keys-page";
import { MerchantProvidersPage, AdminProvidersPage } from "@/features/providers/providers-page";
import { ReportsPage } from "@/features/reports/reports-page";
import {
  AdminSettlementsPage,
  MerchantSettlementsPage,
} from "@/features/settlements/settlements-page";
import { AdminRolesPage } from "@/features/team/admin-roles-page";
import { TeamPage } from "@/features/team/team-page";
import { AdminWithdrawalsPage } from "@/features/withdrawals/admin-withdrawals-page";
import { TransactionsPage } from "@/features/workflows/transactions-page";
import { PaymentLinksPage } from "@/features/workflows/payment-links-page";
import { PaymentRequestsPage } from "@/features/workflows/payment-requests-page";
import { PaymentMethodsPage } from "@/features/workflows/payment-methods-page";
import { BalancePage } from "@/features/workflows/balance-page";
import { WebhooksPage } from "@/features/workflows/webhooks-page";
import { SettingsPage } from "@/features/workflows/settings-page";
import { MerchantWithdrawalsPage } from "@/features/workflows/merchant-withdrawals-page";
import { AdminMerchantsPage } from "@/features/workflows/admin-merchants-page";
import { AdminFeesPage } from "@/features/workflows/admin-fees-page";
import { AdminUsersPage } from "@/features/workflows/admin-users-page";
import { AdminConfigurationPage } from "@/features/workflows/admin-configuration-page";
import { AdminAuditLogsPage } from "@/features/workflows/admin-audit-logs-page";
import { AdminSecurityPage } from "@/features/workflows/admin-security-page";
import { AdminSystemLogsPage } from "@/features/workflows/admin-system-logs-page";

/** `${area}:${pageKey}` -> dedicated workflow page. Anything not listed uses the generic page. */
export const SPECIALIZED_PAGES: Record<string, ComponentType> = {
  // Existing specialized workflows (Stage 1)
  "merchant:api-keys": ApiKeysPage,
  "merchant:settlements": MerchantSettlementsPage,
  "merchant:providers": MerchantProvidersPage,
  "merchant:team": TeamPage,
  "merchant:reports": ReportsPage,
  "admin:withdrawals": AdminWithdrawalsPage,
  "admin:settlements": AdminSettlementsPage,
  "admin:providers": AdminProvidersPage,
  "admin:roles": AdminRolesPage,

  // Stage 2 merchant workflows
  "merchant:transactions": () => <TransactionsPage area="merchant" />,
  "merchant:payment-links": PaymentLinksPage,
  "merchant:payment-requests": PaymentRequestsPage,
  "merchant:payment-methods": PaymentMethodsPage,
  "merchant:balance": BalancePage,
  "merchant:webhooks": WebhooksPage,
  "merchant:settings": SettingsPage,
  "merchant:withdrawals": MerchantWithdrawalsPage,

  // Stage 2 admin workflows
  "admin:transactions": () => <TransactionsPage area="admin" />,
  "admin:merchants": AdminMerchantsPage,
  "admin:fees": AdminFeesPage,
  "admin:users": AdminUsersPage,
  "admin:configuration": AdminConfigurationPage,
  "admin:audit-logs": AdminAuditLogsPage,
  "admin:security": AdminSecurityPage,
  "admin:system-logs": AdminSystemLogsPage,
};
