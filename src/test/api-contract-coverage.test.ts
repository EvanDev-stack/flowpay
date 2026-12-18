import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ADMIN_PAGES, MERCHANT_PAGES } from "@/config/dashboard-pages";
import {
  ADMIN_ENDPOINTS,
  MERCHANT_ENDPOINTS,
  OPERATIONS,
  type ApiOperation,
  type HttpMethod,
} from "@/lib/api/endpoints";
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

type Spec = { paths: Record<string, Record<string, Record<string, unknown>>> };
const read = (file: string) => parse(readFileSync(join("docs/api", file), "utf8")) as Spec;
const approved = read("openapi.approved.yaml");
const proposed = read("openapi.proposed.yaml");
const deprecated = read("openapi.deprecated.yaml");

/** `{id}` and `{anything}` both normalise to `{}` so parameter naming does not matter. */
const normalise = (path: string) => path.replace(/\{[^}]+\}/g, "{}");
const hasOperation = (spec: Spec, method: string, path: string) =>
  Object.entries(spec.paths).some(
    ([candidate, item]) => normalise(candidate) === normalise(path) && method.toLowerCase() in item,
  );

/** Every call the frontend can make: the registry plus page-derived list/create calls. */
function allFrontendOperations(): Array<{
  name: string;
  method: string;
  path: string;
  status: string;
}> {
  const operations = Object.entries(OPERATIONS).map(([name, value]) => {
    const operation = value as ApiOperation;
    return { name, method: operation.method, path: operation.path, status: operation.status };
  });
  const seen = new Set(operations.map((entry) => `${entry.method} ${entry.path}`));
  const add = (name: string, method: HttpMethod, path: string) => {
    if (seen.has(`${method} ${path}`)) return;
    seen.add(`${method} ${path}`);
    operations.push({ name, method, path, status: "PROPOSED" });
  };
  for (const [area, pages, endpoints] of [
    ["merchant", MERCHANT_PAGES, MERCHANT_ENDPOINTS],
    ["admin", ADMIN_PAGES, ADMIN_ENDPOINTS],
  ] as const) {
    for (const page of pages) {
      const path = (endpoints as Record<string, string>)[page.key];
      if (!path) throw new Error(`No endpoint for ${area}:${page.key}`);
      add(`${area}:${page.key}:read`, "GET", path);
      if (page.createFields?.length) {
        const webhook = area === "merchant" && page.key === "webhooks";
        if (!webhook) add(`${area}:${page.key}:create`, "POST", path);
      }
    }
  }
  return operations;
}

