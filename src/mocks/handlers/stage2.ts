import { http } from "msw";
import type { Row } from "@/mocks/fixtures";
import {
  SIM_NOW,
  failure,
  guard,
  paginate,
  readJson,
  runIdempotent,
  simulatedError,
  simulatedJson,
  type Guard,
  type SimResult,
} from "@/mocks/http";
import { getStore, nextId } from "@/mocks/state";

/**
 * SIMULATED handlers for the Stage 2 specialized workflows. All effects are in-memory fixtures;
 * nothing here moves money, cancels a real payment, or dispatches a real webhook. Unsafe mutations
 * that change business state use `runIdempotent`; the Idempotency-Key comes from the page intent.
 */

const merchantGuard = (anyOf: readonly string[]): Guard => ({ area: "merchant", anyOf });
const adminGuard = (anyOf: readonly string[]): Guard => ({ area: "admin", anyOf });

const MERCHANT = merchantGuard(["merchant:transactions:read"]);
const LINKS = merchantGuard(["merchant:links:write"]);
const REQUESTS = merchantGuard(["merchant:requests:write"]);
const BALANCE = merchantGuard(["merchant:balance:read"]);
const WEBHOOKS = merchantGuard(["merchant:webhooks:manage"]);
const SETTINGS = merchantGuard(["merchant:settings:manage"]);

const ADMIN_TX = adminGuard(["admin:transactions:read"]);
const ADMIN_MERCHANTS = adminGuard(["admin:merchants:manage"]);
const ADMIN_FEES = adminGuard(["admin:fees:manage"]);
const ADMIN_USERS = adminGuard(["admin:users:manage"]);
const ADMIN_CONFIG = adminGuard(["admin:configuration:manage"]);
const ADMIN_AUDIT = adminGuard(["admin:audit:read"]);
const ADMIN_SECURITY_READ = adminGuard(["admin:security:read"]);
const ADMIN_SECURITY_MANAGE = adminGuard(["admin:security:manage"]);
const ADMIN_LOGS = adminGuard(["admin:logs:read"]);

function rows(collection: string): Row[] {
  return getStore().generic[collection] ?? [];
}

function sendList(rows: Row[], url: URL) {
  return simulatedJson({ ...paginate(rows, url) });
}

function matchesSearch(row: Row, search: string) {
  if (!search) return true;
  return Object.values(row)
    .filter((value) => typeof value === "string" || typeof value === "number")
    .join(" ")
    .toLowerCase()
    .includes(search);
}

function filterRows(rows: Row[], url: URL, extraMatch?: (row: Row, url: URL) => boolean) {
  const status = url.searchParams.get("status") ?? "";
  const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();
  return rows.filter((row) => {
    const statusOk =
      !status ||
      row["status"] === status ||
      row["delivery_status"] === status ||
      row["severity"] === status;
    return statusOk && matchesSearch(row, search) && (extraMatch ? extraMatch(row, url) : true);
  });
}

function ownRows(rows: Row[], merchantId: string | undefined) {
  return rows.filter((row) => !row["merchant_id"] || row["merchant_id"] === merchantId);
}

// ---- Transactions -----------------------------------------------------------------------------
export const transactionHandlers = [
  http.get("*/v1/transactions", ({ request }) => {
    const checked = guard(request, MERCHANT);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const account = checked.account;
    const url = new URL(request.url);
    const rows = filterRows(
      ownRows(getStore().transactions, account.merchant_id),
      url,
      (row, u) => {
        const method = u.searchParams.get("method");
        return !method || row["payment_method"] === method;
      },
    );
    return sendList(rows, url);
  }),
  http.get("*/v1/admin/transactions", ({ request }) => {
    const checked = guard(request, ADMIN_TX);
    if (!checked.ok) return checked.response;
    const url = new URL(request.url);
    const rows = filterRows(getStore().transactions, url, (row, u) => {
      const method = u.searchParams.get("method");
      return !method || row["payment_method"] === method;
    });
    return sendList(rows, url);
  }),
  http.get("*/v1/transactions/:id", ({ request, params }) => {
    const checked = guard(request, MERCHANT);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const account = checked.account;
    const row = ownRows(getStore().transactions, account.merchant_id).find(
      (item) => item["id"] === params["id"],
    );
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  }),
  http.get("*/v1/admin/transactions/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_TX);
    if (!checked.ok) return checked.response;
    const row = getStore().transactions.find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  }),
];

