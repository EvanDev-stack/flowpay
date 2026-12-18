import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/team")({
  head: () => pageMeta("Tim merchant", "Kelola anggota tim merchant dan akses dashboard."),
  component: () => <DashboardResourcePage area="merchant" pageKey="team" />,
});
