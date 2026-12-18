import { useQuery } from "@tanstack/react-query";
import { getOverview, getRecords, type DashboardArea } from "@/services/resources";
import type { ProposedList, ProposedOverview, ProposedRecord } from "@/types/proposed";

export function useDashboardResource(
  area: DashboardArea,
  page: string,
  overview: boolean,
  filters: { page: number; search?: string; status?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: ["dashboard-resource", area, page, overview, filters],
    queryFn: async (): Promise<ProposedList<ProposedRecord> | ProposedOverview> => {
      if (overview) return await getOverview(area, page);
      return await getRecords(area, page, {
        page: filters.page,
        page_size: 10,
        ...(filters.search ? { search: filters.search } : {}),
        ...(filters.status ? { status: filters.status } : {}),
      });
    },
    enabled,
    retry: 1,
    staleTime: 15_000,
  });
}
