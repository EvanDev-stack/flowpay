import { screen, within } from "@testing-library/react";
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

async function rowOf(text: string | RegExp): Promise<HTMLElement> {
  await screen.findByRole("table");
  const table = screen.getByRole("table");
  const node = within(table).getByText(text);
  const tr = node.closest("tr");
  if (!tr) throw new Error(`Baris untuk ${String(text)} tidak ditemukan`);
  return tr;
}

describe("transactions workflow UI", () => {
  it("renders a server list, exposes a CSV export, and opens a detail drawer", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/transactions");
    const detailButtons = await screen.findAllByRole("button", {
      name: /Lihat detail transaksi/,
    });
    expect(detailButtons.length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /Ekspor/ }).length).toBeGreaterThan(0);
    await click(detailButtons[0]!);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("payment links workflow UI", () => {
  it("validates the form and publishes a SIMULATED link with the supplied intent key", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/payment-links");
    await click(await screen.findByRole("button", { name: /Terbitkan tautan/ }));

    await click(await screen.findByRole("button", { name: "Terbitkan" }));
    expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);

    await typeInto(screen.getByLabelText("Nama tautan"), "Tagihan Uji Antarmuka");
    await typeInto(screen.getByLabelText("Jumlah (IDR)"), "250000");
    await click(screen.getByRole("button", { name: "Terbitkan" }));
    await screen.findByText(/diterbitkan \(simulasi\)/);
    expect(getStore().generic["paymentLinks"]?.[0]).toMatchObject({
      name: "Tagihan Uji Antarmuka",
      amount: 250000,
    });
  });

  it("cancels an active link through the detail drawer and confirmation dialog", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/payment-links");
    await click(
      within(await rowOf("SIMULATED Paket Starter")).getByRole("button", { name: "Detail" }),
    );
    await click(await screen.findByRole("button", { name: "Batalkan tautan" }));
    const dialog = await screen.findByRole("alertdialog");
    await click(within(dialog).getByRole("button", { name: "Batalkan tautan" }));
    await screen.findByText(/dibatalkan \(simulasi\)/);
    expect(
      getStore().generic["paymentLinks"]?.find((row) => row["id"] === "sim_link_01")?.["status"],
    ).toBe("CANCELLED");
  });
});

describe("payment requests workflow UI", () => {
  it("creates a request and cancels the seeded pending request", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/payment-requests");
    await click(await screen.findByRole("button", { name: "Buat permintaan" }));
    await typeInto(screen.getByLabelText("Email pelanggan"), "pelanggan.uji@example.invalid");
    await typeInto(screen.getByLabelText("Jumlah (IDR)"), "320000");
    await typeInto(screen.getByLabelText("Deskripsi"), "Tagihan uji antarmuka Stage 2.");
    await click(screen.getByRole("button", { name: "Kirim permintaan" }));
    await screen.findByText(/dikirim \(simulasi\)/);
    expect(getStore().generic["paymentRequests"]?.[0]).toMatchObject({ amount: 320000 });

    await click(within(await rowOf("buyer@example.test")).getByRole("button", { name: "Detail" }));
    await click(await screen.findByRole("button", { name: "Batalkan permintaan" }));
    const dialog = await screen.findByRole("alertdialog");
    await click(within(dialog).getByRole("button", { name: "Batalkan permintaan" }));
    expect((await screen.findAllByText(/dibatalkan \(simulasi\)/)).length).toBeGreaterThan(0);
    expect(
      getStore().generic["paymentRequests"]?.find((row) => row["id"] === "sim_req_01")?.["status"],
    ).toBe("CANCELLED");
  });
});

describe("payment methods read-only catalog UI", () => {
  it("shows method cards and a detail drawer with no create or mutate action", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/payment-methods");
    const detailButtons = await screen.findAllByRole("button", { name: "Lihat detail" });
    await click(detailButtons[0]!);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Terbitkan|Buat|Tambah|Kirim ulang/ })).toBeNull();
  });
});

