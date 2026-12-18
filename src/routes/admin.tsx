import { createFileRoute } from "@tanstack/react-router";
import { AdminDashboardLayout } from "@/features/layout/dashboard-shell";

export const Route = createFileRoute("/admin")({
  component: AdminDashboardLayout,
});
