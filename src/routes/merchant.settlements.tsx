import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/merchant/settlements")({
  head: () =>
    pageMeta("Settlement merchant", "Tinjau batch settlement dan rekonsiliasi dana merchant."),
  component: () => <DashboardResourcePage area="merchant" pageKey="settlements" />,
});
