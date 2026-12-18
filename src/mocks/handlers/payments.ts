import { http } from "msw";
import { readJson, simulatedError, simulatedJson } from "@/mocks/http";

/**
 * Approved `POST /v1/payments`. The dashboard never calls this (it needs a merchant server key);
 * the handler exists so integration examples and contract tests can exercise it without a backend.
 */
export const paymentHandlers = [
  http.post("*/v1/payments", async ({ request }) => {
    if (!request.headers.get("idempotency-key")) {
      return simulatedError(
        400,
        "IDEMPOTENCY_KEY_REQUIRED",
        "Idempotency-Key is required by the approved payment contract.",
      );
    }
    if (!request.headers.get("authorization")?.startsWith("Bearer ")) {
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "Merchant API bearer authentication is required by the approved payment contract.",
      );
    }
    const body = await readJson(request);
    const amount = typeof body?.["amount"] === "number" ? body["amount"] : 0;
    return simulatedJson(
      {
        id: "sim_txn_payment_pending",
        status: "PENDING",
        amount,
        provider_action: { type: "QR_CODE", value: "SIMULATED-QR-CODE" },
      },
      201,
    );
  }),
];
