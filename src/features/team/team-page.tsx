import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormField } from "@/components/forms/form-field";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { PermissionMatrix } from "@/features/team/permission-matrix";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { getErrorMessage } from "@/lib/api/errors";
import { zodFieldErrors } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import { inviteTeamMemberInputSchema, type TeamMember } from "@/schemas/workflows";
import {
  getMerchantPermissionCatalog,
  inviteTeamMember,
  listTeam,
  removeTeamMember,
  updateTeamMember,
} from "@/services/team";

const TEAM_KEY = ["merchant-team"] as const;
const CATALOG_KEY = ["merchant-permission-catalog"] as const;

const STATUS_LABEL: Record<TeamMember["status"], string> = {
  ACTIVE: "Aktif",
  INVITED: "Diundang",
  SUSPENDED: "Ditangguhkan",
};

export function TeamPage() {
  return (
    <PageFrame area="merchant" pageKey="team">
      {({ can }) => <TeamContent canManage={can("merchant:team:manage")} />}
    </PageFrame>
  );
}

function TeamContent({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const session = useDashboardSession();
  const actorPermissions = session.data?.permissions ?? [];
  const team = useQuery({ queryKey: TEAM_KEY, queryFn: listTeam, retry: false });
  const catalog = useQuery({
    queryKey: CATALOG_KEY,
    queryFn: getMerchantPermissionCatalog,
    retry: false,
    enabled: canManage,
  });
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function act(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      toast.success(success);
      await queryClient.invalidateQueries({ queryKey: TEAM_KEY });
      return true;
    } catch (caught) {
      setError(getErrorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (team.isPending) return <LoadingState label="Memuat tim" />;
  if (team.isError) return <ErrorState error={team.error} onRetry={team.refetch} />;
  const rows = team.data.data;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {canManage ? (
          <Button
            onClick={() => {
              setError(null);
              setInviteOpen(true);
            }}
          >
            <UserPlus className="size-4" /> Undang anggota
          </Button>
        ) : null}
      </div>
      <ActionError message={error} />
      {rows.length === 0 ? (
        <EmptyState title="Belum ada anggota tim" />
      ) : (
        <div className="overflow-x-auto border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Anggota</TableHead>
                <TableHead>Peran</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Terakhir aktif</TableHead>
                {canManage ? <TableHead className="text-right">Aksi</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>
                    <div className="font-medium">{member.display_name ?? member.email}</div>
                    <div className="text-xs text-muted-foreground">{member.email}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{member.role}</TableCell>
                  <TableCell>
                    <Badge variant={member.status === "ACTIVE" ? "default" : "outline"}>
                      {STATUS_LABEL[member.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {member.last_active_at ? formatDateTime(member.last_active_at) : "—"}
                  </TableCell>
                  {canManage ? (
                    <TableCell className="space-x-2 text-right">
                      {member.role === "OWNER" ? (
                        <span className="text-xs text-muted-foreground">Dilindungi</span>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setError(null);
                              setEditing(member);
                            }}
                            aria-label={`Ubah ${member.email}`}
                          >
                            Ubah
                          </Button>
                          {member.status !== "INVITED" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              aria-label={`${member.status === "SUSPENDED" ? "Aktifkan kembali" : "Tangguhkan"} ${member.email}`}
                              onClick={() =>
                                void act(
                                  () =>
                                    updateTeamMember(member.id, {
                                      status:
                                        member.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED",
                                    }),
                                  member.status === "SUSPENDED"
                                    ? "Anggota diaktifkan kembali."
                                    : "Anggota ditangguhkan.",
                                )
                              }
                            >
                              {member.status === "SUSPENDED" ? "Aktifkan kembali" : "Tangguhkan"}
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="destructive"
                            aria-label={`Hapus ${member.email}`}
                            onClick={() => setRemoving(member)}
                          >
                            Hapus
                          </Button>
                        </>
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        roles={catalog.data?.roles.filter((role) => role.key !== "OWNER") ?? []}
        onInvite={async (input) => {
          const ok = await act(() => inviteTeamMember(input), "Undangan dikirim.");
          if (ok) setInviteOpen(false);
          return ok;
        }}
        error={error}
        busy={busy}
      />

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {editing ? (
            <EditMember
              key={editing.id}
              member={editing}
              roles={catalog.data?.roles.filter((role) => role.key !== "OWNER") ?? []}
              catalog={catalog.data?.permissions ?? []}
              actorPermissions={actorPermissions}
              busy={busy}
              error={error}
              onSave={async (input) => {
                const ok = await act(
                  () => updateTeamMember(editing.id, input),
                  "Perubahan anggota disimpan.",
                );
                if (ok) setEditing(null);
              }}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus anggota tim?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.email} akan kehilangan akses ke akun merchant ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = removing;
                setRemoving(null);
                if (target)
                  void act(() => removeTeamMember(target.id), "Anggota dihapus dari tim.");
              }}
            >
              Hapus anggota
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  roles,
  onInvite,
  error,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: { key: string; label: string }[];
  onInvite: (input: { email: string; role: string }) => Promise<boolean>;
  error: string | null;
  busy: boolean;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = inviteTeamMemberInputSchema.safeParse({ email, role });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    if (await onInvite(parsed.data)) {
      setEmail("");
      setRole("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Undang anggota tim</DialogTitle>
            <DialogDescription>
              Anggota baru hanya menerima izin dari peran yang dipilih.
            </DialogDescription>
          </DialogHeader>
          <FormField id="invite-email" label="Email" error={errors["email"]}>
            {(props) => (
              <Input
                {...props}
                type="email"
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </FormField>
          <FormField id="invite-role" label="Peran" error={errors["role"]}>
            {(props) => (
              <NativeSelect
                {...props}
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="">Pilih peran</option>
                {roles.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    {entry.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <ActionError message={error} />
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              Kirim undangan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditMember({
  member,
  roles,
  catalog,
  actorPermissions,
  busy,
  error,
  onSave,
}: {
  member: TeamMember;
  roles: { key: string; label: string; permissions: string[] }[];
  catalog: Parameters<typeof PermissionMatrix>[0]["catalog"];
  actorPermissions: readonly string[];
  busy: boolean;
  error: string | null;
  onSave: (input: { role?: string; permissions?: string[] }) => Promise<void>;
}) {
  const [role, setRole] = useState<string>(member.role);
  const [permissions, setPermissions] = useState<string[]>(member.permissions);

  function chooseRole(next: string) {
    setRole(next);
    const preset = roles.find((entry) => entry.key === next);
    if (preset) setPermissions(preset.permissions.filter((key) => actorPermissions.includes(key)));
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>Ubah anggota</SheetTitle>
        <SheetDescription>{member.email}</SheetDescription>
      </SheetHeader>
      <div className="space-y-5 px-4">
        <FormField id="edit-role" label="Peran">
          {(props) => (
            <NativeSelect
              {...props}
              value={role}
              onChange={(event) => chooseRole(event.target.value)}
            >
              {roles.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <PermissionMatrix
          idPrefix="member-perm"
          catalog={catalog}
          selected={permissions}
          actorPermissions={actorPermissions}
          disabled={busy}
          onChange={setPermissions}
        />
        <ActionError message={error} />
      </div>
      <SheetFooter>
        <Button disabled={busy} onClick={() => void onSave({ role, permissions })}>
          Simpan perubahan
        </Button>
      </SheetFooter>
    </>
  );
}
