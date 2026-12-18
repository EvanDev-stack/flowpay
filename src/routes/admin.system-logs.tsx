import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/system-logs")({
  head: () => pageMeta("Log sistem", "Cari catatan operasional platform yang dikirim backend."),
  component: () => <DashboardResourcePage area="admin" pageKey="system-logs" />,
});
