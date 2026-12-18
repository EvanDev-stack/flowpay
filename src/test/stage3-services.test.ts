import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { SIMULATED_ACCOUNTS, type SimAccount } from "@/mocks/fixtures";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { listProviders, updateAdminProvider, updateMerchantProvider } from "@/services/providers";
import { downloadReport, listReports, requestReportExport } from "@/services/reports";
import {
  getSettlement,
  listSettlements,
  reconcileSettlement,
  resolveSettlement,
} from "@/services/settlements";
import {
  getAdminPermissionCatalog,
  getMerchantPermissionCatalog,
  inviteTeamMember,
  listAdminRoles,
  listTeam,
  removeTeamMember,
  updateAdminRole,
  updateTeamMember,
} from "@/services/team";
import { ACCOUNTS, rawRequest, signInAs } from "@/test/helpers";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

/** Temporarily changes a SIMULATED account's permissions; always restored by the caller. */
function withPermissions(email: string, mutate: (current: string[]) => string[]) {
  const account = SIMULATED_ACCOUNTS.find((entry) => entry.email === email) as
    (SimAccount & { permissions: string[] }) | undefined;
  if (!account) throw new Error(`unknown account ${email}`);
  const original = account.permissions;
  account.permissions = mutate([...original]);
  return () => {
    account.permissions = original;
  };
}

