import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { PermissionMatrix } from "@/features/team/permission-matrix";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { getErrorMessage } from "@/lib/api/errors";
import type { AdminRole } from "@/schemas/workflows";
import { getAdminPermissionCatalog, listAdminRoles, updateAdminRole } from "@/services/team";

const ROLES_KEY = ["admin-roles"] as const;
const CATALOG_KEY = ["admin-permission-catalog"] as const;

export function AdminRolesPage() {
  return (
    <PageFrame area="admin" pageKey="roles">
      {({ can }) => <RolesContent canManage={can("admin:roles:manage")} />}
    </PageFrame>
  );
}

function RolesContent({ canManage }: { canManage: boolean }) {
  const roles = useQuery({ queryKey: ROLES_KEY, queryFn: listAdminRoles, retry: false });
  const catalog = useQuery({
    queryKey: CATALOG_KEY,
    queryFn: getAdminPermissionCatalog,
    retry: false,
  });
  if (roles.isPending || catalog.isPending) return <LoadingState label="Memuat peran" />;
  if (roles.isError) return <ErrorState error={roles.error} onRetry={roles.refetch} />;
  if (catalog.isError) return <ErrorState error={catalog.error} onRetry={catalog.refetch} />;
  if (roles.data.data.length === 0) return <EmptyState title="Belum ada peran" />;
  return (
    <div className="space-y-6">
      {roles.data.data.map((role) => (
        <RoleCard
          key={role.id}
          role={role}
          catalog={catalog.data.permissions}
          canManage={canManage}
        />
      ))}
    </div>
  );
}

function RoleCard({
  role,
  catalog,
  canManage,
}: {
  role: AdminRole;
  catalog: Parameters<typeof PermissionMatrix>[0]["catalog"];
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const session = useDashboardSession();
  const [permissions, setPermissions] = useState<string[]>(role.permissions);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const editable = canManage && !role.is_system;
  const dirty =
    permissions.length !== role.permissions.length ||
    permissions.some((key) => !role.permissions.includes(key));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateAdminRole(role.id, { permissions });
      toast.success("Izin peran disimpan.");
      await queryClient.invalidateQueries({ queryKey: ROLES_KEY });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 border border-border p-4" aria-label={`Peran ${role.label}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{role.label}</h2>
        <Badge variant="outline">{role.user_count} pengguna</Badge>
        {role.is_system ? (
          <Badge variant="secondary">Peran sistem · tidak dapat diubah</Badge>
        ) : null}
      </div>
      <PermissionMatrix
        idPrefix={`role-${role.id}`}
        catalog={catalog}
        selected={permissions}
        actorPermissions={session.data?.permissions ?? []}
        disabled={!editable || busy}
        onChange={setPermissions}
      />
      <ActionError message={error} />
      {editable ? (
        <Button disabled={!dirty || busy} onClick={() => void save()}>
          Simpan izin {role.label}
        </Button>
      ) : null}
    </section>
  );
}
