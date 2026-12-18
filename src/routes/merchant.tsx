import { createFileRoute } from "@tanstack/react-router";
import { MerchantDashboardLayout } from "@/features/layout/dashboard-shell";

export const Route = createFileRoute("/merchant")({
  component: MerchantDashboardLayout,
});
