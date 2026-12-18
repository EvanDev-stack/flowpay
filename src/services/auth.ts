import { proposedSessionSchema } from "@/schemas/api";
import { apiRequest } from "@/lib/api/client";
import { AUTH_ENDPOINTS } from "@/lib/api/endpoints";
import type { z } from "zod";

export type DashboardSession = z.infer<typeof proposedSessionSchema>;
export type DashboardProfile = DashboardSession["profile"];

export async function getDashboardSession(): Promise<DashboardSession> {
  const payload = await apiRequest<unknown>(AUTH_ENDPOINTS.session, { method: "GET", csrf: false });
  return proposedSessionSchema.parse(payload);
}

export async function startDashboardSession(input: {
  email: string;
  password: string;
}): Promise<void> {
  await apiRequest<unknown>(AUTH_ENDPOINTS.login, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function registerDashboardUser(input: {
  email: string;
  password: string;
  display_name: string;
}): Promise<void> {
  await apiRequest<unknown>(AUTH_ENDPOINTS.register, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function endDashboardSession(): Promise<void> {
  await apiRequest<unknown>(AUTH_ENDPOINTS.logout, { method: "POST", body: "{}" });
}

export async function updateDashboardProfile(profile: DashboardProfile): Promise<DashboardProfile> {
  const payload = await apiRequest<unknown>(AUTH_ENDPOINTS.profile, {
    method: "PATCH",
    body: JSON.stringify(profile),
  });
  const parsed = proposedSessionSchema.shape.profile.parse(payload);
  return parsed;
}
