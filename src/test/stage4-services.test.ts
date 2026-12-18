import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import {
  acknowledgeSecurityEvent,
  cancelPaymentLink,
  cancelPaymentRequest,
  createAdminUser,
  createFeeRule,
  createMerchant,
  createPaymentLink,
  createPaymentRequest,
  getAccount,
  getAdminUser,
  getAuditLog,
  getFeeRule,
  getMerchant,
  getPaymentLink,
  getPaymentMethod,
  getPaymentRequest,
  getSecurityEvent,
  getSystemLog,
  getTransaction,
  listAccounts,
  listAdminUsers,
  listAuditLogs,
  listFees,
  listLedger,
  listMerchants,
  listPaymentLinks,
  listPaymentMethods,
  listPaymentRequests,
  listSecurityEvents,
  listSystemLogs,
  listTransactions,
  retryWebhookEvent,
  saveConfiguration,
  saveMerchantSettings,
  saveWebhookConfig,
  setMerchantStatus,
  updateFeeRule,
  updateAdminUser,
} from "@/services/workflows-stage2";
import { createMerchantWithdrawal, listMerchantWithdrawals } from "@/services/withdrawals";
import { ACCOUNTS, signInAs } from "@/test/helpers";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

describe("transactions workflow", () => {
  it("scopes the merchant list and opens a cross-merchant admin list", async () => {
    await signInAs(ACCOUNTS.merchant);
    const mine = await listTransactions("merchant", { page: 1 });
    expect(mine.data.length).toBeGreaterThan(0);
    for (const row of mine.data) expect(row.id).toBeTruthy();
    await expect(getTransaction("merchant", "sim_unknown_tx")).rejects.toMatchObject({
      status: 404,
    });

    await signInAs(ACCOUNTS.admin);
    const all = await listTransactions("admin", { page: 1, method: "QRIS" });
    expect(Array.isArray(all.data)).toBe(true);
    await expect(getTransaction("admin", "sim_unknown_tx")).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("payment links workflow", () => {
  it("creates a link with an intent key, cancels an active link, and refuses a second cancel", async () => {
    await signInAs(ACCOUNTS.merchant);
    const created = await createPaymentLink(
      { name: "Tagihan Uji Stage 2", amount: 150_000 },
      "intent-link-create-1",
    );
    expect(created.status).toBe("ACTIVE");
    expect(getStore().generic["paymentLinks"]?.[0]).toMatchObject({ amount: 150_000 });

    const cancelled = await cancelPaymentLink("sim_link_01", "intent-link-cancel-1");
    expect(cancelled.status).toBe("CANCELLED");
    await expect(cancelPaymentLink("sim_link_01", "intent-link-cancel-2")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATE",
    });
    const detail = await getPaymentLink(created.id);
    expect(detail.name).toBe("Tagihan Uji Stage 2");
    await expect(getPaymentLink("sim_unknown_link")).rejects.toMatchObject({ status: 404 });
  });

  it("persists two identical payloads submitted under two distinct intent keys", async () => {
    await signInAs(ACCOUNTS.merchant);
    const payload = { name: "Payload identik uji", amount: 90_000 };
    const first = await createPaymentLink(payload, "intent-link-duplicate-a");
    const second = await createPaymentLink(payload, "intent-link-duplicate-b");
    expect(first.id).not.toBe(second.id);
    expect(first.amount).toBe(90_000);
    expect(second.amount).toBe(90_000);
    const samePayload = (getStore().generic["paymentLinks"] ?? []).filter(
      (row) => row["name"] === "Payload identik uji",
    );
    expect(samePayload.length).toBe(2);
  });
});

describe("payment requests workflow", () => {
  it("creates a request, cancels a pending request once, and validates the payload", async () => {
    await signInAs(ACCOUNTS.merchant);
    const created = await createPaymentRequest(
      {
        customer_email: "pelanggan@example.invalid",
        amount: 320_000,
        description: "Tagihan uji workflow Stage 2.",
      },
      "intent-req-create-1",
    );
    expect(created.status).toBe("PENDING");

    const cancelled = await cancelPaymentRequest("sim_req_01", "intent-req-cancel-1");
    expect(cancelled.status).toBe("CANCELLED");
    await expect(cancelPaymentRequest("sim_req_01", "intent-req-cancel-2")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATE",
    });
    await expect(getPaymentRequest("sim_unknown_req")).rejects.toMatchObject({ status: 404 });
    await expect(
      createPaymentRequest(
        { customer_email: "bukan-email", amount: 10, description: "kurang panjang" },
        "intent-req-bad",
      ),
    ).rejects.toThrow();
  });
});

describe("payment methods read-only catalog", () => {
  it("lists methods and opens a detail without issuing a mutation", async () => {
    await signInAs(ACCOUNTS.merchant);
    const list = await listPaymentMethods({ page: 1 });
    expect(list.data.length).toBeGreaterThan(0);
    const detail = await getPaymentMethod(list.data[0]!.id);
    expect(detail.method).toBeTruthy();
    await expect(getPaymentMethod("sim_unknown_pm")).rejects.toMatchObject({ status: 404 });
  });
});

describe("balance and ledger read-only flow", () => {
  it("reports accounts and filtered ledger entries from the backend", async () => {
    await signInAs(ACCOUNTS.merchant);
    const accounts = await listAccounts();
    expect(accounts.data.length).toBeGreaterThan(0);
    const credits = await listLedger({ page: 1, entry_type: "CREDIT" });
    expect(credits.data.every((row) => row.entry_type === "CREDIT")).toBe(true);
    await expect(getAccount("sim_unknown_acc")).rejects.toMatchObject({ status: 404 });
  });
});

describe("webhooks workflow", () => {
  it("retries a failed delivery once and refuses a retry of a successful event", async () => {
    await signInAs(ACCOUNTS.merchant);
    const retried = await retryWebhookEvent("sim_evt_02", "intent-evt-retry-1");
    expect(retried.delivery_status).toBe("SUCCESS");
    await expect(retryWebhookEvent("sim_evt_02", "intent-evt-retry-2")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATE",
    });
  });

  it("rejects an insecure webhook URL before sending", async () => {
    await signInAs(ACCOUNTS.merchant);
    await expect(
      saveWebhookConfig({ webhook_url: "http://example.invalid/hook" }),
    ).rejects.toThrow();
  });
});

describe("merchant settings workflow", () => {
  it("saves a valid business profile and rejects a blank business name", async () => {
    await signInAs(ACCOUNTS.merchant);
    await saveMerchantSettings({ business_name: "Toko Uji Stage 2" }, "intent-settings-1");
    const row = getStore().generic["merchantSettings"]?.find(
      (item) => item["key"] === "business_name",
    );
    expect(row?.["value"]).toBe("Toko Uji Stage 2");
    await expect(
      saveMerchantSettings({ business_name: "x" }, "intent-settings-bad"),
    ).rejects.toThrow();
  });
});

describe("admin merchants workflow", () => {
  it("creates, suspends and reactivates merchants with state guards", async () => {
    await signInAs(ACCOUNTS.admin);
    const created = await createMerchant(
      { name: "Merchant Uji Stage 2", email: "uji@example.invalid" },
      "intent-m-create-1",
    );
    expect(created.status).toBe("PENDING");

    const suspended = await setMerchantStatus("sim_merchant_01", "suspend", "intent-m-susp-1");
    expect(suspended.status).toBe("SUSPENDED");
    await expect(
      setMerchantStatus("sim_merchant_01", "suspend", "intent-m-susp-2"),
    ).rejects.toMatchObject({ status: 409, code: "INVALID_STATE" });

    const activated = await setMerchantStatus("sim_merchant_02", "activate", "intent-m-act-1");
    expect(activated.status).toBe("ACTIVE");
    await expect(
      setMerchantStatus("sim_merchant_02", "activate", "intent-m-act-2"),
    ).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATE",
    });
    await expect(getMerchant("sim_unknown_m")).rejects.toMatchObject({ status: 404 });
    const list = await listMerchants({ page: 1, status: "ACTIVE" });
    expect(list.data.length).toBeGreaterThan(0);
  });
});

