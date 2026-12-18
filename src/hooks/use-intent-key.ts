import { useCallback, useState } from "react";
import { createIdempotencyKey, isValidIntentKey } from "@/lib/api/idempotency";

/**
 * Drives the client side of the idempotency lifecycle (`docs/idempotency.md`) for one component
 * that issues a financial/secret-bearing mutation:
 *
 * - `key` — stable while the intent is unresolved; pass it to the service so every retry of this
 *   attempt sends the same `Idempotency-Key`.
 * - `commit()` — call after a definitive 2xx. The next submit in the same component starts a new
 *   intent with a fresh key even when the payload is identical.
 * - `reset()` — call when a brand-new intent begins (dialog reopened, corrected resubmit after a
 *   4xx). A new intent always receives a new key; equal payloads must not share one.
 */
export function useIntentKey() {
  const [key, setKey] = useState<string>(() => createIdempotencyKey());

  const issueNewKey = useCallback(() => setKey(createIdempotencyKey()), []);
  const commit = issueNewKey;

  if (!isValidIntentKey(key)) {
    throw new Error("Kunci intent tidak valid; komponen tidak mengirim permintaan.");
  }
  return { key, commit, reset: issueNewKey };
}
