import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/payment-links")({
  head: () =>
    pageMeta(
      "Payment links",
      "Kelola tautan pembayaran merchant yang diterbitkan melalui backend.",
    ),
  component: () => <DashboardResourcePage area="merchant" pageKey="payment-links" />,
});
