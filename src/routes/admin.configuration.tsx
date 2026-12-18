import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/configuration")({
  head: () =>
    pageMeta("Konfigurasi sistem", "Tinjau pengaturan platform yang dikendalikan backend."),
  component: () => <DashboardResourcePage area="admin" pageKey="configuration" />,
});