describe("settlement detail and reconciliation workflow", () => {
  it("shows the merchant only its own settlements and detail", async () => {
    await signInAs(ACCOUNTS.merchant);
    const list = await listSettlements("merchant", { page: 1 });
    expect(list.data.map((row) => row.id).sort()).toEqual([
      "sim_stl_001",
      "sim_stl_002",
      "sim_stl_003",
    ]);
    const detail = await getSettlement("merchant", "sim_stl_003");
    expect(detail.reconciliation.difference).toBe(-25000);
    expect(detail.items).toHaveLength(2);
    await expect(getSettlement("merchant", "sim_stl_004")).rejects.toMatchObject({ status: 404 });
  });

  it("filters by reconciliation status", async () => {
    await signInAs(ACCOUNTS.admin);
    const discrepancies = await listSettlements("admin", {
      page: 1,
      reconciliation_status: "DISCREPANCY",
    });
    expect(discrepancies.data.map((row) => row.id)).toEqual(["sim_stl_003"]);
  });

  it("reconciles a pending settlement once and refuses a repeat", async () => {
    await signInAs(ACCOUNTS.admin);
    const matched = await reconcileSettlement("sim_stl_002");
    expect(matched).toMatchObject({ reconciliation_status: "MATCHED", status: "SETTLED" });
    expect(matched.reconciliation.difference).toBe(0);
    await expect(reconcileSettlement("sim_stl_002")).rejects.toMatchObject({
      status: 409,
      code: "ALREADY_MATCHED",
    });
  });

  it("keeps a discrepancy visible until it is resolved with a note", async () => {
    await signInAs(ACCOUNTS.admin);
    const again = await reconcileSettlement("sim_stl_003");
    expect(again.reconciliation_status).toBe("DISCREPANCY");
    await expect(resolveSettlement("sim_stl_003", { note: "terlalu" })).rejects.toThrow();
    await expect(
      resolveSettlement("sim_stl_001", { note: "Catatan cukup panjang" }),
    ).rejects.toMatchObject({
      status: 409,
      code: "NOT_IN_DISCREPANCY",
    });
    const resolved = await resolveSettlement("sim_stl_003", {
      note: "Biaya provider diverifikasi manual.",
    });
    expect(resolved.reconciliation_status).toBe("RESOLVED");
    expect(resolved.resolution?.note).toBe("Biaya provider diverifikasi manual.");
    await expect(
      resolveSettlement("sim_stl_003", { note: "Mencoba lagi catatan." }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("enforces permissions on the backend, not only in the UI", async () => {
    await signInAs(ACCOUNTS.auditor);
    await expect(getSettlement("admin", "sim_stl_003")).resolves.toMatchObject({
      id: "sim_stl_003",
    });
    await expect(reconcileSettlement("sim_stl_002")).rejects.toMatchObject({ status: 403 });
    await expect(
      resolveSettlement("sim_stl_003", { note: "Auditor tidak boleh menyelesaikan." }),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      getStore().settlements.find((row) => row["id"] === "sim_stl_003")?.["reconciliation_status"],
    ).toBe("DISCREPANCY");

    await signInAs(ACCOUNTS.merchant);
    const forbidden = await rawRequest("/v1/admin/settlements/sim_stl_002/reconcile", {
      method: "POST",
      headers: { "idempotency-key": "k1" },
    });
    expect(forbidden.status).toBe(403);
    expect(forbidden.json.code).toBe("FORBIDDEN_AREA");
  });

  it("does not reconcile twice for a replayed idempotency key", async () => {
    await signInAs(ACCOUNTS.admin);
    const headers = { "idempotency-key": "recon-1" };
    const first = await rawRequest("/v1/admin/settlements/sim_stl_002/reconcile", {
      method: "POST",
      headers,
    });
    const replay = await rawRequest("/v1/admin/settlements/sim_stl_002/reconcile", {
      method: "POST",
      headers,
    });
    expect(first.status).toBe(200);
    expect(replay.status).toBe(200);
    expect(replay.headers.get("idempotent-replay")).toBe("true");
  });
});

describe("provider management", () => {
  it("lists only the merchant's own providers and updates status and weight", async () => {
    await signInAs(ACCOUNTS.merchant);
    const list = await listProviders("merchant");
    expect(list.data.map((row) => row.id).sort()).toEqual([
      "sim_prov_backup",
      "sim_prov_midtrans",
      "sim_prov_xendit",
    ]);
    const weight = await updateMerchantProvider("sim_prov_xendit", { routing_weight: 55 });
    expect(weight.routing_weight).toBe(55);
    const activated = await updateMerchantProvider("sim_prov_backup", { status: "ACTIVE" }).catch(
      (error: unknown) => error,
    );
    expect(activated).toMatchObject({ status: 422, code: "WEIGHT_REQUIRED" });
    const both = await updateMerchantProvider("sim_prov_backup", {
      status: "ACTIVE",
      routing_weight: 10,
    });
    expect(both).toMatchObject({ status: "ACTIVE", routing_weight: 10 });
  });

  it("validates weight bounds before sending and refuses another merchant's provider", async () => {
    await signInAs(ACCOUNTS.merchant);
    await expect(
      updateMerchantProvider("sim_prov_xendit", { routing_weight: 101 }),
    ).rejects.toThrow();
    await expect(
      updateMerchantProvider("sim_prov_xendit", { routing_weight: -1 }),
    ).rejects.toThrow();
    await expect(
      updateMerchantProvider("sim_prov_xendit", { routing_weight: 1.5 }),
    ).rejects.toThrow();
    await expect(updateMerchantProvider("sim_prov_xendit", {})).rejects.toThrow();
    await expect(
      updateMerchantProvider("sim_prov_other", { routing_weight: 5 }),
    ).rejects.toMatchObject({
      status: 404,
    });
  });

  it("never lets the merchant deactivate the last active provider", async () => {
    await signInAs(ACCOUNTS.merchant);
    await updateMerchantProvider("sim_prov_midtrans", { status: "INACTIVE" });
    await expect(
      updateMerchantProvider("sim_prov_xendit", { status: "INACTIVE" }),
    ).rejects.toMatchObject({
      status: 409,
      code: "LAST_ACTIVE_PROVIDER",
    });
  });

  it("does not expose credentials and keeps admin/merchant authorization separate", async () => {
    await signInAs(ACCOUNTS.admin);
    const adminList = await listProviders("admin");
    expect(adminList.data.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(adminList)).not.toMatch(/secret|credential|api_key|password/i);
    await expect(
      updateAdminProvider("sim_prov_xendit", { status: "INACTIVE" }),
    ).resolves.toMatchObject({
      status: "INACTIVE",
    });

    await signInAs(ACCOUNTS.auditor);
    await expect(
      updateAdminProvider("sim_prov_xendit", { status: "ACTIVE" }),
    ).rejects.toMatchObject({
      status: 403,
    });

    await signInAs(ACCOUNTS.staff);
    await expect(
      updateMerchantProvider("sim_prov_xendit", { routing_weight: 1 }),
    ).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("team and permission management", () => {
  it("returns a catalog and invites a member with the role's permissions", async () => {
    await signInAs(ACCOUNTS.merchant);
    const catalog = await getMerchantPermissionCatalog();
    expect(catalog.roles.map((role) => role.key)).toContain("FINANCE");
    expect(catalog.permissions.every((entry) => entry.key.startsWith("merchant:"))).toBe(true);

    const invited = await inviteTeamMember({ email: "New.Member@Example.test", role: "FINANCE" });
    expect(invited).toMatchObject({
      email: "new.member@example.test",
      status: "INVITED",
      role: "FINANCE",
    });
    await expect(
      inviteTeamMember({ email: "new.member@example.test", role: "VIEWER" }),
    ).rejects.toMatchObject({
      status: 409,
      code: "ALREADY_MEMBER",
    });
    await expect(inviteTeamMember({ email: "bukan-email", role: "VIEWER" })).rejects.toThrow();
    await expect(inviteTeamMember({ email: "x@example.test", role: "OWNER" })).rejects.toThrow();
    expect((await listTeam()).data.map((row) => row.email)).not.toContain(
      "kopi-owner@example.test",
    );
  });

  it("updates permissions, suspends, reactivates and removes a member", async () => {
    await signInAs(ACCOUNTS.merchant);
    const updated = await updateTeamMember("sim_member_staff", {
      permissions: ["merchant:dashboard:read", "merchant:reports:read"],
    });
    expect(updated.permissions).toEqual(["merchant:dashboard:read", "merchant:reports:read"]);
    expect((await updateTeamMember("sim_member_staff", { status: "SUSPENDED" })).status).toBe(
      "SUSPENDED",
    );
    expect((await updateTeamMember("sim_member_staff", { status: "ACTIVE" })).status).toBe(
      "ACTIVE",
    );
    await removeTeamMember("sim_member_staff");
    expect((await listTeam()).data.map((row) => row.id)).not.toContain("sim_member_staff");
    await expect(removeTeamMember("sim_member_other")).rejects.toMatchObject({ status: 404 });
  });

  it("protects the owner, unknown permissions and pending invitations", async () => {
    await signInAs(ACCOUNTS.merchant);
    await expect(
      updateTeamMember("sim_member_owner", { status: "SUSPENDED" }),
    ).rejects.toMatchObject({
      status: 403,
      code: "OWNER_PROTECTED",
    });
    await expect(removeTeamMember("sim_member_owner")).rejects.toMatchObject({
      code: "OWNER_PROTECTED",
    });
    await expect(
      updateTeamMember("sim_member_staff", { permissions: ["merchant:does-not-exist"] }),
    ).rejects.toMatchObject({ status: 422, code: "UNKNOWN_PERMISSION" });
    await expect(
      updateTeamMember("sim_member_invited", { status: "SUSPENDED" }),
    ).rejects.toMatchObject({
      status: 409,
      code: "INVITATION_PENDING",
    });
    await expect(updateTeamMember("sim_member_staff", {})).rejects.toThrow();
  });

  it("refuses privilege escalation and self-modification", async () => {
    const restore = withPermissions(ACCOUNTS.staff, (current) => [
      ...current,
      "merchant:team:manage",
    ]);
    try {
      await signInAs(ACCOUNTS.staff);
      await expect(
        updateTeamMember("sim_member_invited", { permissions: ["merchant:keys:manage"] }),
      ).rejects.toMatchObject({ status: 403, code: "PRIVILEGE_ESCALATION" });
      await expect(
        inviteTeamMember({ email: "esc@example.test", role: "DEVELOPER" }),
      ).rejects.toMatchObject({
        status: 403,
        code: "PRIVILEGE_ESCALATION",
      });
      await expect(
        updateTeamMember("sim_member_staff", { status: "SUSPENDED" }),
      ).rejects.toMatchObject({
        status: 403,
        code: "SELF_MODIFICATION_FORBIDDEN",
      });
    } finally {
      restore();
    }
  });

  it("denies team management to a member without the permission", async () => {
    await signInAs(ACCOUNTS.staff);
    await expect(
      inviteTeamMember({ email: "nope@example.test", role: "VIEWER" }),
    ).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("admin roles and permissions", () => {
  it("lists roles and the admin catalog; edits only non-system roles", async () => {
    await signInAs(ACCOUNTS.admin);
    const roles = await listAdminRoles();
    expect(roles.data.find((role) => role.id === "sim_role_admin")?.is_system).toBe(true);
    const catalog = await getAdminPermissionCatalog();
    expect(catalog.permissions.every((entry) => entry.key.startsWith("admin:"))).toBe(true);

    const updated = await updateAdminRole("sim_role_finance_ops", {
      permissions: ["admin:system:read", "admin:settlements:read"],
    });
    expect(updated.permissions).toEqual(["admin:system:read", "admin:settlements:read"]);
    await expect(
      updateAdminRole("sim_role_admin", { permissions: ["admin:system:read"] }),
    ).rejects.toMatchObject({ status: 403, code: "SYSTEM_ROLE_IMMUTABLE" });
    await expect(
      updateAdminRole("sim_role_finance_ops", { permissions: ["admin:made-up"] }),
    ).rejects.toMatchObject({ status: 422, code: "UNKNOWN_PERMISSION" });
  });

  it("blocks read-only admins and merchants from changing roles", async () => {
    await signInAs(ACCOUNTS.auditor);
    await expect(
      updateAdminRole("sim_role_finance_ops", { permissions: ["admin:system:read"] }),
    ).rejects.toMatchObject({ status: 403 });
    await signInAs(ACCOUNTS.merchant);
    const response = await rawRequest("/v1/admin/roles/sim_role_finance_ops", {
      method: "PATCH",
      body: { permissions: ["admin:system:read"] },
    });
    expect(response.status).toBe(403);
    expect(response.json.code).toBe("FORBIDDEN_AREA");
  });
});

describe("report export workflow", () => {
  const input = {
    report_type: "TRANSACTIONS",
    format: "CSV",
    period_start: "2026-12-01",
    period_end: "2026-12-10",
  };

  it("queues a job and advances it to READY on successive reads", async () => {
    await signInAs(ACCOUNTS.merchant);
    const job = await requestReportExport(input);
    expect(job.status).toBe("QUEUED");
    const statusOf = async () =>
      (await listReports()).data.find((row) => row.id === job.id)?.status;
    expect(await statusOf()).toBe("PROCESSING");
    expect(await statusOf()).toBe("READY");
    expect(JSON.stringify((await listReports()).data)).not.toContain("_ticks");
  });

  it("downloads a READY report as CSV and refuses one that is not ready", async () => {
    await signInAs(ACCOUNTS.merchant);
    const file = await downloadReport("sim_rpt_ready");
    expect(file.filename).toBe("simulated-report-sim_rpt_ready.csv");
    const text = await file.blob.text();
    expect(text.split("\n")[0]).toBe("id,amount,status,created_at,data_mode");
    expect(text).toContain("SIMULATED");
    expect(text).not.toContain("sim_txn_other");
    await expect(downloadReport("sim_rpt_processing")).rejects.toMatchObject({
      status: 409,
      code: "REPORT_NOT_READY",
    });
    await expect(downloadReport("sim_rpt_missing")).rejects.toMatchObject({ status: 404 });
  });

  it("rejects invalid periods before sending", async () => {
    await signInAs(ACCOUNTS.merchant);
    await expect(requestReportExport({ ...input, period_end: "2026-11-01" })).rejects.toThrow();
    await expect(requestReportExport({ ...input, period_end: "2099-01-01" })).rejects.toThrow();
    await expect(
      requestReportExport({ ...input, period_start: "2024-01-01", period_end: "2026-01-01" }),
    ).rejects.toThrow();
    await expect(requestReportExport({ ...input, format: "PDF" })).rejects.toThrow();
  });

  it("lets a staff member read but not export or download", async () => {
    await signInAs(ACCOUNTS.staff);
    const list = await listReports();
    expect(list.data.length).toBeGreaterThan(0);
    await expect(requestReportExport(input)).rejects.toMatchObject({ status: 403 });
    await expect(downloadReport("sim_rpt_ready")).rejects.toMatchObject({ status: 403 });
  });

  it("does not repeat a replayed export request", async () => {
    await signInAs(ACCOUNTS.merchant);
    const before = getStore().reports.length;
    const headers = { "idempotency-key": "rpt-1" };
    const a = await rawRequest("/v1/merchant/reports", { method: "POST", body: input, headers });
    const b = await rawRequest("/v1/merchant/reports", { method: "POST", body: input, headers });
    expect(a.status).toBe(202);
    expect(b.headers.get("idempotent-replay")).toBe("true");
    expect(getStore().reports.length).toBe(before + 1);
  });
});
