import { http } from "msw";
import { createReportInputSchema, resolveSettlementInputSchema } from "@/schemas/workflows";
import type { Row } from "@/mocks/fixtures";
import {
  SIM_NOW,
  SIMULATED_HEADERS,
  applyFilters,
  failure,
  guard,
  omitKeys,
  paginate,
  readJson,
  runIdempotent,
  simulatedError,
  simulatedJson,
  type SimResult,
} from "@/mocks/http";
import { getStore, nextId } from "@/mocks/state";
import { HttpResponse } from "msw";

const unauthenticated = () => simulatedError(401, "UNAUTHENTICATED", "Sign in required.");

// ---- Settlements ----------------------------------------------------------------------------
const MERCHANT_STL = { area: "merchant", anyOf: ["merchant:settlements:read"] } as const;
const ADMIN_STL_READ = {
  area: "admin",
  anyOf: ["admin:settlements:read", "admin:settlements:manage"],
} as const;
const ADMIN_STL_MANAGE = { area: "admin", anyOf: ["admin:settlements:manage"] } as const;

function findSettlement(id: unknown, merchantId?: string) {
  return getStore().settlements.find(
    (row) => row["id"] === id && (merchantId === undefined || row["merchant_id"] === merchantId),
  );
}

function reconcile(row: Row): SimResult {
  const recon = row["reconciliation"] as Row;
  const status = row["reconciliation_status"];
  if (status === "MATCHED") return failure(409, "ALREADY_MATCHED", "Settlement sudah cocok.");
  if (status === "RESOLVED") return failure(409, "ALREADY_RESOLVED", "Selisih sudah diselesaikan.");
  recon["last_checked_at"] = SIM_NOW;
  if (status === "PENDING") {
    recon["provider_reported_amount"] = recon["expected_amount"];
    recon["difference"] = 0;
    row["reconciliation_status"] = "MATCHED";
    row["status"] = "SETTLED";
    row["settled_at"] = SIM_NOW;
    for (const item of row["items"] as Row[]) item["reconciliation_status"] = "MATCHED";
  }
  // A DISCREPANCY stays one: the (simulated) provider still reports the same amount.
  return { status: 200, body: { data: row, message: "SIMULATED reconciliation executed" } };
}

