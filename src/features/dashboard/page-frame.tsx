import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/states/states";
import { PermissionNotice } from "@/features/layout/dashboard-shell";
import { usePageAccess } from "@/hooks/use-page-access";
import type { DashboardArea } from "@/services/resources";

export function PageFrame({
  area,
  pageKey,
  actions,
  children,
}: {
  area: DashboardArea;
  pageKey: string;
  actions?: ReactNode;
  children: (access: ReturnType<typeof usePageAccess>) => ReactNode;
}) {
  const access = usePageAccess(area, pageKey);
  if (!access.definition || access.loading) return <LoadingState label="Memuat area dashboard" />;
  if (!access.allowed) return <PermissionNotice />;
  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-primary/30 text-primary">
              PROPOSED API
            </Badge>
            <span className="font-mono text-[11px] text-muted-foreground">
              {area === "merchant" ? "MERCHANT" : "ADMIN"}
            </span>
          </div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{access.definition.title}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {access.definition.description}
          </p>
        </div>
        {actions}
      </header>
      {children(access)}
    </div>
  );
}

/** Inline error for a failed user action (as opposed to a failed page load). */
export function ActionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-sm">
      {message}
    </p>
  );
}
