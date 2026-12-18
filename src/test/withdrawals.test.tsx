import { screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { endDashboardSession } from "@/services/auth";
import {
  approveAdminWithdrawal,
  getAdminWithdrawal,
  listAdminWithdrawals,
  rejectAdminWithdrawal,
} from "@/services/withdrawals";
import { ACCOUNTS, rawRequest, signInAs } from "@/test/helpers";
import { click, typeInto } from "@/test/interact";
import { renderApp } from "@/test/render-app";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

const status = (id: string) => getStore().withdrawals.find((row) => row["id"] === id)?.["status"];

describe("withdrawal approval workflow (service + SIMULATED backend)", () => {
  it("lists the queue with filters and shows full detail including risk flags", async () => {
    await signInAs(ACCOUNTS.admin);
    const pending = await listAdminWithdrawals({ page: 1, status: "PENDING_APPROVAL" });
    expect(pending.data.map((row) => row.id).sort()).toEqual(["sim_wd_001", "sim_wd_002"]);

    const detail = await getAdminWithdrawal("sim_wd_002");
    expect(detail.risk_flags).toEqual(["AMOUNT_ABOVE_THRESHOLD", "NEW_BANK_ACCOUNT"]);
    expect(detail.timeline[0]).toMatchObject({ status: "PENDING_APPROVAL" });
    expect(detail.bank_account_masked).toBe("****9876");
    await expect(getAdminWithdrawal("sim_wd_missing")).rejects.toMatchObject({ status: 404 });
  });

  it("approves a pending withdrawal once and records the decision on the timeline", async () => {
    await signInAs(ACCOUNTS.admin);
    const approved = await approveAdminWithdrawal("sim_wd_001", { note: "Dokumen lengkap" });
    expect(approved.status).toBe("APPROVED");
    expect(approved.decided_by).toBe("sim_user_admin");
    expect(approved.timeline.at(-1)).toMatchObject({ status: "APPROVED", note: "Dokumen lengkap" });
    expect(status("sim_wd_001")).toBe("APPROVED");

    await expect(approveAdminWithdrawal("sim_wd_001", {})).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATE",
    });
    await expect(
      rejectAdminWithdrawal("sim_wd_001", { reason: "Terlambat menolak" }),
    ).rejects.toMatchObject({ status: 409 });
    expect(status("sim_wd_001")).toBe("APPROVED");
  });

  it("rejects with a mandatory reason", async () => {
    await signInAs(ACCOUNTS.admin);
    await expect(rejectAdminWithdrawal("sim_wd_002", { reason: "ya" })).rejects.toThrow();
    expect(status("sim_wd_002")).toBe("PENDING_APPROVAL");
    const rejected = await rejectAdminWithdrawal("sim_wd_002", {
      reason: "Rekening baru belum diverifikasi.",
    });
    expect(rejected).toMatchObject({
      status: "REJECTED",
      decision_note: "Rekening baru belum diverifikasi.",
    });
  });

  it("does not apply the same approval twice when a request is replayed with the same key", async () => {
    await signInAs(ACCOUNTS.admin);
    const headers = { "idempotency-key": "approve-001" };
    const first = await rawRequest("/v1/admin/withdrawals/sim_wd_001/approve", {
      method: "POST",
      body: {},
      headers,
    });
    const replay = await rawRequest("/v1/admin/withdrawals/sim_wd_001/approve", {
      method: "POST",
      body: {},
      headers,
    });
    expect(first.status).toBe(200);
    expect(replay.status).toBe(200);
    expect(replay.headers.get("idempotent-replay")).toBe("true");
    const timeline = getStore().withdrawals.find((row) => row["id"] === "sim_wd_001")?.[
      "timeline"
    ] as unknown[];
    expect(timeline).toHaveLength(2);
    const missing = await rawRequest("/v1/admin/withdrawals/sim_wd_001/approve", {
      method: "POST",
      body: {},
    });
    expect(missing.json.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
  });

  it("lets a read-only auditor view but never decide, enforced by the backend", async () => {
    await signInAs(ACCOUNTS.auditor);
    await expect(getAdminWithdrawal("sim_wd_001")).resolves.toMatchObject({ id: "sim_wd_001" });
    await expect(approveAdminWithdrawal("sim_wd_001", {})).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    await expect(
      rejectAdminWithdrawal("sim_wd_001", { reason: "Tidak berwenang" }),
    ).rejects.toMatchObject({ status: 403 });
    expect(status("sim_wd_001")).toBe("PENDING_APPROVAL");
  });

  it("blocks merchants from admin decisions and hides internal fields from merchant lists", async () => {
    await signInAs(ACCOUNTS.merchant);
    const forbidden = await rawRequest("/v1/admin/withdrawals/sim_wd_001/approve", {
      method: "POST",
      body: {},
      headers: { "idempotency-key": "x1" },
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.json.code).toBe("FORBIDDEN_AREA");
    const own = await rawRequest("/v1/merchant/withdrawals?page_size=50");
    expect(own.status).toBe(200);
    for (const row of own.json.data) {
      expect(row).not.toHaveProperty("risk_flags");
      expect(row).not.toHaveProperty("decided_by");
      expect(row.merchant_id).toBe("sim_merchant_01");
    }
    await endDashboardSession();
  });

  it("creates a merchant withdrawal request with a required idempotency key and balance check", async () => {
    await signInAs(ACCOUNTS.merchant);
    const body = { amount: 1_000_000, bank_account_id: "bank_acc_1234" };
    expect((await rawRequest("/v1/merchant/withdrawals", { method: "POST", body })).json.code).toBe(
      "IDEMPOTENCY_KEY_REQUIRED",
    );
    const tooMuch = await rawRequest("/v1/merchant/withdrawals", {
      method: "POST",
      body: { amount: 999_000_000, bank_account_id: "bank_acc_1234" },
      headers: { "idempotency-key": "wd-big" },
    });
    expect(tooMuch.json.code).toBe("INSUFFICIENT_BALANCE");
    const created = await rawRequest("/v1/merchant/withdrawals", {
      method: "POST",
      body,
      headers: { "idempotency-key": "wd-ok" },
    });
    expect(created.status).toBe(201);
    expect(created.json.data).toMatchObject({ status: "PENDING_APPROVAL", amount: 1_000_000 });
    expect(created.json.data).not.toHaveProperty("risk_flags");
  });
});

describe("admin withdrawals page (UI)", () => {
  it("lets an approver review a request with risk flags and approve it after confirmation", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/withdrawals");
    await click(await screen.findByRole("button", { name: "Tinjau penarikan sim_wd_002" }));
    expect(await screen.findByText("Nominal di atas ambang batas")).toBeInTheDocument();
    expect(screen.getByText("Rekening tujuan baru")).toBeInTheDocument();

    await click(screen.getByRole("button", { name: "Setujui penarikan" }));
    expect(status("sim_wd_002")).toBe("PENDING_APPROVAL");
    await click(await screen.findByRole("button", { name: "Ya, setujui" }));
    await waitFor(() => expect(status("sim_wd_002")).toBe("APPROVED"));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Setujui penarikan" })).toBeNull(),
    );
  });

  it("requires a reason of at least 5 characters to reject", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/withdrawals");
    await click(await screen.findByRole("button", { name: "Tinjau penarikan sim_wd_001" }));
    await click(await screen.findByRole("button", { name: "Tolak penarikan" }));
    expect(await screen.findByText("Alasan penolakan minimal 5 karakter.")).toBeInTheDocument();
    expect(status("sim_wd_001")).toBe("PENDING_APPROVAL");

    await typeInto(screen.getByLabelText("Alasan penolakan"), "Data bank tidak sesuai");
    await click(screen.getByRole("button", { name: "Tolak penarikan" }));
    await waitFor(() => expect(status("sim_wd_001")).toBe("REJECTED"));
  });

  it("shows a read-only operator the details but no approve or reject controls", async () => {
    await signInAs(ACCOUNTS.auditor);
    renderApp("/admin/withdrawals");
    await click(await screen.findByRole("button", { name: "Tinjau penarikan sim_wd_001" }));
    expect(await screen.findByText(/hanya dapat melihat penarikan ini/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Setujui penarikan" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tolak penarikan" })).toBeNull();
  });

  it("filters the queue by status", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/withdrawals");
    expect(await screen.findByText("sim_wd_003")).toBeInTheDocument();
    await click(screen.getByRole("button", { name: "Menunggu persetujuan" }));
    await waitFor(() => expect(screen.queryByText("sim_wd_003")).toBeNull());
    expect(screen.getByText("sim_wd_001")).toBeInTheDocument();
    expect(screen.getByText("sim_wd_002")).toBeInTheDocument();
  });

  it("shows the backend's refusal when the request was already decided elsewhere", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/withdrawals");
    await click(await screen.findByRole("button", { name: "Tinjau penarikan sim_wd_001" }));
    await click(await screen.findByRole("button", { name: "Setujui penarikan" }));
    getStore().withdrawals.find((row) => row["id"] === "sim_wd_001")!["status"] = "REJECTED";
    await click(screen.getByRole("button", { name: "Ya, setujui" }));
    expect(await screen.findByText("Penarikan sudah berstatus REJECTED.")).toBeInTheDocument();
  });

  it("denies the page to a role that can neither read nor approve withdrawals", async () => {
    await signInAs(ACCOUNTS.staff);
    renderApp("/admin/withdrawals");
    expect(await screen.findByText("Peran akun tidak sesuai")).toBeInTheDocument();
    expect(screen.queryByText("sim_wd_001")).toBeNull();
  });
});
