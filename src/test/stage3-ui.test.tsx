import { screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { ACCOUNTS, signInAs } from "@/test/helpers";
import { click, typeInto } from "@/test/interact";
import { renderApp } from "@/test/render-app";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

const settlement = (id: string) => getStore().settlements.find((row) => row["id"] === id);
const provider = (id: string) => getStore().providers.find((row) => row["id"] === id);
const member = (id: string) => getStore().team.find((row) => row["id"] === id);
const role = (id: string) => getStore().roles.find((row) => row["id"] === id);

describe("settlements UI", () => {
  it("lets an admin reconcile a pending settlement from the detail sheet", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/settlements");
    await click(await screen.findByRole("button", { name: "Lihat settlement sim_stl_002" }));
    await click(await screen.findByRole("button", { name: "Jalankan rekonsiliasi" }));
    await waitFor(() =>
      expect(settlement("sim_stl_002")?.["reconciliation_status"]).toBe("MATCHED"),
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Jalankan rekonsiliasi" })).toBeNull(),
    );
  });

  it("shows the backend's difference and requires a note to resolve a discrepancy", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/settlements");
    await click(await screen.findByRole("button", { name: "Lihat settlement sim_stl_003" }));
    const recon = await screen.findByRole("region", { name: "Rekonsiliasi" });
    expect(within(recon).getByText(/25\.000/)).toBeInTheDocument();

    await click(screen.getByRole("button", { name: "Tandai selisih diselesaikan" }));
    expect(settlement("sim_stl_003")?.["reconciliation_status"]).toBe("DISCREPANCY");
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);

    await typeInto(
      screen.getByLabelText("Catatan penyelesaian selisih"),
      "Selisih biaya provider sudah diverifikasi.",
    );
    await click(screen.getByRole("button", { name: "Tandai selisih diselesaikan" }));
    await waitFor(() =>
      expect(settlement("sim_stl_003")?.["reconciliation_status"]).toBe("RESOLVED"),
    );
  });

  it("gives a read-only auditor the detail but no workflow buttons", async () => {
    await signInAs(ACCOUNTS.auditor);
    renderApp("/admin/settlements");
    await click(await screen.findByRole("button", { name: "Lihat settlement sim_stl_003" }));
    await screen.findByRole("region", { name: "Rekonsiliasi" });
    expect(screen.queryByRole("button", { name: "Tandai selisih diselesaikan" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ulangi rekonsiliasi" })).toBeNull();
  });

  it("shows a merchant only its own settlements, with no admin actions", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/settlements");
    await click(await screen.findByRole("button", { name: "Lihat settlement sim_stl_002" }));
    await screen.findByRole("region", { name: "Rekonsiliasi" });
    expect(screen.queryByRole("button", { name: "Jalankan rekonsiliasi" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lihat settlement sim_stl_004" })).toBeNull();
  });
});

describe("providers UI", () => {
  it("toggles a provider and validates the routing weight", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/providers");
    const input = await screen.findByLabelText("Bobot SIMULATED Provider A");
    await typeInto(input, "150");
    await click(screen.getByRole("button", { name: "Simpan bobot SIMULATED Provider A" }));
    expect(await screen.findByText("Bobot maksimal 100.")).toBeInTheDocument();
    expect(provider("sim_prov_xendit")?.["routing_weight"]).toBe(70);

    await typeInto(input, "55");
    await click(screen.getByRole("button", { name: "Simpan bobot SIMULATED Provider A" }));
    await waitFor(() => expect(provider("sim_prov_xendit")?.["routing_weight"]).toBe(55));

    await click(screen.getByRole("button", { name: "Nonaktifkan SIMULATED Provider B" }));
    await waitFor(() => expect(provider("sim_prov_midtrans")?.["status"]).toBe("INACTIVE"));
  });

  it("surfaces the backend's refusal to deactivate the last active provider", async () => {
    await signInAs(ACCOUNTS.merchant);
    getStore().providers.find((row) => row["id"] === "sim_prov_midtrans")!["status"] = "INACTIVE";
    renderApp("/merchant/providers");
    await click(await screen.findByRole("button", { name: "Nonaktifkan SIMULATED Provider A" }));
    expect(await screen.findByText("Minimal satu provider harus tetap aktif.")).toBeInTheDocument();
    expect(provider("sim_prov_xendit")?.["status"]).toBe("ACTIVE");
  });

  it("warns when no provider is active", async () => {
    await signInAs(ACCOUNTS.merchant);
    for (const id of ["sim_prov_xendit", "sim_prov_midtrans"]) provider(id)!["status"] = "INACTIVE";
    renderApp("/merchant/providers");
    expect(await screen.findByText(/Tidak ada provider aktif/)).toBeInTheDocument();
  });

  it("lets an admin toggle status only, and a read-only admin nothing", async () => {
    await signInAs(ACCOUNTS.admin);
    const first = renderApp("/admin/providers");
    await screen.findAllByRole("button", { name: /^Nonaktifkan/ });
    expect(screen.queryByLabelText(/^Bobot/)).toBeNull();
    await click(screen.getAllByRole("button", { name: "Nonaktifkan SIMULATED Provider A" })[0]!);
    await waitFor(() => expect(provider("sim_prov_xendit")?.["status"]).toBe("INACTIVE"));
    first.unmount();

    await signInAs(ACCOUNTS.auditor);
    renderApp("/admin/providers");
    await screen.findAllByText("SIMULATED Provider A");
    expect(screen.queryByRole("button", { name: /^(Nonaktifkan|Aktifkan)/ })).toBeNull();
    expect(screen.getByText(/hanya dapat melihat provider/)).toBeInTheDocument();
  });
});

describe("team UI", () => {
  it("validates and sends an invitation", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/team");
    await click(await screen.findByRole("button", { name: /Undang anggota/ }));
    await click(await screen.findByRole("button", { name: "Kirim undangan" }));
    expect(await screen.findByText("Masukkan email yang valid.")).toBeInTheDocument();
    expect(getStore().team.some((row) => row["email"] === "baru@example.test")).toBe(false);

    await typeInto(screen.getByLabelText("Email"), "baru@example.test");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Keuangan" })).toBeInTheDocument(),
    );
    await typeInto(screen.getByLabelText("Peran"), "FINANCE");
    await click(screen.getByRole("button", { name: "Kirim undangan" }));
    await waitFor(() =>
      expect(getStore().team.find((row) => row["email"] === "baru@example.test")).toMatchObject({
        status: "INVITED",
        role: "FINANCE",
      }),
    );
  });

  it("suspends a member and protects the owner", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/team");
    await click(await screen.findByRole("button", { name: "Tangguhkan staff@example.test" }));
    await waitFor(() => expect(member("sim_member_staff")?.["status"]).toBe("SUSPENDED"));
    expect(screen.queryByRole("button", { name: "Hapus merchant@example.test" })).toBeNull();
    expect(screen.getByText("Dilindungi")).toBeInTheDocument();
  });

  it("asks for confirmation before removing a member", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/team");
    await click(await screen.findByRole("button", { name: "Hapus staff@example.test" }));
    expect(member("sim_member_staff")).toBeDefined();
    await click(await screen.findByRole("button", { name: "Hapus anggota" }));
    await waitFor(() => expect(member("sim_member_staff")).toBeUndefined());
  });

  it("edits a member's permissions through the grouped matrix", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/team");
    await click(await screen.findByRole("button", { name: "Ubah staff@example.test" }));
    const boxes = await screen.findAllByRole("checkbox");
    expect(boxes.length).toBeGreaterThan(3);
    const reports = screen.getByRole("checkbox", { name: /Ekspor laporan/ });
    expect(reports).not.toBeChecked();
    await click(reports);
    await click(screen.getByRole("button", { name: "Simpan perubahan" }));
    await waitFor(() =>
      expect(member("sim_member_staff")?.["permissions"]).toContain("merchant:reports:export"),
    );
  });

  it("denies the team page to a member without team permission", async () => {
    await signInAs(ACCOUNTS.staff);
    renderApp("/merchant/team");
    expect(await screen.findByText(/akses/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Undang anggota/ })).toBeNull();
  });
});

