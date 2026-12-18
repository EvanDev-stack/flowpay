import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/payment-requests")({
  head: () =>
    pageMeta("Payment requests", "Buat dan tinjau permintaan pembayaran pelanggan merchant."),
  component: () => <DashboardResourcePage area="merchant" pageKey="payment-requests" />,
});
