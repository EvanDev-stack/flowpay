import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/api-keys")({
  head: () =>
    pageMeta(
      "API keys",
      "Kelola metadata kunci integrasi merchant tanpa menampilkan nilai rahasia.",
    ),
  component: () => <DashboardResourcePage area="merchant" pageKey="api-keys" />,
});
