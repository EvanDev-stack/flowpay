import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/merchants")({
  head: () =>
    pageMeta("Manajemen merchant", "Tinjau dan kelola merchant yang terdaftar pada platform."),
  component: () => <DashboardResourcePage area="admin" pageKey="merchants" />,
});
