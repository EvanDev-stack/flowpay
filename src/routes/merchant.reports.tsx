import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/reports")({
  head: () =>
    pageMeta(
      "Laporan merchant",
      "Analisis dan ekspor data transaksi merchant yang dikirim backend.",
    ),
  component: () => <DashboardResourcePage area="merchant" pageKey="reports" />,
});
