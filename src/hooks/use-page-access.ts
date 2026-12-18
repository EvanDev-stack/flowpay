import { getDashboardPage } from "@/config/dashboard-pages";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { sessionHasPermission, sessionSatisfies } from "@/lib/auth/permissions";
import type { DashboardArea } from "@/services/resources";

/** Resolves page access and per-action permissions from the backend-issued session. */
export function usePageAccess(area: DashboardArea, pageKey: string) {
  const session = useDashboardSession();
  const definition = getDashboardPage(area, pageKey);
  const loading = session.isPending || !session.data;
  const allowed = definition ? sessionSatisfies(session.data, definition.permission) : false;
  return {
    definition,
    loading,
    allowed,
    /** UI visibility only; the backend still authorizes the call and may answer 403. */
    can: (permission: string) => sessionHasPermission(session.data, permission),
  };
}
