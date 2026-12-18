import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/roles")({
  head: () => pageMeta("Peran dan izin", "Tinjau matriks peran dan izin yang dikelola backend."),
  component: () => <DashboardResourcePage area="admin" pageKey="roles" />,
});
