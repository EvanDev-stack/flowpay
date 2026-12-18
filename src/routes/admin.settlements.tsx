import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/settlements")({
  head: () =>
    pageMeta("Pemantauan settlement", "Tinjau status batch settlement dan pencocokan dana."),
  component: () => <DashboardResourcePage area="admin" pageKey="settlements" />,
});
