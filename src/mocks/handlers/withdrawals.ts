import { http } from "msw";
import { approveWithdrawalInputSchema, rejectWithdrawalInputSchema } from "@/schemas/workflows";
import type { Row } from "@/mocks/fixtures";
import {
  SIM_NOW,
  failure,
  guard,
  omitKeys,
  readJson,
  runIdempotent,
  simulatedError,
  simulatedJson,
  type SimResult,
} from "@/mocks/http";
import { getStore, nextId } from "@/mocks/state";

const READ = {
  area: "admin",
  anyOf: ["admin:withdrawals:read", "admin:withdrawals:approve"],
} as const;
const DECIDE = { area: "admin", anyOf: ["admin:withdrawals:approve"] } as const;

function decide(
  id: string | readonly string[] | undefined,
  actor: string,
  status: "APPROVED" | "REJECTED",
  note: string | undefined,
): SimResult {
  const row = getStore().withdrawals.find((item) => item["id"] === id);
  if (!row) return failure(404, "NOT_FOUND", "Penarikan tidak ditemukan.");
  if (row["status"] !== "PENDING_APPROVAL") {
    return failure(409, "INVALID_STATE", `Penarikan sudah berstatus ${String(row["status"])}.`);
  }
  row["status"] = status;
  row["decided_by"] = actor;
  row["decided_at"] = SIM_NOW;
  if (note) row["decision_note"] = note;
  (row["timeline"] as Row[]).push({
    status,
    at: SIM_NOW,
    actor,
    ...(note ? { note } : {}),
  });
  return { status: 200, body: { data: row, message: `SIMULATED withdrawal ${status}` } };
}

export const withdrawalHandlers = [
  http.get("*/v1/admin/withdrawals/:id", ({ request, params }) => {
    const checked = guard(request, READ);
    if (!checked.ok) return checked.response;
    const row = getStore().withdrawals.find((item) => item["id"] === params["id"]);
    return row
      ? simulatedJson({ data: row })
      : simulatedError(404, "NOT_FOUND", "Penarikan tidak ditemukan.");
  }),

  http.post("*/v1/admin/withdrawals/:id/approve", async ({ request, params }) => {
    const checked = guard(request, DECIDE);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "Sign in required.")
        : checked.response;
    }
    const account = checked.account;
    const parsed = approveWithdrawalInputSchema.safeParse((await readJson(request)) ?? {});
    return runIdempotent(request, account.user_id, () =>
      parsed.success
        ? decide(params["id"], account.user_id, "APPROVED", parsed.data.note)
        : failure(422, "VALIDATION_ERROR", "note maksimal 500 karakter."),
    );
  }),

  http.post("*/v1/admin/withdrawals/:id/reject", async ({ request, params }) => {
    const checked = guard(request, DECIDE);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "Sign in required.")
        : checked.response;
    }
    const account = checked.account;
    const parsed = rejectWithdrawalInputSchema.safeParse(await readJson(request));
    return runIdempotent(request, account.user_id, () =>
      parsed.success
        ? decide(params["id"], account.user_id, "REJECTED", parsed.data.reason)
        : failure(422, "VALIDATION_ERROR", "reason wajib diisi (5-500 karakter)."),
    );
  }),

  http.post("*/v1/merchant/withdrawals", async ({ request }) => {
    const checked = guard(request, { area: "merchant", anyOf: ["merchant:withdrawals:manage"] });
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "Sign in required.")
        : checked.response;
    }
    const account = checked.account;
    const payload = await readJson(request);
    return runIdempotent(request, account.user_id, () => {
      const amount = Number(payload?.["amount"]);
      const bankAccountId = payload?.["bank_account_id"];
      if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        typeof bankAccountId !== "string" ||
        !bankAccountId
      ) {
        return failure(422, "VALIDATION_ERROR", "amount (> 0) dan bank_account_id wajib diisi.");
      }
      const available = getStore().generic["accounts"]?.find(
        (item) =>
          item["merchant_id"] === account.merchant_id && item["account_type"] === "AVAILABLE",
      );
      if (amount > Number(available?.["balance"] ?? 0)) {
        return failure(422, "INSUFFICIENT_BALANCE", "Saldo tersedia tidak mencukupi.");
      }
      const fee = 6500;
      const row: Row = {
        id: nextId("wd"),
        merchant_id: account.merchant_id,
        merchant_name: "SIMULATED Toko Nusantara",
        amount,
        fee,
        net_amount: amount - fee,
        currency: "IDR",
        status: "PENDING_APPROVAL",
        bank_name: "SIMULATED Bank",
        bank_account_masked: `****${bankAccountId.slice(-4)}`,
        requested_by: account.user_id,
        requested_at: SIM_NOW,
        available_balance: Number(available?.["balance"] ?? 0),
        risk_flags: [],
        timeline: [{ status: "PENDING_APPROVAL", at: SIM_NOW, actor: account.user_id }],
        simulation_label: "SIMULATED",
      };
      getStore().withdrawals.unshift(row);
      return {
        status: 201,
        body: {
          data: omitKeys(row, ["risk_flags", "timeline", "available_balance"]),
          message: "SIMULATED withdrawal requested",
        },
      };
    });
  }),
];