// ---- Payment links -----------------------------------------------------------------------------
export const paymentLinkHandlers = [
  http.get("*/v1/payment-links", ({ request }) => {
    const checked = guard(request, LINKS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const url = new URL(request.url);
    return sendList(
      filterRows(ownRows(rows("paymentLinks"), checked.account.merchant_id), url),
      url,
    );
  }),
  http.get("*/v1/payment-links/:id", ({ request, params }) => {
    const checked = guard(request, LINKS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const row = ownRows(rows("paymentLinks"), checked.account.merchant_id).find(
      (item) => item["id"] === params["id"],
    );
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Tautan pembayaran tidak ditemukan.");
  }),
  http.post("*/v1/payment-links/:id/cancel", async ({ request, params }) => {
    const checked = guard(request, LINKS);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, () => {
      const row = ownRows(rows("paymentLinks"), account.merchant_id).find(
        (item) => item["id"] === params["id"],
      );
      if (!row) return failure(404, "NOT_FOUND", "Tautan pembayaran tidak ditemukan.");
      if (row["status"] !== "ACTIVE" && row["status"] !== "PENDING") {
        return failure(
          409,
          "INVALID_STATE",
          `Tautan berstatus ${String(row["status"])} dan tidak dapat dibatalkan.`,
        );
      }
      row["status"] = "CANCELLED";
      row["cancelled_at"] = SIM_NOW;
      return { status: 200, body: { data: row, message: "SIMULATED payment link cancelled" } };
    });
  }),
];

// ---- Payment requests ---------------------------------------------------------------------------
export const paymentRequestHandlers = [
  http.get("*/v1/payment-requests", ({ request }) => {
    const checked = guard(request, REQUESTS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const url = new URL(request.url);
    return sendList(
      filterRows(ownRows(rows("paymentRequests"), checked.account.merchant_id), url),
      url,
    );
  }),
  http.get("*/v1/payment-requests/:id", ({ request, params }) => {
    const checked = guard(request, REQUESTS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const row = ownRows(rows("paymentRequests"), checked.account.merchant_id).find(
      (item) => item["id"] === params["id"],
    );
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Permintaan pembayaran tidak ditemukan.");
  }),
  http.post("*/v1/payment-requests/:id/cancel", async ({ request, params }) => {
    const checked = guard(request, REQUESTS);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, () => {
      const row = ownRows(rows("paymentRequests"), account.merchant_id).find(
        (item) => item["id"] === params["id"],
      );
      if (!row) return failure(404, "NOT_FOUND", "Permintaan pembayaran tidak ditemukan.");
      if (row["status"] !== "PENDING" && row["status"] !== "OVERDUE") {
        return failure(
          409,
          "INVALID_STATE",
          `Permintaan berstatus ${String(row["status"])} dan tidak dapat dibatalkan.`,
        );
      }
      row["status"] = "CANCELLED";
      row["cancelled_at"] = SIM_NOW;
      return { status: 200, body: { data: row, message: "SIMULATED payment request cancelled" } };
    });
  }),
];

// ---- Payment methods (read-only catalog) ---------------------------------------------------------
export const paymentMethodHandlers = [
  http.get("*/v1/merchant/payment-methods", ({ request }) => {
    const checked = guard(request, MERCHANT);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const url = new URL(request.url);
    return sendList(
      filterRows(ownRows(rows("paymentMethods"), checked.account.merchant_id), url),
      url,
    );
  }),
  http.get("*/v1/merchant/payment-methods/:id", ({ request, params }) => {
    const checked = guard(request, MERCHANT);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const row = ownRows(rows("paymentMethods"), checked.account.merchant_id).find(
      (item) => item["id"] === params["id"],
    );
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Metode pembayaran tidak ditemukan.");
  }),
];

// ---- Balance: accounts and ledger -------------------------------------------------------------------
export const balanceHandlers = [
  http.get("*/v1/merchant/accounts/:id", ({ request, params }) => {
    const checked = guard(request, BALANCE);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const row = ownRows(rows("accounts"), checked.account.merchant_id).find(
      (item) => item["id"] === params["id"],
    );
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Akun saldo tidak ditemukan.");
  }),
  http.get("*/v1/merchant/ledger", ({ request }) => {
    const checked = guard(request, BALANCE);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const url = new URL(request.url);
    const ledger = rows("ledger").map((entry) => ({
      ...entry,
      merchant_id: checked.account!.merchant_id,
    }));
    const filtered = filterRows(ledger, url, (row, u) => {
      const type = u.searchParams.get("entry_type");
      return !type || row["entry_type"] === type;
    });
    return sendList(filtered, url);
  }),
];

// ---- Webhooks ----------------------------------------------------------------------------------------
export const webhookHandlers = [
  http.get("*/v1/merchant/webhook-events", ({ request }) => {
    const checked = guard(request, WEBHOOKS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const url = new URL(request.url);
    return sendList(
      filterRows(ownRows(rows("webhookEvents"), checked.account.merchant_id), url),
      url,
    );
  }),
  http.get("*/v1/merchant/webhook-events/:id", ({ request, params }) => {
    const checked = guard(request, WEBHOOKS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const row = ownRows(rows("webhookEvents"), checked.account.merchant_id).find(
      (item) => item["id"] === params["id"],
    );
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Event webhook tidak ditemukan.");
  }),
  http.post("*/v1/merchant/webhook-events/:id/retry", async ({ request, params }) => {
    const checked = guard(request, WEBHOOKS);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, () => {
      const row = ownRows(rows("webhookEvents"), account.merchant_id).find(
        (item) => item["id"] === params["id"],
      );
      if (!row) return failure(404, "NOT_FOUND", "Event webhook tidak ditemukan.");
      if (row["delivery_status"] !== "FAILED") {
        return failure(
          409,
          "INVALID_STATE",
          "Hanya pengiriman yang gagal yang dapat dicoba ulang.",
        );
      }
      row["attempts"] = Number(row["attempts"] ?? 0) + 1;
      row["delivery_status"] = "SUCCESS";
      row["last_status_code"] = 200;
      row["last_attempt_at"] = SIM_NOW;
      row["error_message"] = null;
      return { status: 200, body: { data: row, message: "SIMULATED webhook redelivered" } };
    });
  }),
  http.put("*/v1/merchant/settings", async ({ request }) => {
    const checked = guard(request, SETTINGS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const payload = await readJson(request);
    const businessName =
      typeof payload?.["business_name"] === "string" ? payload["business_name"].trim() : "";
    if (businessName.length < 2) {
      return simulatedError(422, "VALIDATION_ERROR", "Nama bisnis minimal 2 karakter.");
    }
    const store = getStore();
    const settingRows =
      store.generic["merchantSettings"] ?? (store.generic["merchantSettings"] = []);
    const upsert = (key: string, value: string) => {
      const existing = settingRows.find((item) => item["key"] === key);
      if (existing) existing["value"] = value;
      else
        settingRows.push({
          id: nextId("setting"),
          merchant_id: checked.account!.merchant_id,
          key,
          value,
          updated_at: SIM_NOW,
        });
    };
    upsert("business_name", businessName);
    if (typeof payload?.["support_email"] === "string" && payload["support_email"].trim()) {
      upsert("support_email", payload["support_email"].trim());
    }
    if (typeof payload?.["settlement_cutoff"] === "string" && payload["settlement_cutoff"].trim()) {
      upsert("settlement_cutoff", payload["settlement_cutoff"].trim());
    }
    return simulatedJson({
      data: Object.fromEntries(settingRows.map((row) => [row["key"], row["value"]])),
      message: "SIMULATED merchant settings saved",
    });
  }),
];

// ---- Admin: merchants -----------------------------------------------------------------------------------
export const adminMerchantHandlers = [
  http.get("*/v1/admin/merchants/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_MERCHANTS);
    if (!checked.ok) return checked.response;
    const row = rows("merchants").find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Merchant tidak ditemukan.");
  }),
  http.post("*/v1/admin/merchants/:id/suspend", async ({ request, params }) => {
    const checked = guard(request, ADMIN_MERCHANTS);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, () => {
      const row = rows("merchants").find((item) => item["id"] === params["id"]);
      if (!row) return failure(404, "NOT_FOUND", "Merchant tidak ditemukan.");
      if (row["status"] !== "ACTIVE") {
        return failure(409, "INVALID_STATE", "Hanya merchant aktif yang dapat ditangguhkan.");
      }
      row["status"] = "SUSPENDED";
      row["suspended_at"] = SIM_NOW;
      row["suspended_by"] = account.email;
      return { status: 200, body: { data: row, message: "SIMULATED merchant suspended" } };
    });
  }),
  http.post("*/v1/admin/merchants/:id/activate", async ({ request, params }) => {
    const checked = guard(request, ADMIN_MERCHANTS);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, () => {
      const row = rows("merchants").find((item) => item["id"] === params["id"]);
      if (!row) return failure(404, "NOT_FOUND", "Merchant tidak ditemukan.");
      if (row["status"] !== "SUSPENDED" && row["status"] !== "PENDING") {
        return failure(409, "INVALID_STATE", "Merchant sudah berstatus aktif.");
      }
      row["status"] = "ACTIVE";
      row["activated_at"] = SIM_NOW;
      row["activated_by"] = account.email;
      delete row["suspended_at"];
      return { status: 200, body: { data: row, message: "SIMULATED merchant activated" } };
    });
  }),
];

// ---- Admin: fees ------------------------------------------------------------------------------------------
export const adminFeeHandlers = [
  http.get("*/v1/admin/fees/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_FEES);
    if (!checked.ok) return checked.response;
    const row = rows("fees").find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Aturan biaya tidak ditemukan.");
  }),
  http.patch("*/v1/admin/fees/:id", async ({ request, params }) => {
    const checked = guard(request, ADMIN_FEES);
    if (!checked.ok) return checked.response;
    const row = rows("fees").find((item) => item["id"] === params["id"]);
    if (!row) return simulatedError(404, "NOT_FOUND", "Aturan biaya tidak ditemukan.");
    const payload = await readJson(request);
    const errors: Record<string, string> = {};
    if (payload && payload["rate"] !== undefined) {
      const rate = Number(payload["rate"]);
      if (!Number.isFinite(rate) || rate <= 0 || rate > 100)
        errors["rate"] = "Tarif harus antara 0 dan 100.";
      else row["rate"] = rate;
    }
    if (payload && payload["status"] !== undefined) {
      if (payload["status"] !== "ACTIVE" && payload["status"] !== "INACTIVE")
        errors["status"] = "Status harus ACTIVE atau INACTIVE.";
      else row["status"] = payload["status"];
    }
    if (Object.keys(errors).length) {
      return simulatedError(422, "VALIDATION_ERROR", "Validasi aturan biaya gagal.", { errors });
    }
    row["updated_at"] = SIM_NOW;
    return simulatedJson({ data: row, message: "SIMULATED fee rule updated" });
  }),
];

