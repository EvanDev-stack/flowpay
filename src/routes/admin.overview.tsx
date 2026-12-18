import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/overview")({
  head: () =>
    pageMeta("Ringkasan sistem", "Pantau aktivitas sistem yang dilaporkan backend NusaPay."),
  component: () => <DashboardResourcePage area="admin" pageKey="overview" />,
});
