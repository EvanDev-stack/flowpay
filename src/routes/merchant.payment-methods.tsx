import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/payment-methods")({
  head: () =>
    pageMeta("Metode pembayaran", "Lihat metode pembayaran merchant yang tersedia dari backend."),
  component: () => <DashboardResourcePage area="merchant" pageKey="payment-methods" />,
});