// ---- Admin: users -----------------------------------------------------------------------------------------
export const adminUserHandlers = [
  http.get("*/v1/admin/users/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_USERS);
    if (!checked.ok) return checked.response;
    const row = rows("users").find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Pengguna tidak ditemukan.");
  }),
  http.patch("*/v1/admin/users/:id", async ({ request, params }) => {
    const checked = guard(request, ADMIN_USERS);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const row = rows("users").find((item) => item["id"] === params["id"]);
    if (!row) return simulatedError(404, "NOT_FOUND", "Pengguna tidak ditemukan.");
    if (row["email"] === checked.account.email) {
      return simulatedError(
        403,
        "SELF_FORBIDDEN",
        "Anda tidak dapat mengubah akun sendiri melalui halaman ini.",
      );
    }
    const payload = await readJson(request);
    if (payload && payload["status"] !== undefined) {
      if (payload["status"] !== "ACTIVE" && payload["status"] !== "SUSPENDED") {
        return simulatedError(422, "VALIDATION_ERROR", "Status harus ACTIVE atau SUSPENDED.");
      }
      row["status"] = payload["status"];
      row["status_changed_at"] = SIM_NOW;
    }
    if (payload && typeof payload["role"] === "string" && payload["role"].trim()) {
      row["role"] = payload["role"].trim();
    }
    return simulatedJson({ data: row, message: "SIMULATED user updated" });
  }),
];

