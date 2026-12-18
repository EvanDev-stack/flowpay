import { screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { createApiKey, listApiKeys, revokeApiKey, rotateApiKey } from "@/services/api-keys";
import { endDashboardSession } from "@/services/auth";
import { ACCOUNTS, rawRequest, signInAs } from "@/test/helpers";
import { click, pressEscape, typeInto } from "@/test/interact";
import { renderApp } from "@/test/render-app";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

const SECRET_PATTERN = /np_sim_live_\d+_SIMULATED_ONLY_NOT_A_REAL_SECRET/;

describe("API key service contract (SIMULATED backend)", () => {
  it("returns the secret once on create and never again from list calls", async () => {
    await signInAs(ACCOUNTS.merchant);
    const created = await createApiKey({ name: "Server staging" });
    expect(created.secret).toMatch(SECRET_PATTERN);
    expect(created.key_prefix).toMatch(/^np_sim_live_/);

    const listed = await listApiKeys();
    const found = listed.data.find((key) => key.id === created.id);
    expect(found).toBeDefined();
    expect(JSON.stringify(listed)).not.toMatch(SECRET_PATTERN);
    expect(found).not.toHaveProperty("secret");
    // The simulated server keeps only the prefix, like a backend that stores a hash.
    expect(JSON.stringify(getStore().apiKeys)).not.toMatch(SECRET_PATTERN);
  });

  it("replays an idempotent create without repeating the effect or the secret", async () => {
    await signInAs(ACCOUNTS.merchant);
    const headers = { "idempotency-key": "same-key-123" };
    const first = await rawRequest("/v1/merchant/api-keys", {
      method: "POST",
      body: { name: "Idem key" },
      headers,
    });
    const replay = await rawRequest("/v1/merchant/api-keys", {
      method: "POST",
      body: { name: "Idem key" },
      headers,
    });
    expect(first.status).toBe(201);
    expect(first.json.data.secret).toMatch(SECRET_PATTERN);
    expect(replay.status).toBe(201);
    expect(replay.headers.get("idempotent-replay")).toBe("true");
    expect(replay.json.data.id).toBe(first.json.data.id);
    expect(replay.json.data.secret).toBeUndefined();
    expect(getStore().apiKeys.filter((key) => key["name"] === "Idem key")).toHaveLength(1);
  });

  it("requires an Idempotency-Key and a valid name", async () => {
    await signInAs(ACCOUNTS.merchant);
    expect(
      (await rawRequest("/v1/merchant/api-keys", { method: "POST", body: { name: "No key" } })).json
        .code,
    ).toBe("IDEMPOTENCY_KEY_REQUIRED");
    const bad = await rawRequest("/v1/merchant/api-keys", {
      method: "POST",
      body: { name: "x" },
      headers: { "idempotency-key": "k1" },
    });
    expect(bad.status).toBe(422);
    await expect(createApiKey({ name: "x" })).rejects.toThrow();
  });

  it("revokes a key, and a second revoke is a conflict", async () => {
    await signInAs(ACCOUNTS.merchant);
    const revoked = await revokeApiKey("sim_key_active");
    expect(revoked.status).toBe("REVOKED");
    await expect(revokeApiKey("sim_key_active")).rejects.toMatchObject({
      status: 409,
      code: "ALREADY_REVOKED",
    });
  });

  it("rotates with a grace period: new secret, old key EXPIRING; zero grace revokes immediately", async () => {
    await signInAs(ACCOUNTS.merchant);
    const rotated = await rotateApiKey("sim_key_active", { grace_period_hours: 24 });
    expect(rotated.data.secret).toMatch(SECRET_PATTERN);
    expect(rotated.data.status).toBe("ACTIVE");
    expect(rotated.previous_key).toMatchObject({ id: "sim_key_active", status: "EXPIRING" });
    expect(rotated.previous_key.expires_at).toBeTruthy();
    await expect(rotateApiKey("sim_key_active", { grace_period_hours: 24 })).rejects.toMatchObject({
      status: 409,
      code: "KEY_NOT_ACTIVE",
    });

    const immediate = await rotateApiKey(rotated.data.id, { grace_period_hours: 0 });
    expect(immediate.previous_key.status).toBe("REVOKED");
    await expect(rotateApiKey("sim_key_active", { grace_period_hours: 999 })).rejects.toThrow();
  });

  it("does not let one merchant touch another merchant's key (404, not 403)", async () => {
    await signInAs(ACCOUNTS.merchant);
    await expect(revokeApiKey("sim_key_other_merchant")).rejects.toMatchObject({ status: 404 });
    expect(
      getStore().apiKeys.find((key) => key["id"] === "sim_key_other_merchant")?.["status"],
    ).toBe("ACTIVE");
    const listed = await listApiKeys();
    expect(listed.data.map((key) => key.id)).not.toContain("sim_key_other_merchant");
  });

  it("enforces permissions on the backend for staff and admins", async () => {
    await signInAs(ACCOUNTS.staff);
    await expect(createApiKey({ name: "Staff key" })).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
    await expect(revokeApiKey("sim_key_active")).rejects.toMatchObject({ status: 403 });
    await endDashboardSession();
    await signInAs(ACCOUNTS.admin);
    await expect(listApiKeys()).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_AREA" });
  });
});

describe("API keys page (UI)", () => {
  it("lists keys by prefix only and hides management for read-only roles", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    expect(await screen.findByText("SIMULATED Server produksi")).toBeInTheDocument();
    expect(screen.getByText("np_sim_live_a1b2…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buat API key" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cabut key SIMULATED Server produksi" }),
    ).toBeInTheDocument();
    // A revoked key offers no actions.
    expect(screen.queryByRole("button", { name: "Cabut key SIMULATED Kunci lama" })).toBeNull();
  });

  it("shows a permission notice and no controls to a user without key permissions", async () => {
    await signInAs(ACCOUNTS.staff);
    renderApp("/merchant/api-keys");
    expect(await screen.findByText("Izin tidak tersedia")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buat API key" })).toBeNull();
  });

  it("shows the new secret once, forces acknowledgement, then removes it everywhere", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    await click(await screen.findByRole("button", { name: "Buat API key" }));
    await typeInto(screen.getByLabelText("Nama key"), "Server staging");
    await click(screen.getByRole("button", { name: "Buat key" }));

    const secretField = await screen.findByLabelText("Secret API key (hanya sekali)");
    const secret = (secretField as HTMLInputElement).value;
    expect(secret).toMatch(SECRET_PATTERN);

    const done = screen.getByRole("button", { name: "Selesai" });
    expect(done).toBeDisabled();
    await pressEscape();
    expect(screen.getByLabelText("Secret API key (hanya sekali)")).toBeInTheDocument();

    await click(screen.getByLabelText(/Saya sudah menyimpan secret/));
    expect(done).toBeEnabled();
    await click(done);

    await waitFor(() =>
      expect(screen.queryByLabelText("Secret API key (hanya sekali)")).toBeNull(),
    );
    expect(document.body.textContent).not.toContain(secret);
    expect(await screen.findByText("Server staging")).toBeInTheDocument();
    expect(JSON.stringify({ ...localStorage })).not.toContain("SIMULATED_ONLY");
    expect(JSON.stringify({ ...sessionStorage })).not.toContain("SIMULATED_ONLY");
  });

  it("validates the key name before calling the backend", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    await click(await screen.findByRole("button", { name: "Buat API key" }));
    await typeInto(screen.getByLabelText("Nama key"), "ab");
    await click(screen.getByRole("button", { name: "Buat key" }));
    expect(await screen.findByText("Nama minimal 3 karakter.")).toBeInTheDocument();
    expect(
      getStore().apiKeys.filter((key) => key["merchant_id"] === "sim_merchant_01"),
    ).toHaveLength(2);
  });

  it("revokes a key after explicit confirmation", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    await click(await screen.findByRole("button", { name: "Cabut key SIMULATED Server produksi" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(getStore().apiKeys.find((key) => key["id"] === "sim_key_active")?.["status"]).toBe(
      "ACTIVE",
    );
    await click(within(dialog).getByRole("button", { name: "Ya, cabut key" }));
    await waitFor(() =>
      expect(getStore().apiKeys.find((key) => key["id"] === "sim_key_active")?.["status"]).toBe(
        "REVOKED",
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Cabut key SIMULATED Server produksi" }),
      ).toBeNull(),
    );
  });

  it("rotates a key, reveals the new secret once and marks the old key as expiring", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    await click(await screen.findByRole("button", { name: "Putar key SIMULATED Server produksi" }));
    const dialog = await screen.findByRole("alertdialog");
    await click(within(dialog).getByRole("button", { name: "Ya, putar key" }));

    const secretField = await screen.findByLabelText("Secret API key (hanya sekali)");
    expect((secretField as HTMLInputElement).value).toMatch(SECRET_PATTERN);
    await click(screen.getByLabelText(/Saya sudah menyimpan secret/));
    await click(screen.getByRole("button", { name: "Selesai" }));
    expect(await screen.findByText("Segera kedaluwarsa")).toBeInTheDocument();
    expect(getStore().apiKeys.find((key) => key["id"] === "sim_key_active")?.["status"]).toBe(
      "EXPIRING",
    );
  });

  it("surfaces a backend refusal instead of pretending the action worked", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    await click(await screen.findByRole("button", { name: "Cabut key SIMULATED Server produksi" }));
    // Another operator revokes it first, so the backend answers 409 to our request.
    getStore().apiKeys.find((key) => key["id"] === "sim_key_active")!["status"] = "REVOKED";
    await click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Ya, cabut key" }),
    );
    expect(await screen.findByText("Key sudah dicabut.")).toBeInTheDocument();
  });
});
