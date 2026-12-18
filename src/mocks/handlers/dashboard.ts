import { http } from "msw";
import type { Row } from "@/mocks/fixtures";
import {
  applyFilters,
  guard,
  omitKeys,
  paginate,
  readJson,
  simulatedError,
  simulatedJson,
  type Guard,
} from "@/mocks/http";
import { getStore, nextId, type SimStore } from "@/mocks/state";
import type { SimAccount } from "@/mocks/fixtures";

type RowSource = (store: SimStore, account: SimAccount) => Row[];
type ListSpec = {
  path: string;
  guard: Guard;
  rows: RowSource;
  /** Keys removed from list rows (detail endpoints return the full record). */
  omit?: readonly string[];
};

const ownMerchant = (rows: Row[], account: SimAccount) =>
  rows.filter((row) => row["merchant_id"] === account.merchant_id);

const merchantGuard = (anyOf: readonly string[]): Guard => ({ area: "merchant", anyOf });
const adminGuard = (anyOf: readonly string[]): Guard => ({ area: "admin", anyOf });

/**
 * Every list endpoint the dashboard uses. Merchant lists are scoped to the signed-in merchant;
 * admin lists are cross-merchant. Permissions mirror what an independent backend would enforce.
 */
const LIST_SPECS: readonly ListSpec[] = [
  {
    path: "/v1/transactions",
    guard: merchantGuard(["merchant:transactions:read"]),
    rows: (store, account) => ownMerchant(store.transactions, account),
  },
  {
    path: "/v1/payment-links",
    guard: merchantGuard(["merchant:links:write"]),
    rows: (store, account) => ownMerchant(store.generic["paymentLinks"] ?? [], account),
  },
  {
    path: "/v1/payment-requests",
    guard: merchantGuard(["merchant:requests:write"]),
    rows: (store, account) => ownMerchant(store.generic["paymentRequests"] ?? [], account),
  },
  {
    path: "/v1/merchant/payment-methods",
    guard: merchantGuard(["merchant:transactions:read"]),
    rows: (store, account) => ownMerchant(store.generic["paymentMethods"] ?? [], account),
  },
  {
    path: "/v1/merchant/provider-configs",
    guard: merchantGuard(["merchant:providers:manage"]),
    rows: (store, account) => ownMerchant(store.providers, account),
  },
  {
    path: "/v1/merchant/api-keys",
    guard: merchantGuard(["merchant:keys:manage"]),
    rows: (store, account) => ownMerchant(store.apiKeys, account),
  },
  {
    path: "/v1/merchant/webhook-events",
    guard: merchantGuard(["merchant:webhooks:manage"]),
    rows: (store, account) => ownMerchant(store.generic["webhookEvents"] ?? [], account),
  },
  {
    path: "/v1/merchant/accounts",
    guard: merchantGuard(["merchant:balance:read"]),
    rows: (store, account) => ownMerchant(store.generic["accounts"] ?? [], account),
  },
  {
    path: "/v1/merchant/settlements",
    guard: merchantGuard(["merchant:settlements:read"]),
    rows: (store, account) => ownMerchant(store.settlements, account),
    omit: ["items", "reconciliation"],
  },
  {
    path: "/v1/merchant/withdrawals",
    guard: merchantGuard(["merchant:withdrawals:manage"]),
    rows: (store, account) => ownMerchant(store.withdrawals, account),
    omit: ["timeline", "risk_flags", "decided_by", "available_balance", "merchant_name"],
  },
  {
    path: "/v1/merchant/reports",
    guard: merchantGuard(["merchant:reports:read"]),
    rows: (store, account) => ownMerchant(store.reports, account),
  },
  {
    path: "/v1/merchant/team",
    guard: merchantGuard(["merchant:team:manage"]),
    rows: (store, account) => ownMerchant(store.team, account),
  },
  {
    path: "/v1/merchant/settings",
    guard: merchantGuard(["merchant:settings:manage"]),
    rows: (store, account) => ownMerchant(store.generic["merchantSettings"] ?? [], account),
  },
  {
    path: "/v1/admin/merchants",
    guard: adminGuard(["admin:merchants:manage"]),
    rows: (store) => store.generic["merchants"] ?? [],
  },
  {
    path: "/v1/admin/transactions",
    guard: adminGuard(["admin:transactions:read"]),
    rows: (store) => store.transactions,
  },
  {
    path: "/v1/admin/provider-configs",
    guard: adminGuard(["admin:providers:read", "admin:providers:manage"]),
    rows: (store) => store.providers,
  },
  {
    path: "/v1/admin/fees",
    guard: adminGuard(["admin:fees:manage"]),
    rows: (store) => store.generic["fees"] ?? [],
  },
  {
    path: "/v1/admin/settlements",
    guard: adminGuard(["admin:settlements:read", "admin:settlements:manage"]),
    rows: (store) => store.settlements,
    omit: ["items", "reconciliation"],
  },
  {
    path: "/v1/admin/withdrawals",
    guard: adminGuard(["admin:withdrawals:read", "admin:withdrawals:approve"]),
    rows: (store) => store.withdrawals,
    omit: ["timeline"],
  },
  {
    path: "/v1/admin/users",
    guard: adminGuard(["admin:users:manage"]),
    rows: (store) => store.generic["users"] ?? [],
  },
  {
    path: "/v1/admin/roles",
    guard: adminGuard(["admin:roles:read", "admin:roles:manage"]),
    rows: (store) => store.roles,
  },
  {
    path: "/v1/admin/system-logs",
    guard: adminGuard(["admin:logs:read"]),
    rows: (store) => store.generic["systemLogs"] ?? [],
  },
  {
    path: "/v1/admin/audit-logs",
    guard: adminGuard(["admin:audit:read"]),
    rows: (store) => store.generic["auditLogs"] ?? [],
  },
  {
    path: "/v1/admin/configuration",
    guard: adminGuard(["admin:configuration:manage"]),
    rows: (store) => store.generic["configuration"] ?? [],
  },
  {
    path: "/v1/admin/security-events",
    guard: adminGuard(["admin:security:read"]),
    rows: (store) => store.generic["securityEvents"] ?? [],
  },
];