describe("admin fees workflow", () => {
  it("creates a rule, updates it, and rejects a rate outside 0–100", async () => {
    await signInAs(ACCOUNTS.admin);
    const created = await createFeeRule(
      { merchant_id: "sim_merchant_02", rate: 1.5 },
      "intent-fee-create-1",
    );
    expect(created.rate).toBe(1.5);
    const updated = await updateFeeRule(created.id, { rate: 1.8, status: "ACTIVE" });
    expect(updated.rate).toBe(1.8);
    await expect(updateFeeRule(created.id, { rate: 150 })).rejects.toThrow();
    await expect(getFeeRule("sim_unknown_fee")).rejects.toMatchObject({ status: 404 });
    const list = await listFees({ page: 1 });
    expect(list.data.length).toBeGreaterThan(0);
  });
});

describe("admin users workflow", () => {
  it("invites a user and blocks editing the current admin account", async () => {
    await signInAs(ACCOUNTS.admin);
    const created = await createAdminUser(
      { email: "staff.uji@example.invalid", role: "staff" },
      "intent-user-create-1",
    );
    expect(created.email).toBe("staff.uji@example.invalid");
    await expect(updateAdminUser("sim_user_admin", { status: "SUSPENDED" })).rejects.toMatchObject({
      status: 403,
      code: "SELF_FORBIDDEN",
    });
    await expect(getAdminUser("sim_unknown_user")).rejects.toMatchObject({ status: 404 });
    const list = await listAdminUsers({ page: 1 });
    expect(list.data.length).toBeGreaterThan(0);
  });
});