describe("OpenAPI documents", () => {
  it("parse as valid YAML and keep only POST /v1/payments approved", () => {
    expect(Object.keys(approved.paths)).toEqual(["/v1/payments"]);
    expect(
      Object.keys(approved.paths["/v1/payments"] ?? {}).filter((key) => key !== "parameters"),
    ).toEqual(["post"]);
    expect(Object.keys(proposed.paths).length).toBeGreaterThan(40);
  });

  it("never lists an APPROVED operation as PROPOSED, or the reverse", () => {
    for (const entry of allFrontendOperations()) {
      if (entry.status === "APPROVED") {
        expect(hasOperation(approved, entry.method, entry.path), entry.name).toBe(true);
        expect(hasOperation(proposed, entry.method, entry.path), entry.name).toBe(false);
      } else {
        expect(hasOperation(approved, entry.method, entry.path), entry.name).toBe(false);
      }
    }
  });

  it("keeps the canonical operation registry in exact sync with all OpenAPI statuses", () => {
    const entries = Object.entries(OPERATIONS).map(([name, operation]) => ({
      name,
      method: operation.method,
      path: operation.path,
      status: operation.status,
    }));
    const specEntries = [
      ...Object.entries(approved.paths).flatMap(([path, item]) =>
        Object.keys(item)
          .filter((method) => ["get", "post", "put", "patch", "delete"].includes(method))
          .map((method) => `APPROVED ${method.toUpperCase()} ${path}`),
      ),
      ...Object.entries(proposed.paths).flatMap(([path, item]) =>
        Object.keys(item)
          .filter((method) => ["get", "post", "put", "patch", "delete"].includes(method))
          .map((method) => `PROPOSED ${method.toUpperCase()} ${path}`),
      ),
      ...Object.entries(deprecated.paths).flatMap(([path, item]) =>
        Object.keys(item)
          .filter((method) => ["get", "post", "put", "patch", "delete"].includes(method))
          .map((method) => `DEPRECATED ${method.toUpperCase()} ${path}`),
      ),
    ].sort();
    const registryEntries = entries
      .map((entry) => `${entry.status} ${entry.method} ${entry.path}`)
      .sort();

    expect(entries).toHaveLength(89);
    expect(registryEntries).toEqual(specEntries);
  });

  it("documents every endpoint the frontend calls", () => {
    const missing = allFrontendOperations()
      .filter(
        (entry) =>
          !hasOperation(
            entry.status === "APPROVED" ? approved : proposed,
            entry.method,
            entry.path,
          ),
      )
      .map((entry) => `${entry.method} ${entry.path} (${entry.name})`);
    expect(missing).toEqual([]);
  });

  it("documents the contact form, the settlement filter and the event stream", () => {
    expect(hasOperation(proposed, "POST", "/v1/contact")).toBe(true);
    expect(hasOperation(proposed, "GET", "/v1/events/stream")).toBe(true);
    const settlements = proposed.paths["/v1/merchant/settlements"]?.["get"] as {
      parameters: Array<{ $ref: string }>;
    };
    expect(settlements.parameters.map((entry) => entry.$ref)).toContain(
      "#/components/parameters/ReconciliationStatus",
    );
  });

  it("requires Idempotency-Key on every financial and secret-bearing mutation", () => {
    const mustHaveKey: Array<[string, string]> = [
      ["POST", "/v1/merchant/api-keys"],
      ["POST", "/v1/merchant/api-keys/{id}/revoke"],
      ["POST", "/v1/merchant/api-keys/{id}/rotate"],
      ["POST", "/v1/merchant/withdrawals"],
      ["POST", "/v1/merchant/reports"],
      ["POST", "/v1/admin/withdrawals/{id}/approve"],
      ["POST", "/v1/admin/withdrawals/{id}/reject"],
      ["POST", "/v1/admin/settlements/{id}/reconcile"],
      ["POST", "/v1/admin/settlements/{id}/resolve"],
      // Stage 2 financial/business-state mutations: one Idempotency-Key per user intent.
      ["POST", "/v1/payment-links/{id}/cancel"],
      ["POST", "/v1/payment-requests/{id}/cancel"],
      ["POST", "/v1/merchant/webhook-events/{id}/retry"],
      ["POST", "/v1/admin/merchants/{id}/suspend"],
      ["POST", "/v1/admin/merchants/{id}/activate"],
      ["POST", "/v1/admin/security-events/{id}/acknowledge"],
    ];
    for (const [method, path] of mustHaveKey) {
      const item = Object.entries(proposed.paths).find(
        ([key]) => normalise(key) === normalise(path),
      )?.[1];
      const parameters = (item?.[method.toLowerCase()]?.["parameters"] ?? []) as Array<{
        $ref?: string;
      }>;
      expect(
        parameters.some((entry) => entry.$ref === "#/components/parameters/IdempotencyKey"),
        `${method} ${path}`,
      ).toBe(true);
    }
  });

  it("resolves every internal $ref", () => {
    const text = readFileSync("docs/api/openapi.proposed.yaml", "utf8");
    const document = parse(text) as { components: Record<string, Record<string, unknown>> };
    const unresolved = [...text.matchAll(/#\/components\/(\w+)\/(\w+)/g)]
      .map((match) => [match[1] ?? "", match[2] ?? ""] as const)
      .filter(([kind, name]) => !document.components[kind]?.[name]);
    expect(unresolved).toEqual([]);
  });
});

describe("no hardcoded API paths", () => {
  function sourceFiles(directory: string): string[] {
    return readdirSync(directory).flatMap((entry) => {
      const full = join(directory, entry);
      if (statSync(full).isDirectory()) return sourceFiles(full);
      return /\.(ts|tsx)$/.test(entry) ? [full] : [];
    });
  }

  it("keeps /v1/ literals inside the endpoint registry, mocks and tests only", () => {
    const offenders = sourceFiles("src")
      .map((file) => relative(".", file))
      .filter(
        (file) =>
          !file.startsWith("src/mocks/") &&
          !file.startsWith("src/test/") &&
          file !== "src/lib/api/endpoints.ts" &&
          file !== "src/routeTree.gen.ts",
      )
      .filter((file) => /["'`]\/v1\//.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("every frontend operation has a SIMULATED handler", () => {
  it("never reaches the 501 catch-all for a registered operation", async () => {
    await signInAs(ACCOUNTS.admin);
    const unmocked: string[] = [];
    for (const entry of allFrontendOperations()) {
      if (entry.name === "eventStream") continue; // streamed separately (see realtime tests)
      const path = entry.path.replace(/\{[^}]+\}/g, "sim_probe");
      const response = await rawRequest(path, {
        method: entry.method,
        headers: { "idempotency-key": "probe" },
        ...(entry.method === "GET" || entry.method === "DELETE" ? {} : { body: {} }),
      });
      if (response.status === 501) unmocked.push(`${entry.method} ${entry.path}`);
    }
    expect(unmocked).toEqual([]);
  });
});