export const settlementHandlers = [
  http.get("*/v1/merchant/settlements/:id", ({ request, params }) => {
    const checked = guard(request, MERCHANT_STL);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const row = findSettlement(params["id"], checked.account.merchant_id);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Settlement tidak ditemukan.");
  }),
  http.get("*/v1/admin/settlements/:id", ({ request, params }) => {
    const checked = guard(request, ADMIN_STL_READ);
    if (!checked.ok) return checked.response;
    const row = findSettlement(params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Settlement tidak ditemukan.");
  }),
  http.post("*/v1/admin/settlements/:id/reconcile", ({ request, params }) => {
    const checked = guard(request, ADMIN_STL_MANAGE);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    return runIdempotent(request, checked.account.user_id, () => {
      const row = findSettlement(params["id"]);
      return row ? reconcile(row) : failure(404, "NOT_FOUND", "Settlement tidak ditemukan.");
    });
  }),
  http.post("*/v1/admin/settlements/:id/resolve", async ({ request, params }) => {
    const checked = guard(request, ADMIN_STL_MANAGE);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const account = checked.account;
    const parsed = resolveSettlementInputSchema.safeParse(await readJson(request));
    return runIdempotent(request, account.user_id, () => {
      const row = findSettlement(params["id"]);
      if (!row) return failure(404, "NOT_FOUND", "Settlement tidak ditemukan.");
      if (row["reconciliation_status"] !== "DISCREPANCY") {
        return failure(
          409,
          "NOT_IN_DISCREPANCY",
          "Hanya settlement berselisih yang dapat diselesaikan.",
        );
      }
      if (!parsed.success)
        return failure(422, "VALIDATION_ERROR", "note wajib diisi (10-1000 karakter).");
      row["reconciliation_status"] = "RESOLVED";
      row["resolution"] = {
        note: parsed.data.note,
        resolved_by: account.user_id,
        resolved_at: SIM_NOW,
      };
      for (const item of row["items"] as Row[]) {
        if (item["reconciliation_status"] === "DISCREPANCY")
          item["reconciliation_status"] = "RESOLVED";
      }
      return { status: 200, body: { data: row, message: "SIMULATED discrepancy resolved" } };
    });
  }),
];

// ---- Report exports -------------------------------------------------------------------------
const REPORT_READ = {
  area: "merchant",
  anyOf: ["merchant:reports:read", "merchant:reports:export"],
} as const;
const REPORT_EXPORT = { area: "merchant", anyOf: ["merchant:reports:export"] } as const;

/** Jobs created through the API advance QUEUED -> PROCESSING -> READY on successive list reads. */
function advanceJobs() {
  for (const job of getStore().reports) {
    const ticks = job["_ticks"];
    if (typeof ticks !== "number" || job["status"] === "READY") continue;
    job["_ticks"] = ticks + 1;
    if (ticks + 1 === 1) job["status"] = "PROCESSING";
    if (ticks + 1 >= 2) {
      job["status"] = "READY";
      job["completed_at"] = SIM_NOW;
      job["expires_at"] = "2026-12-19T05:00:00.000Z";
      job["row_count"] = 3;
    }
  }
}

export const reportHandlers = [
  http.get("*/v1/merchant/reports", ({ request }) => {
    const checked = guard(request, REPORT_READ);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    advanceJobs();
    const url = new URL(request.url);
    const own = getStore().reports.filter(
      (row) => row["merchant_id"] === checked.account?.merchant_id,
    );
    return simulatedJson({
      ...paginate(
        applyFilters(
          own.map((row) => omitKeys(row, ["_ticks"])),
          url,
        ),
        url,
      ),
    });
  }),

  http.post("*/v1/merchant/reports", async ({ request }) => {
    const checked = guard(request, REPORT_EXPORT);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const account = checked.account;
    const parsed = createReportInputSchema().safeParse(await readJson(request));
    return runIdempotent(request, account.user_id, () => {
      if (!parsed.success) {
        return failure(
          422,
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Permintaan tidak valid.",
        );
      }
      const row: Row = {
        id: nextId("rpt"),
        merchant_id: account.merchant_id,
        ...parsed.data,
        status: "QUEUED",
        requested_at: SIM_NOW,
        requested_by: account.user_id,
        _ticks: 0,
        simulation_label: "SIMULATED",
      };
      getStore().reports.unshift(row);
      return {
        status: 202,
        body: { data: omitKeys(row, ["_ticks"]), message: "SIMULATED export queued" },
      };
    });
  }),

  http.get("*/v1/merchant/reports/:id/download", ({ request, params }) => {
    const checked = guard(request, REPORT_EXPORT);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const row = getStore().reports.find(
      (item) => item["id"] === params["id"] && item["merchant_id"] === checked.account?.merchant_id,
    );
    if (!row) return simulatedError(404, "NOT_FOUND", "Laporan tidak ditemukan.");
    if (row["status"] !== "READY") {
      return simulatedError(409, "REPORT_NOT_READY", "Laporan belum siap diunduh.");
    }
    const lines = [
      "id,amount,status,created_at,data_mode",
      ...getStore()
        .transactions.filter((txn) => txn["merchant_id"] === checked.account?.merchant_id)
        .map((txn) =>
          [txn["id"], txn["amount"], txn["status"], txn["created_at"], "SIMULATED"].join(","),
        ),
    ];
    return new HttpResponse(lines.join("\n"), {
      status: 200,
      headers: {
        ...SIMULATED_HEADERS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="simulated-report-${String(row["id"])}.csv"`,
      },
    });
  }),
];
