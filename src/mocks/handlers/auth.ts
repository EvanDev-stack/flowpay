import { HttpResponse, http } from "msw";
import { proposedProfileSchema } from "@/schemas/api";
import { contactSchema, registerSchema } from "@/schemas/forms";
import { SIMULATED_ACCOUNTS } from "@/mocks/fixtures";
import {
  SIMULATED_CSRF_TOKEN,
  SIMULATED_HEADERS,
  guard,
  noContent,
  readJson,
  simulatedError,
  simulatedJson,
} from "@/mocks/http";
import { findAccount, getStore } from "@/mocks/state";

export const authHandlers = [
  http.get("*/v1/auth/csrf", () => simulatedJson({ csrf_token: SIMULATED_CSRF_TOKEN })),

  http.post("*/v1/auth/login", async ({ request }) => {
    const checked = guard(request, { public: true });
    if (!checked.ok) return checked.response;
    const body = await readJson(request);
    const email = typeof body?.["email"] === "string" ? body["email"].trim().toLowerCase() : "";
    const password = typeof body?.["password"] === "string" ? body["password"] : "";
    const account = SIMULATED_ACCOUNTS.find((candidate) => candidate.email === email);
    // One generic error for unknown email and wrong password, like a real backend should.
    if (!account || account.password !== password) {
      return simulatedError(401, "INVALID_CREDENTIALS", "SIMULATED credentials are not valid.");
    }
    getStore().currentUserId = account.user_id;
    return new HttpResponse(null, {
      status: 204,
      headers: {
        ...SIMULATED_HEADERS,
        "Set-Cookie": "session=SIMULATED-SESSION; Path=/; HttpOnly; Secure; SameSite=Lax",
      },
    });
  }),

  http.post("*/v1/auth/register", async ({ request }) => {
    const checked = guard(request, { public: true });
    if (!checked.ok) return checked.response;
    const body = await readJson(request);
    const parsed = registerSchema.safeParse({
      name: body?.["display_name"],
      email: body?.["email"],
      password: body?.["password"],
    });
    if (!parsed.success) {
      return simulatedError(422, "VALIDATION_ERROR", "SIMULATED registration payload is invalid.");
    }
    return simulatedJson({ message: "SIMULATED registration accepted" }, 202);
  }),

  http.get("*/v1/auth/session", () => {
    const account = findAccount(getStore().currentUserId);
    if (!account) {
      return simulatedError(
        401,
        "UNAUTHENTICATED",
        "SIMULATED dashboard session is not signed in.",
      );
    }
    return simulatedJson({
      user_id: account.user_id,
      ...(account.merchant_id ? { merchant_id: account.merchant_id } : {}),
      email: account.email,
      profile: structuredClone(getStore().profiles[account.user_id]),
      role: account.role,
      permissions: [...account.permissions],
    });
  }),

  http.post("*/v1/auth/logout", ({ request }) => {
    const checked = guard(request, { public: true });
    if (!checked.ok) return checked.response;
    getStore().currentUserId = null;
    return noContent();
  }),

  http.get("*/v1/profile", ({ request }) => {
    const checked = guard(request);
    if (!checked.ok) return checked.response;
    return simulatedJson({ ...getStore().profiles[checked.account?.user_id ?? ""] });
  }),

  http.patch("*/v1/profile", async ({ request }) => {
    const checked = guard(request);
    if (!checked.ok || !checked.account) {
      return checked.ok
        ? simulatedError(401, "UNAUTHENTICATED", "SIMULATED dashboard session is not signed in.")
        : checked.response;
    }
    const parsed = proposedProfileSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return simulatedError(422, "VALIDATION_ERROR", "SIMULATED profile payload is invalid.");
    }
    getStore().profiles[checked.account.user_id] = parsed.data;
    return simulatedJson({ ...parsed.data });
  }),

  http.post("*/v1/contact", async ({ request }) => {
    const checked = guard(request, { public: true });
    if (!checked.ok) return checked.response;
    const parsed = contactSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return simulatedError(422, "VALIDATION_ERROR", "SIMULATED contact payload is invalid.");
    }
    getStore().contactMessages.push({ ...parsed.data, received_at: "2026-12-12T05:00:00Z" });
    return simulatedJson({ message: "SIMULATED contact message accepted" }, 202);
  }),
];