// ---- Admin: configuration -----------------------------------------------------------------------------------
const KNOWN_CONFIG_KEYS = new Set([
  "general.maintenance_mode",
  "general.support_email",
  "payout.min_withdrawal_idr",
  "payout.settlement_cutoff",
  "security.session_timeout_minutes",
  "audit.retention_days",
]);

export const adminConfigHandlers = [
  http.put("*/v1/admin/configuration", async ({ request }) => {
    const checked = guard(request, ADMIN_CONFIG);
    if (!checked.ok) return checked.response;
    if (!checked.account)
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    const payload = await readJson(request);
    if (!payload || Object.keys(payload).length === 0) {
      return simulatedError(422, "VALIDATION_ERROR", "Tidak ada nilai konfigurasi yang dikirim.");
    }
    const unknown = Object.keys(payload).filter((key) => !KNOWN_CONFIG_KEYS.has(key));
    if (unknown.length) {
      return simulatedError(
        422,
        "UNKNOWN_KEY",
        `Kunci konfigurasi tidak dikenal: ${unknown.join(", ")}`,
      );
    }
    const store = getStore();
    const entries = store.generic["configuration"] ?? (store.generic["configuration"] = []);
    for (const [key, rawValue] of Object.entries(payload)) {
      const value = String(rawValue);
      const entry = entries.find((item) => item["key"] === key);
      if (entry) {
        entry["value"] = value;
        entry["updated_at"] = SIM_NOW;
        entry["updated_by"] = checked.account!.email;
      }
    }
    return simulatedJson({
      data: entries.map((entry) => ({ key: entry["key"], value: entry["value"] })),
      message: "SIMULATED configuration saved",
    });
  }),
];

