import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/providers")({
  head: () =>
    pageMeta("Provider merchant", "Tinjau dan kelola status routing provider pembayaran merchant."),
  component: () => <DashboardResourcePage area="merchant" pageKey="providers" />,
});
