import { useQuery } from "@tanstack/react-query";
import { getDashboardSession } from "@/services/auth";

export function useDashboardSession() {
  return useQuery({
    queryKey: ["dashboard-session"],
    queryFn: getDashboardSession,
    retry: false,
    staleTime: 30_000,
  });
}
