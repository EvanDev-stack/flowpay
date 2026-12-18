import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/audit-logs")({
  head: () =>
    pageMeta("Log audit", "Tinjau jejak perubahan dan aktor terkait yang disimpan backend."),
  component: () => <DashboardResourcePage area="admin" pageKey="audit-logs" />,
});
