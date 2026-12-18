import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ADMIN_ENDPOINTS, MERCHANT_ENDPOINTS } from "@/lib/api/endpoints";
import { resetSimulatedState } from "@/mocks/handlers";
import { testServer } from "@/mocks/test-server";
import { ACCOUNTS, rawRequest, signInAs } from "@/test/helpers";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

beforeAll(() => testServer.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  testServer.resetHandlers();
  resetSimulatedState();
});
afterAll(() => testServer.close());

describe("every dashboard page endpoint has a SIMULATED handler", () => {
  it.each(Object.entries(MERCHANT_ENDPOINTS))("merchant %s -> %s", async (_key, path) => {
    await signInAs(ACCOUNTS.merchant);
    const response = await rawRequest(path);
    expect(response.status, path).toBe(200);
    expect(response.json.data_mode).toBe("SIMULATED");
  });

  it.each(Object.entries(ADMIN_ENDPOINTS))("admin %s -> %s", async (_key, path) => {
    await signInAs(ACCOUNTS.admin);
    const response = await rawRequest(path);
    expect(response.status, path).toBe(200);
    expect(response.json.data_mode).toBe("SIMULATED");
  });

  it("still answers 501 for an unmocked API path instead of reaching a live service", async () => {
    const response = await rawRequest("/v1/not-a-real-endpoint");
    expect(response.status).toBe(501);
    expect(response.json.code).toBe("SIMULATED_ENDPOINT_NOT_MOCKED");
  });
});
