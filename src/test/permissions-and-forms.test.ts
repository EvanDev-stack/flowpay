import { describe, expect, it } from "vitest";
import {
  ROLE_PERMISSIONS,
  hasPermission,
  sessionHasAnyPermission,
  sessionHasPermission,
  sessionSatisfies,
} from "@/lib/auth/permissions";
import { homePathForRole } from "@/lib/auth/routing";
import { ADMIN_PAGES, MERCHANT_PAGES } from "@/config/dashboard-pages";
import { visibleNavLinks, ADMIN_NAV, MERCHANT_NAV } from "@/config/navigation";
import { validateResourceFields } from "@/schemas/forms";

describe("legacy static role catalog (reference only)", () => {
  it("keeps merchant and admin permissions separated", () => {
    expect(hasPermission("merchant", "merchant:transactions:read")).toBe(true);
    expect(hasPermission("merchant", "admin:users:manage")).toBe(false);
    expect(hasPermission("admin", "admin:users:manage")).toBe(true);
    expect(hasPermission(null, "merchant:dashboard:read")).toBe(false);
  });
});

describe("session-driven permissions", () => {
  const readOnly = { permissions: ["admin:withdrawals:read", "admin:system:read"] };

  it("decides from the backend-issued list, not from the role", () => {
    expect(sessionHasPermission(readOnly, "admin:withdrawals:read")).toBe(true);
    // The static admin catalog contains this key, but this session was not granted it.
    expect(ROLE_PERMISSIONS.admin).toContain("admin:withdrawals:approve");
    expect(sessionHasPermission(readOnly, "admin:withdrawals:approve")).toBe(false);
  });

  it("treats missing sessions and empty lists as no access", () => {
    expect(sessionHasPermission(null, "admin:system:read")).toBe(false);
    expect(sessionHasPermission(undefined, "admin:system:read")).toBe(false);
    expect(sessionHasPermission({ permissions: [] }, "admin:system:read")).toBe(false);
    expect(sessionHasAnyPermission({ permissions: [] }, ["a", "b"])).toBe(false);
  });

  it("supports any-of requirements", () => {
    expect(
      sessionSatisfies(readOnly, ["admin:withdrawals:read", "admin:withdrawals:approve"]),
    ).toBe(true);
    expect(sessionSatisfies({ permissions: ["x"] }, ["a", "b"])).toBe(false);
  });

  it("ignores unknown keys instead of granting anything", () => {
    expect(sessionSatisfies({ permissions: ["admin:*"] }, "admin:system:read")).toBe(false);
  });
});

describe("navigation visibility from session permissions", () => {
  it("shows only pages the session may use", () => {
    const staff = {
      permissions: [
        "merchant:dashboard:read",
        "merchant:transactions:read",
        "merchant:balance:read",
        "merchant:settlements:read",
        "merchant:reports:read",
      ],
    };
    const labels = visibleNavLinks("merchant", staff).map((link) => link.label);
    expect(labels).toEqual([
      "Ringkasan",
      "Transaksi",
      "Metode pembayaran",
      "Saldo",
      "Settlement",
      "Laporan",
    ]);
    expect(labels).not.toContain("API keys");
    expect(labels).not.toContain("Tim");
  });

  it("shows nothing without a session", () => {
    expect(visibleNavLinks("admin", null)).toEqual([]);
  });

  it("every nav link maps to a dashboard page definition of the same area", () => {
    for (const [area, nav, pages] of [
      ["merchant", MERCHANT_NAV, MERCHANT_PAGES],
      ["admin", ADMIN_NAV, ADMIN_PAGES],
    ] as const) {
      for (const link of nav) {
        const page = pages.find((candidate) => candidate.key === link.pageKey);
        expect(page, `${area} ${link.href}`).toBeDefined();
        expect(link.href).toBe(`/${area}/${page?.slug}`);
      }
      expect(nav.length).toBe(pages.length);
    }
  });
});

describe("role home routing", () => {
  it("sends each role to its own area", () => {
    expect(homePathForRole("admin")).toBe("/admin/overview");
    expect(homePathForRole("merchant")).toBe("/merchant/overview");
  });
});

describe("resource form validation", () => {
  const fields = [
    { name: "email", label: "Email", type: "email", required: true },
    { name: "amount", label: "Jumlah", type: "number", required: true },
  ];

  it("accepts a valid email and positive amount", () => {
    expect(
      validateResourceFields(fields, { email: "buyer@example.test", amount: "150000" }).success,
    ).toBe(true);
  });

  it("rejects malformed email and non-positive amounts", () => {
    expect(validateResourceFields(fields, { email: "not-an-email", amount: "0" }).success).toBe(
      false,
    );
  });
});
