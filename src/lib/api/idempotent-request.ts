import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { createIdempotencyKey, isValidIntentKey } from "@/lib/api/idempotency";

/**
 * One `Idempotency-Key` per user intent (see `docs/idempotency.md`).
 *
 * Two call styles:
 *
 * - **Explicit intent key (preferred for user-facing workflows).** The UI holds the key for the
 *   lifetime of one dialog/action via `useIntentKey()` and passes it as `options.idempotencyKey`.
 *   Retries of the same unresolved attempt reuse that key; after commit or a definitive rejection
 *   the UI resets and the next intent gets a brand-new key. The body never influences the key, so
 *   two distinct intents with identical payloads are never collapsed into one backend effect.
 * - **Implicit fallback (service callers without a UI intent).** A short-lived map keyed by
 *   `METHOD path` (never the body) keeps the key across transport retries and releases it on
 *   success or a definitive 4xx. It exists so existing service helpers keep replay safety; new
 *   workflows should use an explicit intent key.
 */
const unresolved = new Map<string, string>();

const RETRYABLE_CLIENT_ERRORS = new Set([408, 425, 429]);

export type IdempotentRequestOptions = {
  /** Key owned by the calling UI intent; when omitted the implicit fallback map is used. */
  idempotencyKey?: string;
};

export async function idempotentRequest<T>(
  path: string,
  init: { method: "POST" | "PUT" | "PATCH" | "DELETE"; body?: string },
  options: IdempotentRequestOptions = {},
): Promise<T> {
  const explicit = options.idempotencyKey;
  if (explicit !== undefined && !isValidIntentKey(explicit)) {
    throw new Error("Intent key idempotensi tidak valid; buat intent baru sebelum mengirim.");
  }

  const scope = `${init.method} ${path}`;
  let key: string | undefined = explicit;
  if (!key) {
    key = unresolved.get(scope);
    if (!key) {
      key = createIdempotencyKey();
      unresolved.set(scope, key);
    }
  }

  try {
    const result = await apiRequest<T>(path, {
      ...init,
      headers: { "Idempotency-Key": key },
    });
    if (!explicit) unresolved.delete(scope);
    return result;
  } catch (error) {
    if (
      !explicit &&
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      !RETRYABLE_CLIENT_ERRORS.has(error.status)
    ) {
      unresolved.delete(scope);
    }
    throw error;
  }
}

/** Test helper: forget remembered implicit keys. Explicit intent keys live in component state. */
export function resetIdempotencyScopes() {
  unresolved.clear();
}
