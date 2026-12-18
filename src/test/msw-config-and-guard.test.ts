import { describe, expect, it } from "vitest";
import { shouldEnableMsw } from "@/mocks/config";
import { findProductionMswModules } from "@/mocks/production-guard";

describe("development-only MSW guards", () => {
  it("requires both development mode and an explicit true flag", () => {
    expect(shouldEnableMsw(true, "true")).toBe(true);
    expect(shouldEnableMsw(false, "true")).toBe(false);
    expect(shouldEnableMsw(true, "false")).toBe(false);
    expect(shouldEnableMsw(true, undefined)).toBe(false);
  });

  it("flags the MSW package and every runtime/fixture module under src/mocks", () => {
    expect(
      findProductionMswModules([
        "/project/src/mocks/browser.ts",
        "/project/src/mocks/handlers.ts",
        "/project/src/mocks/handlers/auth.ts",
        "/project/src/mocks/fixtures.ts",
        "/project/src/mocks/fixtures-domain.ts",
        "/project/src/mocks/state.ts",
        "/project/node_modules/msw/lib/browser/index.mjs",
        "/project/node_modules/@mswjs/interceptors/lib/index.mjs",
        "C:\\project\\src\\mocks\\http.ts",
        "/project/src/mocks/config.ts",
        "/project/src/mocks/production-guard.ts",
        "/project/src/lib/api/client.ts",
      ]),
    ).toEqual([
      "/project/src/mocks/browser.ts",
      "/project/src/mocks/handlers.ts",
      "/project/src/mocks/handlers/auth.ts",
      "/project/src/mocks/fixtures.ts",
      "/project/src/mocks/fixtures-domain.ts",
      "/project/src/mocks/state.ts",
      "/project/node_modules/msw/lib/browser/index.mjs",
      "/project/node_modules/@mswjs/interceptors/lib/index.mjs",
      "C:\\project\\src\\mocks\\http.ts",
    ]);
  });
});
