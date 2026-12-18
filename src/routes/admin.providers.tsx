import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/providers")({
  head: () =>
    pageMeta(
      "Provider pembayaran",
      "Tinjau konfigurasi routing provider tanpa membuka kredensial.",
    ),
  component: () => <DashboardResourcePage area="admin" pageKey="providers" />,
});
