import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/transactions")({
  head: () =>
    pageMeta("Transaksi merchant", "Cari, saring, dan tinjau transaksi pembayaran merchant."),
  component: () => <DashboardResourcePage area="merchant" pageKey="transactions" />,
});
