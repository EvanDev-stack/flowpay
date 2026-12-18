import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/settings")({
  head: () =>
    pageMeta(
      "Pengaturan merchant",
      "Perbarui nama, avatar, dan preferensi profil merchant melalui backend.",
    ),
  component: () => <DashboardResourcePage area="merchant" pageKey="settings" />,
});
