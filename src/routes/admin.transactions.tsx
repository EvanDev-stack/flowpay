import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/transactions")({
  head: () => pageMeta("Pemantauan transaksi", "Telusuri aktivitas pembayaran lintas merchant."),
  component: () => <DashboardResourcePage area="admin" pageKey="transactions" />,
});