describe("balance workflow UI", () => {
  it("shows accounts, exposes a ledger export, and opens a ledger detail drawer", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/balance");
    expect(await screen.findByText("Saldo tersedia")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Ekspor CSV/ }).length).toBeGreaterThan(0);
    await click((await screen.findAllByRole("button", { name: "Detail" }))[0]!);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("webhooks workflow UI", () => {
  it("retries a failed event from its detail drawer after confirmation", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/webhooks");
    await click(within(await rowOf("sim_evt_02")).getByRole("button", { name: "Detail" }));
    await click(await screen.findByRole("button", { name: "Kirim ulang event ini" }));
    const dialog = await screen.findByRole("alertdialog");
    await click(within(dialog).getByRole("button", { name: "Kirim ulang" }));
    await screen.findByText(/dijadwalkan ulang \(simulasi\)/);
    expect(
      getStore().generic["webhookEvents"]?.find((row) => row["id"] === "sim_evt_02")?.[
        "delivery_status"
      ],
    ).toBe("SUCCESS");
  });
});

describe("merchant settings UI", () => {
  it("persists the business name through an intent-key mutation", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/settings");
    const nameInput = await screen.findByLabelText("Nama bisnis");
    await typeInto(nameInput, "Toko Uji Antarmuka Stage 2");
    await click(screen.getByRole("button", { name: "Simpan pengaturan" }));
    await screen.findByText("Pengaturan bisnis tersimpan.");
    expect(
      getStore().generic["merchantSettings"]?.find((row) => row["key"] === "business_name")?.[
        "value"
      ],
    ).toBe("Toko Uji Antarmuka Stage 2");
  });
});

describe("admin merchants workflow UI", () => {
  it("suspends the active seeded merchant after confirmation", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/merchants");
    await click(
      within(await rowOf("SIMULATED Toko Nusantara")).getByRole("button", { name: "Tangguhkan" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await click(within(dialog).getByRole("button", { name: "Tangguhkan" }));
    await screen.findByText(/ditangguhkan \(simulasi\)/);
    expect(
      getStore().generic["merchants"]?.find((row) => row["id"] === "sim_merchant_01")?.["status"],
    ).toBe("SUSPENDED");
  });

  it("blocks the read-only auditor with a permission notice and no actions", async () => {
    await signInAs(ACCOUNTS.auditor);
    renderApp("/admin/merchants");
    expect(await screen.findByText("Izin tidak tersedia")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tambah merchant" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tangguhkan" })).toBeNull();
  });
});

describe("admin users workflow UI", () => {
  it("never offers a status action on the currently signed-in account", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/users");
    const ownRow = await rowOf("admin@example.test");
    expect(within(ownRow).queryByRole("button", { name: "Tangguhkan" })).toBeNull();
    await click(within(ownRow).getByRole("button", { name: "Detail" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("security monitoring UI", () => {
  it("acknowledges an open critical event; the auditor sees no action", async () => {
    await signInAs(ACCOUNTS.admin);
    const adminApp = renderApp("/admin/security");
    await click(within(await rowOf("sim_sec_02")).getByRole("button", { name: "Tangani" }));
    const dialog = await screen.findByRole("alertdialog");
    await click(within(dialog).getByRole("button", { name: "Tangani peristiwa" }));
    await screen.findByText(/ditandai ditangani \(simulasi\)/);
    expect(
      getStore().generic["securityEvents"]?.find((row) => row["id"] === "sim_sec_02")?.["status"],
    ).toBe("ACKNOWLEDGED");
    adminApp.unmount();

    await signInAs(ACCOUNTS.auditor);
    renderApp("/admin/security");
    await screen.findAllByRole("button", { name: "Detail" });
    expect(screen.queryByRole("button", { name: "Tangani" })).toBeNull();
  });
});

describe("audit logs and system logs read-only UI", () => {
  it("opens an audit detail drawer and keeps mutation controls absent", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/audit-logs");
    await click(within(await rowOf("merchant.suspend")).getByRole("button", { name: "Detail" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("merchant.suspend")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tambah|Buat|Tangguhkan/ })).toBeNull();
  });

  it("exposes a system-log export and opens a metadata detail drawer", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/system-logs");
    await rowOf("webhook-dispatcher");
    expect(screen.getAllByRole("button", { name: /Ekspor CSV/ }).length).toBeGreaterThan(0);
    await click(within(await rowOf("webhook-dispatcher")).getByRole("button", { name: "Detail" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("webhook-dispatcher")).toBeInTheDocument();
  });
});

describe("system configuration UI", () => {
  it("renders grouped entries with the save action initially gated on a change", async () => {
    await signInAs(ACCOUNTS.admin);
    renderApp("/admin/configuration");
    const input = await screen.findByLabelText(/general.support_email/);
    expect(input).toBeEnabled();
    expect(screen.getByRole("button", { name: "Simpan perubahan" })).toBeDisabled();
  });
});
