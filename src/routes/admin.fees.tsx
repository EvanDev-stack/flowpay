import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/fees")({
  head: () =>
    pageMeta(
      "Biaya platform",
      "Kelola kebijakan biaya platform setelah nilainya ditetapkan backend.",
    ),
  component: () => <DashboardResourcePage area="admin" pageKey="fees" />,
});
