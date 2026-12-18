import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetIdempotencyScopes, idempotentRequest } from "@/lib/api/idempotent-request";
import { getStore, resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { ACCOUNTS, signInAs } from "@/test/helpers";
import { click, typeInto } from "@/test/interact";
import { renderApp } from "@/test/render-app";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
beforeEach(() => resetIdempotencyScopes());
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

const URL_ = "https://api.test/v1/thing";

function record(keys: Array<string | null>, answer: () => Response) {
  testServer.use(
    http.post(URL_, ({ request }) => {
      keys.push(request.headers.get("idempotency-key"));
      return answer();
    }),
  );
}

describe("idempotency key per intent", () => {
  it("replays the same key when the same request is retried after a failure", async () => {
    await signInAs(ACCOUNTS.admin);
    const keys: Array<string | null> = [];
    let calls = 0;
    record(keys, () =>
      ++calls === 1
        ? HttpResponse.json({ code: "X", message: "boom" }, { status: 503 })
        : HttpResponse.json({ ok: true }),
    );
    await expect(
      idempotentRequest("/v1/thing", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({
      status: 503,
    });
    await expect(idempotentRequest("/v1/thing", { method: "POST", body: "{}" })).resolves.toEqual({
      ok: true,
    });
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a fresh key after success and for a different body", async () => {
    await signInAs(ACCOUNTS.admin);
    const keys: Array<string | null> = [];
    record(keys, () => HttpResponse.json({ ok: true }));
    await idempotentRequest("/v1/thing", { method: "POST", body: '{"a":1}' });
    await idempotentRequest("/v1/thing", { method: "POST", body: '{"a":1}' });
    await idempotentRequest("/v1/thing", { method: "POST", body: '{"a":2}' });
    expect(new Set(keys).size).toBe(3);
  });

  it("releases the key after a definitive 4xx so a corrected retry is a new intent", async () => {
    await signInAs(ACCOUNTS.admin);
    const keys: Array<string | null> = [];
    record(keys, () =>
      HttpResponse.json({ code: "VALIDATION_ERROR", message: "no" }, { status: 422 }),
    );
    await expect(
      idempotentRequest("/v1/thing", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({
      status: 422,
    });
    await expect(
      idempotentRequest("/v1/thing", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({
      status: 422,
    });
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("keeps the key across a 429 (retryable) response", async () => {
    await signInAs(ACCOUNTS.admin);
    const keys: Array<string | null> = [];
    record(keys, () => HttpResponse.json({ code: "RATE", message: "slow" }, { status: 429 }));
    await expect(
      idempotentRequest("/v1/thing", { method: "POST", body: "{}" }),
    ).rejects.toBeDefined();
    await expect(
      idempotentRequest("/v1/thing", { method: "POST", body: "{}" }),
    ).rejects.toBeDefined();
    expect(keys[1]).toBe(keys[0]);
  });
});

describe("rotate key grace period input", () => {
  it("does not rotate when the grace field is blank", async () => {
    await signInAs(ACCOUNTS.merchant);
    renderApp("/merchant/api-keys");
    await click(await screen.findByRole("button", { name: "Putar key SIMULATED Server produksi" }));
    const dialog = await screen.findByRole("alertdialog");
    await typeInto(within(dialog).getByLabelText("Masa tenggang key lama (jam)"), "");
    await click(within(dialog).getByRole("button", { name: "Ya, putar key" }));
    await screen.findAllByRole("alert");
    expect(getStore().apiKeys.find((key) => key["id"] === "sim_key_active")?.["status"]).toBe(
      "ACTIVE",
    );
    expect(screen.queryByLabelText("Secret API key (hanya sekali)")).toBeNull();
  });
});