const listHandlers = LIST_SPECS.map((spec) =>
  http.get(`*${spec.path}`, ({ request }) => {
    const checked = guard(request, spec.guard);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const url = new URL(request.url);
    const rows = spec
      .rows(getStore(), checked.account)
      .map((row) => (spec.omit ? omitKeys(row, spec.omit) : row));
    return simulatedJson({ ...paginate(applyFilters(rows, url), url) });
  }),
);

type CreateSpec = {
  path: string;
  guard: Guard;
  /** Builds the stored record. Returning a string rejects the payload with that message (422). */
  build: (payload: Record<string, unknown>, account: SimAccount) => Row | string;
  collection: (store: SimStore) => Row[];
};

const positiveNumber = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0;

const CREATE_SPECS: readonly CreateSpec[] = [
  {
    path: "/v1/payment-links",
    guard: merchantGuard(["merchant:links:write"]),
    collection: (store) => (store.generic["paymentLinks"] ??= []),
    build: (payload, account) =>
      typeof payload["name"] !== "string" || !positiveNumber(payload["amount"])
        ? "name dan amount (> 0) wajib diisi."
        : {
            id: nextId("link"),
            merchant_id: account.merchant_id,
            name: payload["name"],
            amount: Number(payload["amount"]),
            status: "ACTIVE",
            created_at: "2026-12-12T05:00:00Z",
          },
  },
  {
    path: "/v1/payment-requests",
    guard: merchantGuard(["merchant:requests:write"]),
    collection: (store) => (store.generic["paymentRequests"] ??= []),
    build: (payload, account) =>
      typeof payload["customer_email"] !== "string" || !positiveNumber(payload["amount"])
        ? "customer_email dan amount (> 0) wajib diisi."
        : {
            id: nextId("req"),
            merchant_id: account.merchant_id,
            customer_email: payload["customer_email"],
            amount: Number(payload["amount"]),
            status: "PENDING",
            created_at: "2026-12-12T05:00:00Z",
          },
  },
  {
    path: "/v1/admin/merchants",
    guard: adminGuard(["admin:merchants:manage"]),
    collection: (store) => (store.generic["merchants"] ??= []),
    build: (payload) =>
      typeof payload["name"] !== "string" || typeof payload["email"] !== "string"
        ? "name dan email wajib diisi."
        : {
            id: nextId("merchant"),
            name: payload["name"],
            email: payload["email"],
            status: "PENDING",
            created_at: "2026-12-12T05:00:00Z",
          },
  },
  {
    path: "/v1/admin/fees",
    guard: adminGuard(["admin:fees:manage"]),
    collection: (store) => (store.generic["fees"] ??= []),
    build: (payload) =>
      typeof payload["merchant_id"] !== "string" || !positiveNumber(payload["rate"])
        ? "merchant_id dan rate (> 0) wajib diisi."
        : {
            id: nextId("fee"),
            merchant_id: payload["merchant_id"],
            rate: Number(payload["rate"]),
            status: "ACTIVE",
            created_at: "2026-12-12T05:00:00Z",
          },
  },
  {
    path: "/v1/admin/users",
    guard: adminGuard(["admin:users:manage"]),
    collection: (store) => (store.generic["users"] ??= []),
    build: (payload) =>
      typeof payload["email"] !== "string" || typeof payload["role"] !== "string"
        ? "email dan role wajib diisi."
        : {
            id: nextId("user"),
            email: payload["email"],
            role: payload["role"],
            status: "INVITED",
            created_at: "2026-12-12T05:00:00Z",
          },
  },
  {
    path: "/v1/merchant/provider-configs",
    guard: merchantGuard(["merchant:providers:manage"]),
    collection: (store) => store.providers,
    build: (payload, account) =>
      typeof payload["provider_code"] !== "string" || !positiveNumber(payload["routing_weight"])
        ? "provider_code dan routing_weight (> 0) wajib diisi."
        : {
            id: nextId("prov"),
            merchant_id: account.merchant_id,
            provider_code: payload["provider_code"],
            display_name: `SIMULATED ${payload["provider_code"]}`,
            status: "INACTIVE",
            routing_weight: Number(payload["routing_weight"]),
            payment_methods: [],
            health_status: "HEALTHY",
            health_checked_at: "2026-12-12T05:00:00Z",
            updated_at: "2026-12-12T05:00:00Z",
          },
  },
];