describe("admin configuration workflow", () => {
  it("saves known keys and rejects an unknown key", async () => {
    await signInAs(ACCOUNTS.admin);
    await saveConfiguration(
      { "general.support_email": "support.uji@example.invalid" },
      "intent-cfg-1",
    );
    await expect(saveConfiguration({ "no.such.key": "x" }, "intent-cfg-bad")).rejects.toMatchObject(
      { status: 422, code: "UNKNOWN_KEY" },
    );
  });
});

describe("audit and observability workflows", () => {
  it("reads audit details and acknowledges an open security event once", async () => {
    await signInAs(ACCOUNTS.admin);
    const logs = await listAuditLogs({ page: 1 });
    expect(logs.data.length).toBeGreaterThan(0);
    const detail = await getAuditLog("sim_audit_02");
    expect(detail.action).toBe("merchant.suspend");

    const acked = await acknowledgeSecurityEvent("sim_sec_02", "intent-sec-ack-1");
    expect(acked.status).toBe("ACKNOWLEDGED");
    await expect(acknowledgeSecurityEvent("sim_sec_02", "intent-sec-ack-2")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATE",
    });
    await expect(getSecurityEvent("sim_unknown_sec")).rejects.toMatchObject({ status: 404 });
    const events = await listSecurityEvents({ page: 1, status: "OPEN" });
    expect(events.data.every((row) => row.status === "OPEN")).toBe(true);
  });

  it("keeps system logs read-only and filters by level", async () => {
    await signInAs(ACCOUNTS.admin);
    const errors = await listSystemLogs({ page: 1, level: "ERROR" });
    expect(errors.data.every((row) => row.level === "ERROR")).toBe(true);
    const detail = await getSystemLog("sim_log_02");
    expect(detail.service).toBe("webhook-dispatcher");
    await expect(getSystemLog("sim_unknown_log")).rejects.toMatchObject({ status: 404 });
  });

  it("forbids a read-only auditor from acknowledging security events", async () => {
    await signInAs(ACCOUNTS.auditor);
    await expect(
      acknowledgeSecurityEvent("sim_sec_02", "intent-sec-auditor"),
    ).rejects.toMatchObject({
      status: 403,
    });
    const events = await listSecurityEvents({ page: 1 });
    expect(events.data.length).toBeGreaterThan(0);
  });
});

describe("merchant withdrawal submission workflow", () => {
  it("creates a SIMULATED withdrawal request and lists it without moving real funds", async () => {
    await signInAs(ACCOUNTS.merchant);
    const created = await createMerchantWithdrawal(
      { amount: 50_000, bank_account_id: "acct_demo_01" },
      "intent-wd-create-1",
    );
    expect(created.status).toBe("PENDING_APPROVAL");
    expect(created.id).toBeTruthy();
    const list = await listMerchantWithdrawals({ page: 1 });
    expect(list.data.length).toBeGreaterThan(0);
  });
});
