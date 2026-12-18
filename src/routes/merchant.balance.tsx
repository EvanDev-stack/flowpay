import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/balance")({
  head: () =>
    pageMeta("Saldo merchant", "Lihat saldo dan pergerakan dana yang dilaporkan backend."),
  component: () => <DashboardResourcePage area="merchant" pageKey="balance" />,
});
