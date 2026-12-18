import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/overview")({
  head: () =>
    pageMeta(
      "Ringkasan merchant",
      "Pantau performa pembayaran merchant dan aktivitas terbaru yang dilaporkan backend.",
    ),
  component: () => <DashboardResourcePage area="merchant" pageKey="overview" />,
});
