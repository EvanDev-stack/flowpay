import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/security")({
  head: () =>
    pageMeta(
      "Pemantauan keamanan",
      "Tinjau peristiwa keamanan dan hasil pemeriksaan yang dikirim backend.",
    ),
  component: () => <DashboardResourcePage area="admin" pageKey="security" />,
});
