/**
 * Server-Sent Events client (PROPOSED contract: GET /v1/events/stream).
 *
 * Disabled by default. It only runs when `VITE_ENABLE_SSE=true`, which must stay off until the
 * Go backend team approves the contract. Events carry identifiers only; the client reacts by
 * invalidating queries, so all data still arrives through permission-checked endpoints.
 */
import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";

export const REALTIME_EVENT_TYPES = [
  "transaction.updated",
  "settlement.updated",
  "withdrawal.updated",
  "report.updated",
] as const;
export type RealtimeEventType = (typeof REALTIME_EVENT_TYPES)[number];

export const shouldEnableRealtime = (flag: string | undefined): boolean => flag === "true";

const payloadSchema = z.object({ id: z.string().optional() }).passthrough();

/** Query-key prefixes refetched for each event type. */
export const EVENT_QUERY_KEYS: Record<RealtimeEventType, readonly (readonly string[])[]> = {
  "transaction.updated": [["dashboard-resource"]],
  "settlement.updated": [["settlements"], ["settlement"], ["dashboard-resource"]],
  "withdrawal.updated": [["admin-withdrawals"], ["admin-withdrawal"], ["dashboard-resource"]],
  "report.updated": [["merchant-reports"]],
};

export function invalidateForEvent(queryClient: QueryClient, type: RealtimeEventType) {
  for (const queryKey of EVENT_QUERY_KEYS[type]) {
    void queryClient.invalidateQueries({ queryKey: [...queryKey] });
  }
}

export type StreamStatus = "connecting" | "open" | "closed";
type EventSourceLike = Pick<EventSource, "addEventListener" | "close">;
export type EventSourceFactory = (url: string) => EventSourceLike;

const browserFactory: EventSourceFactory = (url) => new EventSource(url, { withCredentials: true });

export function openEventStream(
  url: string,
  handlers: {
    onEvent: (type: RealtimeEventType, id?: string) => void;
    onStatus?: (status: StreamStatus) => void;
  },
  factory: EventSourceFactory = browserFactory,
): () => void {
  if (factory === browserFactory && typeof EventSource === "undefined") {
    handlers.onStatus?.("closed");
    return () => undefined;
  }
  handlers.onStatus?.("connecting");
  const source = factory(url);
  source.addEventListener("open", () => handlers.onStatus?.("open"));
  source.addEventListener("error", () => handlers.onStatus?.("connecting"));
  for (const type of REALTIME_EVENT_TYPES) {
    source.addEventListener(type, (event) => {
      let id: string | undefined;
      try {
        const parsed = payloadSchema.safeParse(JSON.parse(String((event as MessageEvent).data)));
        if (parsed.success) id = parsed.data.id;
      } catch {
        // A malformed payload still means "something changed": refetch, never crash.
      }
      handlers.onEvent(type, id);
    });
  }
  return () => {
    source.close();
    handlers.onStatus?.("closed");
  };
}