const createHandlers = CREATE_SPECS.map((spec) =>
  http.post(`*${spec.path}`, async ({ request }) => {
    const checked = guard(request, spec.guard);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const payload = await readJson(request);
    if (!payload)
      return simulatedError(400, "MALFORMED_JSON", "SIMULATED body must be a JSON object.");
    const built = spec.build(payload, checked.account);
    if (typeof built === "string") return simulatedError(422, "VALIDATION_ERROR", built);
    const record = { ...built, simulation_label: "SIMULATED" };
    spec.collection(getStore()).unshift(record);
    return simulatedJson({ data: record, message: "SIMULATED request accepted" }, 201);
  }),
);

export const dashboardHandlers = [
  http.get("*/v1/merchant/overview", ({ request }) => {
    const checked = guard(request, merchantGuard(["merchant:dashboard:read"]));
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const store = getStore();
    return simulatedJson({
      ...store.overview.merchant,
      recent_transactions: ownMerchant(store.transactions, checked.account).slice(0, 5),
    });
  }),
  http.get("*/v1/admin/overview", ({ request }) => {
    const checked = guard(request, adminGuard(["admin:system:read"]));
    if (!checked.ok) return checked.response;
    const store = getStore();
    return simulatedJson({
      ...store.overview.admin,
      recent_transactions: store.transactions.slice(0, 5),
    });
  }),
  http.put("*/v1/merchant/webhook-config", async ({ request }) => {
    const checked = guard(request, merchantGuard(["merchant:webhooks:manage"]));
    if (!checked.ok) return checked.response;
    const payload = await readJson(request);
    const url = typeof payload?.["webhook_url"] === "string" ? payload["webhook_url"] : "";
    if (!/^https:\/\//.test(url) && !/^http:\/\/localhost(?::\d+)?\//.test(url)) {
      return simulatedError(422, "VALIDATION_ERROR", "SIMULATED webhook_url must use https.");
    }
    return simulatedJson({
      data: { webhook_url: url },
      message: "SIMULATED webhook configuration accepted",
    });
  }),
  ...createHandlers,
  ...listHandlers,
];
