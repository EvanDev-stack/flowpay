/**
 * Idempotency key primitives.
 *
 * Lifecycle of one user intent (see `docs/idempotency.md`):
 *
 * 1. **Intent created.** A distinct user intent (opening a create dialog, confirming an action)
 *    receives a fresh key through `createIdempotencyKey()`. One intent = one key. Equal payloads
 *    submitted by two separate intents must therefore receive *different* keys; the key never
 *    derives from the request body.
 * 2. **In flight / retry.** A transport retry (network failure, timeout, 5xx, 408/425/429) reuses
 *    the exact same key. The backend records the outcome for that key and replays it
 *    (`Idempotent-Replay: true`) without repeating the financial or secret-bearing effect.
 * 3. **Committed.** After a definitive 2xx success the intent key is released; the next distinct
 *    intent builds a new key even if its payload is byte-for-byte identical.
 * 4. **Rejected.** A definitive 4xx (validation, permission, conflict) releases the key as well.
 *    A corrected submit starts a new intent with a new key so a rejected attempt can never be
 *    replayed as a valid one.
 *
 * The simulated backend (`runIdempotent`) caches `account|method|path|key`, so two different keys
 * always produce two distinct effects.
 */
export function createIdempotencyKey(): string {
  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") {
    throw new Error("Browser ini tidak mendukung kunci idempotensi yang aman.");
  }
  return crypto.randomUUID();
}

/**
 * Validates that a key supplied by the UI layer looks like a key issued for an intent. The
 * backend still rejects an empty/missing `Idempotency-Key` header; this only guards the client
 * against sending an accidental placeholder.
 */
export function isValidIntentKey(key: unknown): key is string {
  return typeof key === "string" && key.length >= 8;
}
