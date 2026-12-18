import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/webhooks")({
  head: () =>
    pageMeta("Webhook merchant", "Atur endpoint notifikasi dan tinjau status pengiriman webhook."),
  component: () => <DashboardResourcePage area="merchant" pageKey="webhooks" />,
});
