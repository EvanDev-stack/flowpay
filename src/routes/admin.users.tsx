import { createFileRoute } from "@tanstack/react-router";
import { DashboardResourcePage } from "@/features/dashboard/resource-page";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/admin/users")({
  head: () => pageMeta("Pengguna", "Kelola akun dashboard dan status akses pengguna."),
  component: () => <DashboardResourcePage area="admin" pageKey="users" />,
});
