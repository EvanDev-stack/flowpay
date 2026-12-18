import { SIMULATED_PASSWORD } from "@/mocks/fixtures";
import { getDashboardSession, startDashboardSession } from "@/services/auth";

export const API = "https://api.test";

export const ACCOUNTS = {
  admin: "admin@example.test",
  auditor: "auditor@example.test",
  merchant: "merchant@example.test",
  staff: "staff@example.test",
} as const;

/** Signs in through the real service layer against the SIMULATED backend and returns the session. */
export async function signInAs(email: string, password: string = SIMULATED_PASSWORD) {
  await startDashboardSession({ email, password });
  return getDashboardSession();
}

/** Raw JSON request with the SIMULATED CSRF header, for probing backend authorization directly. */
export async function rawRequest(
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const response = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "content-type": "application/json",
      "x-csrf-token": "SIMULATED-CSRF-TOKEN",
      ...init.headers,
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: text ? JSON.parse(text) : null,
  };
}
