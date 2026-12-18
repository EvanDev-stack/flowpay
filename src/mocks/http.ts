import { HttpResponse } from "msw";
import { findAccount, getStore } from "@/mocks/state";
import type { Row, SimAccount } from "@/mocks/fixtures";

export const SIMULATED_HEADERS = { "X-Data-Mode": "SIMULATED" } as const;
export const SIMULATED_CSRF_TOKEN = "SIMULATED-CSRF-TOKEN";

export function simulatedJson(body: Record<string, unknown>, status = 200) {
  return new HttpResponse(JSON.stringify({ ...body, data_mode: "SIMULATED" }), {
    status,
    headers: { ...SIMULATED_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });
}

export function simulatedError(
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
) {
  return simulatedJson({ code, message, request_id: "sim_req_000", ...extra }, status);
}

export function noContent(extraHeaders: Record<string, string> = {}) {
  return new HttpResponse(null, {
    status: 204,
    headers: { ...SIMULATED_HEADERS, ...extraHeaders },
  });
}

export type Guard = {
  /** Which dashboard area the caller must belong to. */
  area?: "merchant" | "admin";
  /** The caller needs at least one of these permission keys (checked against the session). */
  anyOf?: readonly string[];
  /** Unsafe methods require the CSRF header. Defaults to true for non-GET requests. */
  csrf?: boolean;
  /** Public endpoints (contact) skip authentication. */
  public?: boolean;
};

export type GuardOutcome =
  { ok: true; account: SimAccount | null } | { ok: false; response: Response };

/**
 * Simulates the backend's authoritative checks: CSRF -> authentication -> area -> permission.
 * The UI hiding a button is never the only protection; these 401/403 responses prove it.
 */
export function guard(request: Request, options: Guard = {}): GuardOutcome {
  const unsafe = !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());
  const needsCsrf = options.csrf ?? unsafe;
  if (needsCsrf && request.headers.get("x-csrf-token") !== SIMULATED_CSRF_TOKEN) {
    return {
      ok: false,
      response: simulatedError(403, "CSRF_INVALID", "SIMULATED CSRF token is invalid."),
    };
  }
  if (options.public) return { ok: true, account: null };

  const account = findAccount(getStore().currentUserId);
  if (!account) {
    return {
      ok: false,
      response: simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      ),
    };
  }
  if (options.area && account.role !== options.area) {
    return {
      ok: false,
      response: simulatedError(
        403,
        "FORBIDDEN_AREA",
        "SIMULATED account role cannot use this area.",
      ),
    };
  }
  if (
    options.anyOf &&
    !options.anyOf.some((permission) => account.permissions.includes(permission))
  ) {
    return {
      ok: false,
      response: simulatedError(
        403,
        "FORBIDDEN",
        "SIMULATED account lacks the required permission.",
      ),
    };
  }
  return { ok: true, account };
}

export function paginate(rows: Row[], url: URL) {
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("page_size")) || 10));
  const start = (page - 1) * pageSize;
  return {
    data: rows.slice(start, start + pageSize),
    meta: {
      page,
      page_size: pageSize,
      total: rows.length,
      total_pages: Math.ceil(rows.length / pageSize),
    },
  };
}

export function applyFilters(rows: Row[], url: URL): Row[] {
  const status = url.searchParams.get("status");
  const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();
  return rows.filter((row) => {
    const reconciliation = url.searchParams.get("reconciliation_status");
    const matchesReconciliation =
      !reconciliation || row["reconciliation_status"] === reconciliation;
    const matchesStatus =
      (!status || row["status"] === status || row["delivery_status"] === status) &&
      matchesReconciliation;
    const matchesSearch =
      !search ||
      Object.values(row)
        .filter((value) => ["string", "number"].includes(typeof value))
        .join(" ")
        .toLowerCase()
        .includes(search);
    return matchesStatus && matchesSearch;
  });
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

/** Strips internal-only keys before a row is shown to a merchant. */
export function omitKeys(row: Row, keys: readonly string[]): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));
}

/** Fixed clock for deterministic simulated timestamps. */
export const SIM_NOW = "2026-12-12T05:00:00.000Z";

export type SimResult = { status: number; body: Record<string, unknown> };

export function failure(status: number, code: string, message: string): SimResult {
  return { status, body: { code, message, request_id: "sim_req_000" } };
}

/**
 * Simulates `Idempotency-Key` semantics for financial/secret-bearing mutations: the key is
 * required, a successful result is remembered, and a replay returns the stored outcome without
 * repeating the effect. `redactReplay` lets secret-bearing responses drop the secret on replay.
 */
export function runIdempotent(
  request: Request,
  accountId: string,
  build: () => SimResult,
  redactReplay?: (body: Record<string, unknown>) => Record<string, unknown>,
): Response {
  const key = request.headers.get("idempotency-key");
  if (!key) {
    return simulatedError(400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required.");
  }
  const cacheKey = `${accountId}|${request.method}|${new URL(request.url).pathname}|${key}`;
  const cache = getStore().idempotent;
  const cached = cache.get(cacheKey);
  if (cached) {
    const body = redactReplay ? redactReplay(cached.body) : cached.body;
    const response = simulatedJson(body, cached.status);
    response.headers.set("Idempotent-Replay", "true");
    return response;
  }
  const result = build();
  if (result.status < 400) cache.set(cacheKey, structuredClone(result));
  return simulatedJson(result.body, result.status);
}
