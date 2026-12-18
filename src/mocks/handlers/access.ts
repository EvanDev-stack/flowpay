import { http } from "msw";
import {
  adminProviderUpdateSchema,
  inviteTeamMemberInputSchema,
  merchantProviderUpdateSchema,
  updateAdminRoleInputSchema,
  updateTeamMemberInputSchema,
} from "@/schemas/workflows";
import type { Row, SimAccount } from "@/mocks/fixtures";
import { MERCHANT_TEAM_ROLES, permissionCatalog } from "@/mocks/fixtures-domain";
import {
  SIM_NOW,
  failure,
  guard,
  noContent,
  readJson,
  simulatedError,
  simulatedJson,
} from "@/mocks/http";
import { getStore, nextId } from "@/mocks/state";

const unauthenticated = () => simulatedError(401, "UNAUTHENTICATED", "Sign in required.");
const respond = (result: { status: number; body: Record<string, unknown> }) =>
  simulatedJson(result.body, result.status);

// ---- Providers ------------------------------------------------------------------------------
const MERCHANT_PROV = { area: "merchant", anyOf: ["merchant:providers:manage"] } as const;
const ADMIN_PROV = { area: "admin", anyOf: ["admin:providers:manage"] } as const;

export const providerHandlers = [
  http.patch("*/v1/merchant/provider-configs/:id", async ({ request, params }) => {
    const checked = guard(request, MERCHANT_PROV);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const parsed = merchantProviderUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return respond(
        failure(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Tidak valid."),
      );
    }
    const mine = getStore().providers.filter(
      (row) => row["merchant_id"] === checked.account?.merchant_id,
    );
    const row = mine.find((item) => item["id"] === params["id"]);
    if (!row) return respond(failure(404, "NOT_FOUND", "Provider tidak ditemukan."));
    const nextStatus = parsed.data.status ?? row["status"];
    const nextWeight = parsed.data.routing_weight ?? Number(row["routing_weight"]);
    if (nextStatus === "ACTIVE" && nextWeight <= 0) {
      return respond(
        failure(422, "WEIGHT_REQUIRED", "Provider aktif harus memiliki bobot lebih dari 0."),
      );
    }
    if (nextStatus === "INACTIVE" && row["status"] === "ACTIVE") {
      const otherActive = mine.some((item) => item !== row && item["status"] === "ACTIVE");
      if (!otherActive) {
        return respond(
          failure(409, "LAST_ACTIVE_PROVIDER", "Minimal satu provider harus tetap aktif."),
        );
      }
    }
    row["status"] = nextStatus;
    row["routing_weight"] = nextWeight;
    row["updated_at"] = SIM_NOW;
    return simulatedJson({ data: row, message: "SIMULATED provider updated" });
  }),

  http.patch("*/v1/admin/provider-configs/:id", async ({ request, params }) => {
    const checked = guard(request, ADMIN_PROV);
    if (!checked.ok) return checked.response;
    const parsed = adminProviderUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success)
      return respond(failure(422, "VALIDATION_ERROR", "status harus ACTIVE atau INACTIVE."));
    const row = getStore().providers.find((item) => item["id"] === params["id"]);
    if (!row) return respond(failure(404, "NOT_FOUND", "Provider tidak ditemukan."));
    row["status"] = parsed.data.status;
    row["updated_at"] = SIM_NOW;
    return simulatedJson({ data: row, message: "SIMULATED provider updated" });
  }),
];

// ---- Team & permissions ---------------------------------------------------------------------
const TEAM = { area: "merchant", anyOf: ["merchant:team:manage"] } as const;
const MERCHANT_KEYS = new Set(permissionCatalog("merchant:").map((entry) => entry.key));
const rolePermissions = (role: string): string[] => [
  ...(MERCHANT_TEAM_ROLES.find((entry) => entry.key === role)?.permissions ?? []),
];

/** Shared guardrails: protected members and privilege escalation are refused server-side. */
function checkTargetAndPermissions(
  member: Row | undefined,
  actor: SimAccount,
  permissions: string[] | undefined,
) {
  if (!member || member["merchant_id"] !== actor.merchant_id) {
    return failure(404, "NOT_FOUND", "Anggota tidak ditemukan.");
  }
  if (member["role"] === "OWNER") {
    return failure(403, "OWNER_PROTECTED", "Akun pemilik tidak dapat diubah dari sini.");
  }
  if (member["email"] === actor.email) {
    return failure(
      403,
      "SELF_MODIFICATION_FORBIDDEN",
      "Anda tidak dapat mengubah akses Anda sendiri.",
    );
  }
  if (permissions) {
    if (permissions.some((key) => !MERCHANT_KEYS.has(key))) {
      return failure(422, "UNKNOWN_PERMISSION", "Terdapat izin yang tidak dikenal.");
    }
    if (permissions.some((key) => !actor.permissions.includes(key))) {
      return failure(
        403,
        "PRIVILEGE_ESCALATION",
        "Anda tidak dapat memberikan izin yang tidak Anda miliki.",
      );
    }
  }
  return null;
}

