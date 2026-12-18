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
  vi.restoreAllMocks();
});
afterAll(() => testServer.close());

async function fillForm(start: string, end: string, type = "TRANSACTIONS") {
  await typeInto(await screen.findByLabelText("Jenis laporan"), type);
  await typeInto(screen.getByLabelText("Tanggal mulai"), start);
  await typeInto(screen.getByLabelText("Tanggal akhir"), end);
}

describe("reports UI", () => {
  it("validates the form before sending anything", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/reports");
    const before = getStore().reports.length;
    await click(await screen.findByRole("button", { name: "Buat laporan" }));
    expect(await screen.findByText("Pilih jenis laporan.")).toBeInTheDocument();
    expect(screen.getByText("Tanggal mulai wajib diisi.")).toBeInTheDocument();

    await fillForm("2026-12-10", "2026-12-01");
    await click(screen.getByRole("button", { name: "Buat laporan" }));
    expect(
      await screen.findByText("Tanggal akhir tidak boleh sebelum tanggal mulai."),
    ).toBeInTheDocument();
    expect(getStore().reports.length).toBe(before);
  });

  it("creates a report job and polls it until it can be downloaded", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/reports");
    await fillForm("2026-12-01", "2026-12-10");
    await click(screen.getByRole("button", { name: "Buat laporan" }));

    const id = await waitFor(() => {
      const created = getStore().reports[0]?.["id"];
      expect(created).toMatch(/^sim_rpt_\d+$/);
      return String(created);
    });
    const rowFor = async () => (await screen.findByText(id)).closest("tr") as HTMLElement;
    await waitFor(async () =>
      expect(within(await rowFor()).getByText(/Dalam antrean|Diproses/)).toBeInTheDocument(),
    );
    // The page re-fetches every 3 seconds while a job is QUEUED/PROCESSING; no manual refresh.
    await waitFor(
      async () => expect(within(await rowFor()).getByText("Siap diunduh")).toBeInTheDocument(),
      { timeout: 12_000, interval: 250 },
    );
    expect(
      within(await rowFor()).getByRole("button", { name: `Unduh laporan ${id}` }),
    ).toBeInTheDocument();
  }, 20_000);

  it("downloads a ready report as a file", async () => {
    await signInAs(ACCOUNTS.merchant);
    const createUrl = vi.fn(() => "blob:simulated");
    const revokeUrl = vi.fn();
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });

    renderApp("/merchant/reports");
    await click(await screen.findByRole("button", { name: "Unduh laporan sim_rpt_ready" }));
    await waitFor(() => expect(clicked).toEqual(["simulated-report-sim_rpt_ready.csv"]));
    expect(createUrl).toHaveBeenCalledTimes(1);
    // Revoked shortly after the click, not synchronously (an immediate revoke can cancel it).
    expect(revokeUrl).not.toHaveBeenCalled();
    await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith("blob:simulated"), {
      timeout: 3000,
    });
    // Only finished jobs can be downloaded.
    expect(screen.queryByRole("button", { name: "Unduh laporan sim_rpt_processing" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Unduh laporan sim_rpt_failed" })).toBeNull();
  });

  it("shows a staff member the report list but no export form", async () => {
    await signInAs(ACCOUNTS.staff);
    renderApp("/merchant/reports");
    expect(await screen.findByText("sim_rpt_ready")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buat laporan" })).toBeNull();
    expect(screen.getByText(/tidak memiliki izin membuat ekspor/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Unduh laporan/ })).toBeNull();
  });
});
