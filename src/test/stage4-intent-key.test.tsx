import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createIdempotencyKey, isValidIntentKey } from "@/lib/api/idempotency";
import { useIntentKey } from "@/hooks/use-intent-key";

type Intent = { key: string; commit: () => void; reset: () => void };
let latest: Intent | null = null;

function Probe() {
  latest = useIntentKey();
  return <span data-testid="intent-key">{latest.key}</span>;
}

function mountProbe() {
  latest = null;
  const utils = render(<Probe />);
  return { utils, intent: latest! };
}

describe("explicit intent keys (useIntentKey)", () => {
  it("issues a fresh valid key for every component intent, independent of payload", () => {
    const first = mountProbe().intent;
    const second = mountProbe().intent;
    expect(isValidIntentKey(first.key)).toBe(true);
    expect(isValidIntentKey(second.key)).toBe(true);
    expect(first.key).not.toBe(second.key);
    // Equal payloads never merge: the key never derives from the request body.
    expect(createIdempotencyKey()).not.toBe(createIdempotencyKey());
  });

  it("keeps the key while the intent is unresolved, then rotates on commit", () => {
    const { utils, intent } = mountProbe();
    const before = intent.key;
    utils.rerender(<Probe />);
    expect(latest!.key).toBe(before);
    act(() => {
      latest!.commit();
    });
    utils.rerender(<Probe />);
    expect(latest!.key).not.toBe(before);
    expect(isValidIntentKey(latest!.key)).toBe(true);
  });

  it("rotates on reset so a corrected retry after rejection starts a new intent", () => {
    const { utils, intent } = mountProbe();
    const before = intent.key;
    act(() => {
      latest!.reset();
    });
    utils.rerender(<Probe />);
    expect(latest!.key).not.toBe(before);
    expect(isValidIntentKey(latest!.key)).toBe(true);
  });

  it("rejects placeholder or malformed keys before a request is sent", () => {
    expect(isValidIntentKey("")).toBe(false);
    expect(isValidIntentKey(undefined)).toBe(false);
    expect(isValidIntentKey(12345)).toBe(false);
    expect(isValidIntentKey("abc")).toBe(false);
    expect(isValidIntentKey("intent-1234567890")).toBe(true);
  });
});
