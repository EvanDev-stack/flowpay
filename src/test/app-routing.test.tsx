import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches every public, merchant, and admin page instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const paths = [
      "/",
      "/features",
      "/pricing",
      "/documentation",
      "/contact",
      "/login",
      "/register",
      "/merchant/overview",
      "/merchant/transactions",
      "/merchant/payment-links",
      "/merchant/payment-requests",
      "/merchant/payment-methods",
      "/merchant/providers",
      "/merchant/api-keys",
      "/merchant/webhooks",
      "/merchant/balance",
      "/merchant/settlements",
      "/merchant/withdrawals",
      "/merchant/reports",
      "/merchant/team",
      "/merchant/settings",
      "/admin/overview",
      "/admin/merchants",
      "/admin/transactions",
      "/admin/providers",
      "/admin/fees",
      "/admin/settlements",
      "/admin/withdrawals",
      "/admin/users",
      "/admin/roles",
      "/admin/system-logs",
      "/admin/audit-logs",
      "/admin/configuration",
      "/admin/security",
    ];

    for (const path of paths) {
      const matches = router.matchRoutes(path);
      expect(matches.at(-1)?.routeId, `expected a route for ${path}`).not.toBe(rootRouteId);
    }
  });
});
