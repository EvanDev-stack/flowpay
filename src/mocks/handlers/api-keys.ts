import { http } from "msw";
import { createApiKeyInputSchema, rotateApiKeyInputSchema } from "@/schemas/workflows";
import type { Row } from "@/mocks/fixtures";
import {
  SIM_NOW,
  failure,
  guard,
  omitKeys,
  readJson,
  runIdempotent,
  simulatedError,
} from "@/mocks/http";
import { getStore, nextId } from "@/mocks/state";

const KEYS_GUARD = { area: "merchant", anyOf: ["merchant:keys:manage"] } as const;

function publicKey(row: Row): Row {
  return omitKeys(row, ["merchant_id", "simulation_label"]);
}

/** Simulated secret. Only the prefix is stored, mirroring a backend that keeps just a hash. */
function issueKey(merchantId: string, name: string): { row: Row; secret: string } {
  const id = nextId("key");
  const suffix = id.slice(-3);
  const secret = `np_sim_live_${suffix}_SIMULATED_ONLY_NOT_A_REAL_SECRET`;
  const row: Row = {
    id,
    merchant_id: merchantId,
    name,
    key_prefix: `np_sim_live_${suffix}`,
    status: "ACTIVE",
    created_at: SIM_NOW,
    last_used_at: null,
    simulation_label: "SIMULATED",
  };
  getStore().apiKeys.unshift(row);
  return { row, secret };
}

const withoutSecret = (body: Record<string, unknown>) => {
  const data = body["data"];
  return typeof data === "object" && data !== null
    ? { ...body, data: omitKeys(data as Row, ["secret"]) }
    : body;
};

export const apiKeyHandlers = [
  http.post("*/v1/merchant/api-keys", async ({ request }) => {
    const checked = guard(request, KEYS_GUARD);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "Sign in required.")
        : checked.response;
    }
    const account = checked.account;
    const parsed = createApiKeyInputSchema.safeParse(await readJson(request));
    return runIdempotent(
      request,
      account.user_id,
      () => {
        if (!parsed.success) return failure(422, "VALIDATION_ERROR", "name harus 3-64 karakter.");
        const { row, secret } = issueKey(account.merchant_id ?? "", parsed.data.name);
        return {
          status: 201,
          body: { data: { ...publicKey(row), secret }, message: "SIMULATED API key issued" },
        };
      },
      withoutSecret,
    );
  }),

  http.post("*/v1/merchant/api-keys/:id/revoke", ({ request, params }) => {
    const checked = guard(request, KEYS_GUARD);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "Sign in required.")
        : checked.response;
    }
    const account = checked.account;
    return runIdempotent(request, account.user_id, () => {
      const row = getStore().apiKeys.find(
        (key) => key["id"] === params["id"] && key["merchant_id"] === account.merchant_id,
      );
      // A key owned by another merchant is reported as missing so its existence is not leaked.
      if (!row) return failure(404, "NOT_FOUND", "API key tidak ditemukan.");
      if (row["status"] === "REVOKED") return failure(409, "ALREADY_REVOKED", "Key sudah dicabut.");
      row["status"] = "REVOKED";
      row["revoked_at"] = SIM_NOW;
      return { status: 200, body: { data: publicKey(row), message: "SIMULATED API key revoked" } };
    });
  }),

  http.post("*/v1/merchant/api-keys/:id/rotate", async ({ request, params }) => {
    const checked = guard(request, KEYS_GUARD);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "Sign in required.")
        : checked.response;
    }
    const account = checked.account;
    const parsed = rotateApiKeyInputSchema.safeParse(await readJson(request));
    return runIdempotent(
      request,
      account.user_id,
      () => {
        if (!parsed.success) {
          return failure(422, "VALIDATION_ERROR", "grace_period_hours harus 0-168.");
        }
        const previous = getStore().apiKeys.find(
          (key) => key["id"] === params["id"] && key["merchant_id"] === account.merchant_id,
        );
        if (!previous) return failure(404, "NOT_FOUND", "API key tidak ditemukan.");
        if (previous["status"] !== "ACTIVE") {
          return failure(409, "KEY_NOT_ACTIVE", "Hanya key ACTIVE yang dapat diputar.");
        }
        const hours = parsed.data.grace_period_hours;
        if (hours === 0) {
          previous["status"] = "REVOKED";
          previous["revoked_at"] = SIM_NOW;
        } else {
          previous["status"] = "EXPIRING";
          previous["expires_at"] = new Date(
            new Date(SIM_NOW).getTime() + hours * 3_600_000,
          ).toISOString();
        }
        const { row, secret } = issueKey(account.merchant_id ?? "", String(previous["name"]));
        return {
          status: 201,
          body: {
            data: { ...publicKey(row), secret },
            previous_key: publicKey(previous),
            message: "SIMULATED API key rotated",
          },
        };
      },
      withoutSecret,
    );
  }),
];
