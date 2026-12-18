import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { getApiBaseUrl } from "@/lib/env";
import { OPERATIONS } from "@/lib/api/endpoints";
import {
  invalidateForEvent,
  openEventStream,
  shouldEnableRealtime,
  type EventSourceFactory,
} from "@/lib/api/realtime";

/** No-op unless VITE_ENABLE_SSE=true (kept off until the backend approves the contract). */
export function useRealtimeUpdates(
  options: { enabled?: boolean; factory?: EventSourceFactory } = {},
) {
  const queryClient = useQueryClient();
  const enabled = options.enabled ?? shouldEnableRealtime(import.meta.env["VITE_ENABLE_SSE"]);
  const factory = options.factory;
  useEffect(() => {
    if (!enabled) return;
    const url = `${getApiBaseUrl()}${OPERATIONS.eventStream.path}`;
    return openEventStream(
      url,
      { onEvent: (type) => invalidateForEvent(queryClient, type) },
      factory,
    );
  }, [enabled, queryClient, factory]);
}
