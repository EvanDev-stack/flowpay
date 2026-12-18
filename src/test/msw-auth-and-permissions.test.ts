import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  endDashboardSession,
  getDashboardSession,
  registerDashboardUser,
  startDashboardSession,
  updateDashboardProfile,
} from "@/services/auth";
import { sendContactMessage } from "@/services/public";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { ACCOUNTS, rawRequest, signInAs } from "@/test/helpers";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
  vi.restoreAllMocks();
});
afterAll(() => testServer.close());

describe("merchant authentication (SIMULATED)", () => {
  it("issues a merchant session with a merchant id and only merchant permissions", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const session = await signInAs(ACCOUNTS.merchant);

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.test/v1/auth/login",
      expect.objectContaining({ credentials: "include", method: "POST" }),
    );
    expect(session.role).toBe("merchant");
    expect(session.merchant_id).toBe("sim_merchant_01");
    expect(session.profile.display_name).toBe("SIMULATED Merchant");
    expect(session.permissions.length).toBeGreaterThan(0);
    expect(session.permissions.every((key) => key.startsWith("merchant:"))).toBe(true);
  });

  it("rejects a wrong password and an unknown email with the same generic error", async () => {
    await expect(
      startDashboardSession({ email: ACCOUNTS.merchant, password: "definitely-wrong-password" }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    await expect(
      startDashboardSession({
        email: "nobody@example.test",
        password: "definitely-wrong-password",
      }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    await expect(getDashboardSession()).rejects.toMatchObject({ status: 401 });
  });

  it("ends the session on logout", async () => {
    await signInAs(ACCOUNTS.merchant);
    await endDashboardSession();
    await expect(getDashboardSession()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
  });

  it("round-trips the backend profile for the signed-in account only", async () => {
    await signInAs(ACCOUNTS.merchant);
    const updated = await updateDashboardProfile({
      display_name: "Evan Demo",
      avatar_url: "https://example.test/avatar.png",
      preferences: { theme: "dark", locale: "id-ID" },
    });
    expect(updated.display_name).toBe("Evan Demo");
    await expect(getDashboardSession()).resolves.toMatchObject({ profile: updated });

    await endDashboardSession();
    const admin = await signInAs(ACCOUNTS.admin);
    expect(admin.profile.display_name).toBe("SIMULATED Admin");
  });

  it("accepts registration through the labeled development-only handler", async () => {
    await expect(
      registerDashboardUser({
        email: "new-merchant@example.test",
        password: "a-longer-password-123",
        display_name: "SIMULATED New Merchant",
      }),
    ).resolves.toBeUndefined();
  });

  it("refuses a state-changing request without the CSRF header", async () => {
    const response = await fetch("https://api.test/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: ACCOUNTS.merchant, password: "x" }),
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ code: "CSRF_INVALID" });
  });
});

describe("admin authentication (SIMULATED)", () => {
  it("issues an admin session without a merchant id and only admin permissions", async () => {
    const session = await signInAs(ACCOUNTS.admin);
    expect(session.role).toBe("admin");
    expect(session.merchant_id).toBeUndefined();
    expect(session.permissions).toContain("admin:withdrawals:approve");
    expect(session.permissions.every((key) => key.startsWith("admin:"))).toBe(true);
  });

  it("issues a read-only operator session that lacks approval permissions", async () => {
    const session = await signInAs(ACCOUNTS.auditor);
    expect(session.role).toBe("admin");
    expect(session.permissions).toContain("admin:withdrawals:read");
    expect(session.permissions).not.toContain("admin:withdrawals:approve");
    expect(session.permissions).not.toContain("admin:settlements:manage");
  });

  it("does not leak a merchant session into an admin sign-in", async () => {
    await signInAs(ACCOUNTS.merchant);
    const admin = await signInAs(ACCOUNTS.admin);
    expect(admin.role).toBe("admin");
    expect(admin.email).toBe(ACCOUNTS.admin);
  });
});

describe("backend-side authorization (SIMULATED)", () => {
  it("answers 401 for unauthenticated dashboard calls", async () => {
    const response = await rawRequest("/v1/transactions");
    expect(response.status).toBe(401);
    expect(response.json).toMatchObject({ code: "UNAUTHENTICATED", data_mode: "SIMULATED" });
  });

  it("blocks merchants from admin endpoints and admins from merchant endpoints", async () => {
    await signInAs(ACCOUNTS.merchant);
    expect((await rawRequest("/v1/admin/overview")).status).toBe(403);
    expect((await rawRequest("/v1/admin/withdrawals")).json).toMatchObject({
      code: "FORBIDDEN_AREA",
    });
    await endDashboardSession();

    await signInAs(ACCOUNTS.admin);
    expect((await rawRequest("/v1/merchant/overview")).status).toBe(403);
    expect((await rawRequest("/v1/merchant/api-keys")).status).toBe(403);
  });

  it("enforces permissions even when the UI would have hidden the action", async () => {
    await signInAs(ACCOUNTS.staff);
    expect((await rawRequest("/v1/merchant/api-keys")).json).toMatchObject({ code: "FORBIDDEN" });
    expect((await rawRequest("/v1/merchant/team")).status).toBe(403);
    expect((await rawRequest("/v1/merchant/withdrawals")).status).toBe(403);
    // ...while the permissions it does hold keep working.
    expect((await rawRequest("/v1/merchant/settlements")).status).toBe(200);
    await endDashboardSession();

    await signInAs(ACCOUNTS.auditor);
    const blockedWrite = await rawRequest("/v1/admin/fees", {
      method: "POST",
      body: { merchant_id: "sim_merchant_01", rate: 1 },
    });
    expect(blockedWrite.status).toBe(403);
    expect((await rawRequest("/v1/admin/withdrawals")).status).toBe(200);
  });

  it("scopes merchant data to the signed-in merchant but lets admins see every merchant", async () => {
    await signInAs(ACCOUNTS.merchant);
    const own = await rawRequest("/v1/transactions?page_size=50");
    expect(own.json.data.map((row: { id: string }) => row.id)).not.toContain("sim_txn_other");
    await endDashboardSession();

    await signInAs(ACCOUNTS.admin);
    const all = await rawRequest("/v1/admin/transactions?page_size=50");
    expect(all.json.data.map((row: { id: string }) => row.id)).toContain("sim_txn_other");
  });

  it("filters and paginates only labeled simulated transaction rows", async () => {
    await signInAs(ACCOUNTS.merchant);
    const response = await fetch(
      "https://api.test/v1/transactions?page=1&page_size=1&status=SUCCESS",
    );
    const payload: unknown = await response.json();

    expect(response.headers.get("x-data-mode")).toBe("SIMULATED");
    expect(payload).toMatchObject({
      data_mode: "SIMULATED",
      data: [{ id: "sim_txn_success", status: "SUCCESS", simulation_label: "SIMULATED" }],
      meta: { page: 1, page_size: 1, total: 1, total_pages: 1 },
    });
  });
});

describe("contact form endpoint (SIMULATED)", () => {
  it("accepts a valid public message without a session and records it", async () => {
    await expect(
      sendContactMessage({
        name: "Dewi",
        email: "dewi@example.test",
        message: "Kami ingin membahas integrasi QRIS.",
      }),
    ).resolves.toMatchObject({ data_mode: "SIMULATED" });
    expect(getStore().contactMessages).toHaveLength(1);
    expect(getStore().contactMessages[0]).toMatchObject({ email: "dewi@example.test" });
  });

  it("rejects an invalid payload server-side with a validation error", async () => {
    await expect(
      sendContactMessage({ name: "D", email: "not-an-email", message: "pendek" }),
    ).rejects.toMatchObject({ status: 422, code: "VALIDATION_ERROR" });
    expect(getStore().contactMessages).toHaveLength(0);
  });
});

describe("approved payment contract in simulation", () => {
  it("enforces the approved idempotency and bearer headers", async () => {
    const url = "https://api.test/v1/payments";
    const body = JSON.stringify({
      amount: 150000,
      currency: "IDR",
      payment_method: "QRIS",
      customer: { id: "cust_123", email: "buyer@example.test" },
      metadata: { order_id: "ORD-998877" },
    });

    const missingKey = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    expect(missingKey.status).toBe(400);
    await expect(missingKey.json()).resolves.toMatchObject({ data_mode: "SIMULATED" });

    const missingBearer = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "simulated-idempotency-key",
      },
      body,
    });
    expect(missingBearer.status).toBe(401);

    const accepted = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "simulated-idempotency-key",
        authorization: "Bearer SIMULATED-ONLY",
      },
      body,
    });
    expect(accepted.status).toBe(201);
    await expect(accepted.json()).resolves.toMatchObject({
      id: "sim_txn_payment_pending",
      status: "PENDING",
      amount: 150000,
      data_mode: "SIMULATED",
      provider_action: { type: "QR_CODE", value: "SIMULATED-QR-CODE" },
    });
  });
});
