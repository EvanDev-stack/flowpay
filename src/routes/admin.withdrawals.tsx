import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/withdrawals")({
  head: () =>
    pageMeta("Persetujuan penarikan", "Tinjau permintaan penarikan yang menunggu tindakan admin."),
  component: () => <DashboardResourcePage area="admin" pageKey="withdrawals" />,
});
