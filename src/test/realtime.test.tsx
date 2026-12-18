import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useRealtimeUpdates } from "@/hooks/use-realtime-updates";
import {
  EVENT_QUERY_KEYS,
  openEventStream,
  shouldEnableRealtime,
  type EventSourceFactory,
} from "@/lib/api/realtime";

vi.mock("@/lib/env", () => ({ getApiBaseUrl: () => "https://api.test" }));

class FakeSource {
  listeners = new Map<string, ((event: unknown) => void)[]>();
  closed = false;
  constructor(public url: string) {}
  addEventListener(type: string, listener: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  close() {
    this.closed = true;
  }
  emit(type: string, data?: string) {
    for (const listener of this.listeners.get(type) ?? []) listener({ data });
  }
}

function setup() {
  const sources: FakeSource[] = [];
  const factory: EventSourceFactory = (url) => {
    const source = new FakeSource(url);
    sources.push(source);
    return source as unknown as ReturnType<EventSourceFactory>;
  };
  return { sources, factory };
}

describe("realtime (SSE) client", () => {
  it("is off unless the flag is exactly 'true'", () => {
    expect(shouldEnableRealtime(undefined)).toBe(false);
    expect(shouldEnableRealtime("false")).toBe(false);
    expect(shouldEnableRealtime("1")).toBe(false);
    expect(shouldEnableRealtime("true")).toBe(true);
  });

  it("reports status, parses ids, survives malformed payloads and closes", () => {
    const { sources, factory } = setup();
    const events: Array<[string, string | undefined]> = [];
    const statuses: string[] = [];
    const close = openEventStream(
      "https://api.test/v1/events/stream",
      { onEvent: (type, id) => events.push([type, id]), onStatus: (s) => statuses.push(s) },
      factory,
    );
    const source = sources[0]!;
    source.emit("open");
    source.emit("withdrawal.updated", JSON.stringify({ id: "sim_wd_001" }));
    source.emit("report.updated", "not json");
    source.emit("error");
    close();
    expect(events).toEqual([
      ["withdrawal.updated", "sim_wd_001"],
      ["report.updated", undefined],
    ]);
    expect(statuses).toEqual(["connecting", "open", "connecting", "closed"]);
    expect(source.closed).toBe(true);
  });

  it("does nothing when disabled and invalidates the mapped queries when enabled", () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const off = setup();
    renderHook(() => useRealtimeUpdates({ enabled: false, factory: off.factory }), { wrapper });
    expect(off.sources).toHaveLength(0);

    const on = setup();
    const view = renderHook(() => useRealtimeUpdates({ enabled: true, factory: on.factory }), {
      wrapper,
    });
    expect(on.sources[0]?.url).toBe("https://api.test/v1/events/stream");
    on.sources[0]!.emit("withdrawal.updated", "{}");
    expect(invalidate.mock.calls.map((call) => call[0]?.queryKey)).toEqual(
      EVENT_QUERY_KEYS["withdrawal.updated"].map((key) => [...key]),
    );
    view.unmount();
    expect(on.sources[0]?.closed).toBe(true);
  });
});
