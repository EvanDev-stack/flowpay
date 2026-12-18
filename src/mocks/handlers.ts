import { http } from "msw";
import { sse } from "msw/sse";
import { apiKeyHandlers } from "@/mocks/handlers/api-keys";
import { withdrawalHandlers } from "@/mocks/handlers/withdrawals";
import { providerHandlers, roleHandlers, teamHandlers } from "@/mocks/handlers/access";
import { reportHandlers, settlementHandlers } from "@/mocks/handlers/finance";
import { authHandlers } from "@/mocks/handlers/auth";
import { dashboardHandlers } from "@/mocks/handlers/dashboard";
import { paymentHandlers } from "@/mocks/handlers/payments";
import { stage2Handlers } from "@/mocks/handlers/stage2";
import { simulatedError } from "@/mocks/http";

export { resetSimulatedState, getStore } from "@/mocks/state";

/**
 * Development/test-only handlers. Every response is labeled SIMULATED. The final catch-all
 * answers 501 instead of letting an unmocked `/v1/` call reach a real service.
 */
// SIMULATED event stream (PROPOSED contract; the client stays off until it is approved).
// Only built where EventSource exists (browsers); the jsdom/node test runtime has none.
const eventStreamHandlers =
  typeof EventSource === "undefined"
    ? []
    : [
        sse<{ "settlement.updated": unknown }>("*/v1/events/stream", ({ client }) => {
          client.send({
            event: "settlement.updated",
            data: { id: "sim_stl_003", data_mode: "SIMULATED" },
          });
        }),
      ];

export const handlers = [
  ...authHandlers,
  ...paymentHandlers,
  ...apiKeyHandlers,
  ...withdrawalHandlers,
  ...settlementHandlers,
  ...reportHandlers,
  ...providerHandlers,
  ...teamHandlers,
  ...roleHandlers,
  ...stage2Handlers,
  ...dashboardHandlers,
  ...eventStreamHandlers,
  http.all(/\/v1\//, () =>
    simulatedError(
      501,
      "SIMULATED_ENDPOINT_NOT_MOCKED",
      "This API endpoint has no SIMULATED handler; no live request was sent.",
    ),
  ),
];