export const teamHandlers = [
  http.get("*/v1/merchant/permissions", ({ request }) => {
    const checked = guard(request, TEAM);
    if (!checked.ok) return checked.response;
    return simulatedJson({
      roles: MERCHANT_TEAM_ROLES.filter((role) => role.key !== "OWNER").map((role) => ({
        key: role.key,
        label: role.label,
        permissions: [...role.permissions],
      })),
      permissions: permissionCatalog("merchant:"),
    });
  }),

  http.post("*/v1/merchant/team", async ({ request }) => {
    const checked = guard(request, TEAM);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const parsed = inviteTeamMemberInputSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return respond(
        failure(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Tidak valid."),
      );
    }
    const email = parsed.data.email.toLowerCase();
    if (
      getStore().team.some(
        (row) => row["email"] === email && row["merchant_id"] === checked.account?.merchant_id,
      )
    ) {
      return respond(failure(409, "ALREADY_MEMBER", "Email ini sudah terdaftar di tim."));
    }
    const permissions = rolePermissions(parsed.data.role);
    if (permissions.some((key) => !checked.account?.permissions.includes(key))) {
      return respond(
        failure(403, "PRIVILEGE_ESCALATION", "Anda tidak dapat memberi peran melebihi izin Anda."),
      );
    }
    const row: Row = {
      id: nextId("member"),
      merchant_id: checked.account.merchant_id,
      email,
      display_name: null,
      role: parsed.data.role,
      status: "INVITED",
      permissions,
      last_active_at: null,
    };
    getStore().team.push(row);
    return simulatedJson({ data: row, message: "SIMULATED invitation sent" }, 201);
  }),

  http.patch("*/v1/merchant/team/:id", async ({ request, params }) => {
    const checked = guard(request, TEAM);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const parsed = updateTeamMemberInputSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return respond(
        failure(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Tidak valid."),
      );
    }
    const member = getStore().team.find((row) => row["id"] === params["id"]);
    const permissions =
      parsed.data.permissions ?? (parsed.data.role ? rolePermissions(parsed.data.role) : undefined);
    const refusal = checkTargetAndPermissions(member, checked.account, permissions);
    if (refusal) return respond(refusal);
    if (!member) return respond(failure(404, "NOT_FOUND", "Anggota tidak ditemukan."));
    if (parsed.data.status !== undefined && member["status"] === "INVITED") {
      return respond(failure(409, "INVITATION_PENDING", "Undangan belum diterima."));
    }
    if (parsed.data.role) member["role"] = parsed.data.role;
    if (permissions) member["permissions"] = permissions;
    if (parsed.data.status) member["status"] = parsed.data.status;
    return simulatedJson({ data: member, message: "SIMULATED member updated" });
  }),

  http.delete("*/v1/merchant/team/:id", ({ request, params }) => {
    const checked = guard(request, TEAM);
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const member = getStore().team.find((row) => row["id"] === params["id"]);
    const refusal = checkTargetAndPermissions(member, checked.account, undefined);
    if (refusal) return respond(refusal);
    getStore().team = getStore().team.filter((row) => row !== member);
    return noContent();
  }),
];

// ---- Admin roles ----------------------------------------------------------------------------
const ADMIN_KEYS = new Set(permissionCatalog("admin:").map((entry) => entry.key));

export const roleHandlers = [
  http.get("*/v1/admin/permissions", ({ request }) => {
    const checked = guard(request, {
      area: "admin",
      anyOf: ["admin:roles:read", "admin:roles:manage"],
    });
    if (!checked.ok) return checked.response;
    return simulatedJson({ permissions: permissionCatalog("admin:") });
  }),

  http.patch("*/v1/admin/roles/:id", async ({ request, params }) => {
    const checked = guard(request, { area: "admin", anyOf: ["admin:roles:manage"] });
    if (!checked.ok || !checked.account) return checked.ok ? unauthenticated() : checked.response;
    const parsed = updateAdminRoleInputSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return respond(
        failure(422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Tidak valid."),
      );
    }
    const role = getStore().roles.find((row) => row["id"] === params["id"]);
    if (!role) return respond(failure(404, "NOT_FOUND", "Peran tidak ditemukan."));
    if (role["is_system"] === true) {
      return respond(failure(403, "SYSTEM_ROLE_IMMUTABLE", "Peran sistem tidak dapat diubah."));
    }
    if (parsed.data.permissions.some((key) => !ADMIN_KEYS.has(key))) {
      return respond(failure(422, "UNKNOWN_PERMISSION", "Terdapat izin yang tidak dikenal."));
    }
    if (parsed.data.permissions.some((key) => !checked.account?.permissions.includes(key))) {
      return respond(
        failure(
          403,
          "PRIVILEGE_ESCALATION",
          "Anda tidak dapat memberikan izin yang tidak Anda miliki.",
        ),
      );
    }
    role["permissions"] = [...new Set(parsed.data.permissions)];
    return simulatedJson({ data: role, message: "SIMULATED role updated" });
  }),
];
