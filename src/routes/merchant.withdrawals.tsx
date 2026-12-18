import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/withdrawals")({
  head: () =>
    pageMeta("Penarikan merchant", "Ajukan dan pantau permintaan penarikan dana melalui backend."),
  component: () => <DashboardResourcePage area="merchant" pageKey="withdrawals" />,
});
