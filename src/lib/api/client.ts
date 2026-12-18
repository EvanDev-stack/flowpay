import { getApiBaseUrl } from "@/lib/env";
import { ApiError, type ApiErrorPayload } from "@/lib/api/errors";
import { AUTH_ENDPOINTS } from "@/lib/api/endpoints";

type ApiRequestOptions = Omit<RequestInit, "credentials"> & {
  csrf?: boolean;
};

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("csrf_token="));
  return entry ? decodeURIComponent(entry.slice("csrf_token=".length)) : null;
}

async function obtainCsrfToken(baseUrl: string): Promise<string> {
  const existing = readCsrfCookie();
  if (existing) return existing;

  const response = await fetch(`${baseUrl}${AUTH_ENDPOINTS.csrf}`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json", "X-Request-ID": createRequestId() },
  });
  if (!response.ok) {
    throw await toApiError(response, "Gagal menyiapkan perlindungan sesi.");
  }
  const body: unknown = await response.json();
  if (typeof body !== "object" || body === null || !("csrf_token" in body)) {
    throw new Error("Respons perlindungan sesi tidak sesuai kontrak yang diusulkan.");
  }
  const token = (body as { csrf_token?: unknown }).csrf_token;
  if (typeof token !== "string" || token.length === 0) {
    throw new Error("Token perlindungan sesi tidak tersedia.");
  }
  return token;
}

async function toApiError(response: Response, fallback: string): Promise<ApiError> {
  let payload: ApiErrorPayload = {};
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null) {
      const candidate = body as ApiErrorPayload;
      payload = {
        ...(typeof candidate.code === "string" && { code: candidate.code }),
        ...(typeof candidate.message === "string" && { message: candidate.message }),
        ...(typeof candidate.request_id === "string" && { request_id: candidate.request_id }),
      };
    }
  } catch {
    // Keep the HTTP status and fallback message when the server has no JSON error body.
  }
  return new ApiError(response.status, payload, fallback);
}

function createRequestId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `req-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  // One ID per HTTP attempt. Idempotency-Key, when present, links retries of one mutation intent.
  if (!headers.has("X-Request-ID")) headers.set("X-Request-ID", createRequestId());
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const isUnsafeMethod = !["GET", "HEAD", "OPTIONS"].includes(method);
  const shouldUseCsrf = options.csrf ?? isUnsafeMethod;
  if (shouldUseCsrf) {
    headers.set("X-CSRF-Token", await obtainCsrfToken(baseUrl));
  }

  const { csrf: _csrf, ...requestOptions } = options;
  const response = await fetch(`${baseUrl}${path}`, {
    ...requestOptions,
    method,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    throw await toApiError(response, "Permintaan ke layanan pembayaran gagal.");
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function buildQueryString(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && String(value).trim() !== "") params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** GET a file (e.g. a report export) with the session cookie; returns the blob and its filename. */
export async function apiDownload(path: string): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: "GET",
    credentials: "include",
    headers: { "X-Request-ID": createRequestId() },
  });
  if (!response.ok) throw await toApiError(response, "Unduhan gagal.");
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  // Never trust the header for path components; keep only a safe basename.
  const filename = (match?.[1] ?? "laporan.csv").replace(/[^\w.-]+/g, "_");
  return { blob: await response.blob(), filename };
}