// ---- Admin: audit logs, security events, system logs ---------------------------------------------------------
export const observabilityHandlers = [
  http.get("*/v1/admin/audit-logs/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_AUDIT);
    if (!checked.ok) return checked.response;
    const row = rows("auditLogs").find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Log audit tidak ditemukan.");
  }),
  http.get("*/v1/admin/security-events", ({ request }) => {
    const checked = guard(request, ADMIN_SECURITY_READ);
    if (!checked.ok) return checked.response;
    const url = new URL(request.url);
    return sendList(filterRows(rows("securityEvents"), url), url);
  }),
  http.get("*/v1/admin/security-events/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_SECURITY_READ);
    if (!checked.ok) return checked.response;
    const row = rows("securityEvents").find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Peristiwa keamanan tidak ditemukan.");
  }),
  http.post("*/v1/admin/security-events/:id/acknowledge", async ({ request, params }) => {
    const checked = guard(request, ADMIN_SECURITY_MANAGE);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, (): SimResult => {
      const row = rows("securityEvents").find((item) => item["id"] === params["id"]);
      if (!row) return failure(404, "NOT_FOUND", "Peristiwa keamanan tidak ditemukan.");
      if (row["status"] !== "OPEN") {
        return failure(
          409,
          "INVALID_STATE",
          "Peristiwa yang sudah ditangani tidak perlu dikonfirmasi ulang.",
        );
      }
      row["status"] = "ACKNOWLEDGED";
      row["acknowledged_at"] = SIM_NOW;
      row["acknowledged_by"] = account.email;
      return { status: 200, body: { data: row, message: "SIMULATED security event acknowledged" } };
    });
  }),
  http.get("*/v1/admin/system-logs", ({ request }) => {
    const checked = guard(request, ADMIN_LOGS);
    if (!checked.ok) return checked.response;
    const url = new URL(request.url);
    const filtered = filterRows(rows("systemLogs"), url, (row, u) => {
      const level = u.searchParams.get("level");
      const service = u.searchParams.get("service");
      return (!level || row["level"] === level) && (!service || row["service"] === service);
    });
    return sendList(filtered, url);
  }),
  http.get("*/v1/admin/system-logs/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_LOGS);
    if (!checked.ok) return checked.response;
    const row = rows("systemLogs").find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Log sistem tidak ditemukan.");
  }),
];

export const stage2Handlers = [
  ...transactionHandlers,
  ...paymentLinkHandlers,
  ...paymentRequestHandlers,
  ...paymentMethodHandlers,
  ...balanceHandlers,
  ...webhookHandlers,
  ...adminMerchantHandlers,
  ...adminFeeHandlers,
  ...adminUserHandlers,
  ...adminConfigHandlers,
  ...observabilityHandlers,
];
