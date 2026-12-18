import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const outputRoot = [".output", "dist"].find((candidate) => existsSync(candidate));

async function collectFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      return entry.isDirectory() ? collectFiles(entryPath) : [entryPath];
    }),
  );
  return nested.flat();
}

/** Anything that proves the MSW runtime, simulated accounts, secrets or fixtures were bundled. */
export const FORBIDDEN_IN_PRODUCTION = new RegExp(
  [
    String.raw`setupWorker\s*\(`,
    "msw/browser",
    "@mswjs",
    "mockServiceWorker\\.js",
    "SIMULATED-CSRF-TOKEN",
    "SIMULATED_ENDPOINT_NOT_MOCKED",
    "Simulated-Pass-2026",
    "example\\.test",
    "np_sim_live_",
    "SIMULATED_ONLY_NOT_A_REAL_SECRET",
    "sim_txn_",
    "sim_stl_\\d",
    "sim_wd_\\d",
    "sim_prov_",
    "sim_member_",
    "sim_role_",
    "sim_merchant_\\d",
  ].join("|"),
  "i",
);

describe("production bundle exclusion", () => {
  it("scanner matches each kind of leak (positive control)", () => {
    for (const leak of [
      "setupWorker(",
      "msw/browser",
      "SIMULATED-CSRF-TOKEN",
      "Simulated-Pass-2026!",
      "admin@example.test",
      "np_sim_live_001_SIMULATED_ONLY_NOT_A_REAL_SECRET",
      "sim_txn_pending",
      "sim_stl_003",
      "sim_wd_002",
    ]) {
      expect(FORBIDDEN_IN_PRODUCTION.test(leak), leak).toBe(true);
    }
    expect(FORBIDDEN_IN_PRODUCTION.test("const x = createRouter()")).toBe(false);
  });

  it.skipIf(!outputRoot)(
    "contains no MSW runtime or simulated fixtures after a production build",
    async () => {
      const files = await collectFiles(outputRoot ?? ".output");
      const codeFiles = files.filter((file) => /\.(?:mjs|js|cjs|html|json)$/.test(file));
      const source = (await Promise.all(codeFiles.map((file) => readFile(file, "utf8")))).join(
        "\n",
      );

      expect(source.match(FORBIDDEN_IN_PRODUCTION)?.[0]).toBeUndefined();
    },
  );
});