describe("admin roles UI", () => {
  it("shows system roles as locked and saves changes to an editable role", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/roles");
    const system = await screen.findByRole("region", { name: "Peran Platform admin" });
    expect(within(system).getByText(/tidak dapat diubah/)).toBeInTheDocument();
    for (const box of within(system).getAllByRole("checkbox")) expect(box).toBeDisabled();
    expect(within(system).queryByRole("button", { name: /Simpan izin/ })).toBeNull();

    const editable = screen.getByRole("region", { name: "Peran Finance operations" });
    const save = within(editable).getByRole("button", { name: "Simpan izin Finance operations" });
    expect(save).toBeDisabled();
    const boxes = within(editable).getAllByRole("checkbox");
    const unchecked = boxes.find((box) => box.getAttribute("aria-checked") === "false")!;
    await click(unchecked);
    await click(save);
    await waitFor(() =>
      expect((role("sim_role_finance_ops")?.["permissions"] as string[]).length).toBe(5),
    );
  });

  it("is read-only for an auditor", async () => {
    await signInAs(ACCOUNTS.auditor);
    renderApp("/admin/roles");
    const editable = await screen.findByRole("region", { name: "Peran Finance operations" });
    for (const box of within(editable).getAllByRole("checkbox")) expect(box).toBeDisabled();
    expect(within(editable).queryByRole("button", { name: /Simpan izin/ })).toBeNull();
  });
});
