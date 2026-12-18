import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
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
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FilterBar, type FilterOption } from "@/components/workflows/filter-bar";
import { ConfirmDialog } from "@/components/workflows/confirm-dialog";
import { DetailSheet } from "@/components/workflows/detail-sheet";
import { Pagination } from "@/components/data/pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { DetailItem, ExportButton, StatusBadge } from "@/features/workflows/shared";
import { useIntentKey } from "@/hooks/use-intent-key";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/format";
import { createAdminUserInputSchema } from "@/schemas/workflows-stage2";
import {
  createAdminUser,
  getAdminUser,
  listAdminUsers,
  updateAdminUser,
} from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "ACTIVE", label: "Aktif" },
  { value: "SUSPENDED", label: "Ditangguhkan" },
  { value: "INVITED", label: "Undangan terkirim" },
];

export function AdminUsersPage() {
  return (
    <PageFrame area="admin" pageKey="users">
      {({ can }) => <Content canManage={can("admin:users:manage")} />}
    </PageFrame>
  );
}

function Content({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const session = useDashboardSession();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [values, setValues] = useState({ email: "", role: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusAction, setStatusAction] = useState<{
    id: string;
    status: "ACTIVE" | "SUSPENDED";
  } | null>(null);

  const list = useQuery({
    queryKey: ["admin-users", page, search, status],
    queryFn: () => listAdminUsers({ page, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createAdminUserInputSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      await createAdminUser(parsed.data, intent.key);
      intent.commit();
      toast.success("Undangan pengguna dibuat (simulasi).");
      setValues({ email: "", role: "" });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirmStatus() {
    if (!statusAction) return;
    setBusy(true);
    try {
      await updateAdminUser(statusAction.id, { status: statusAction.status });
      toast.success(
        statusAction.status === "SUSPENDED"
          ? "Akun ditangguhkan (simulasi)."
          : "Akun diaktifkan kembali (simulasi).",
      );
      setStatusAction(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (caught) {
      toast.error(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.email,
    row.role,
    row.status,
    (row.permissions ?? []).join("|"),
    row.created_at,
  ]);
  const currentEmail = session.data?.email;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Akun dan peran pada dasbor internal; perubahan tidak mengubah identitas sungguhan
          pengguna.
        </p>
        <div className="flex gap-2">
          <ExportButton
            filename="admin-users"
            headers={["ID", "Email", "Peran", "Status", "Izin", "Dibuat"]}
            rows={exportRows}
          />
          {canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" /> Tambah pengguna
            </Button>
          ) : null}
        </div>
      </div>

      <FilterBar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setPage(1);
        }}
        statusOptions={STATUS_OPTIONS}
        statusLabel="Status akun"
        onReset={() => setPage(1)}
      />

      {list.isPending ? <LoadingState label="Memuat pengguna" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada pengguna"
          description="Belum ada akun yang cocok dengan filter."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Aktif terakhir</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.email}</div>
                      {row.email === currentEmail ? (
                        <div className="text-xs text-muted-foreground">Anda saat ini</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{row.role}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.last_active_at ? formatDateTime(row.last_active_at) : "Belum pernah"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setDetailId(row.id)}
                        >
                          Detail
                        </Button>
                        {canManage && row.email !== currentEmail && row.status === "ACTIVE" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => setStatusAction({ id: row.id, status: "SUSPENDED" })}
                          >
                            Tangguhkan
                          </Button>
                        ) : null}
                        {canManage && row.email !== currentEmail && row.status === "SUSPENDED" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setStatusAction({ id: row.id, status: "ACTIVE" })}
                          >
                            Aktifkan
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination
            page={list.data.meta.page}
            totalPages={list.data.meta.total_pages}
            onPageChange={setPage}
          />
        </>
      ) : null}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah pengguna</DialogTitle>
            <DialogDescription>
              Undangan dibuat pada data simulasi tanpa email keluar.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            <div className="grid gap-2">
              <Label htmlFor="u-email">Email</Label>
              <Input
                id="u-email"
                type="email"
                value={values.email}
                aria-invalid={errors["email"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, email: event.target.value }))}
              />
              {errors["email"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["email"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="u-role">Peran</Label>
              <Input
                id="u-role"
                value={values.role}
                placeholder="mis. admin, auditor, staff"
                aria-invalid={errors["role"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, role: event.target.value }))}
              />
              {errors["role"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["role"]}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan…" : "Kirim undangan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail pengguna"
        description={detailId ?? undefined}
      >
        {detailId ? <UserDetail id={detailId} canManage={canManage} /> : null}
      </DetailSheet>

      <ConfirmDialog
        open={statusAction !== null}
        onOpenChange={(open) => !open && !busy && setStatusAction(null)}
        title={
          statusAction?.status === "SUSPENDED"
            ? "Tangguhkan akun ini?"
            : "Aktifkan kembali akun ini?"
        }
        description="Perubahan berlaku pada direktori akun simulasi; pengguna tidak dapat masuk hingga status berubah."
        confirmLabel={statusAction?.status === "SUSPENDED" ? "Tangguhkan" : "Aktifkan"}
        busy={busy}
        danger={statusAction?.status === "SUSPENDED"}
        onConfirm={() => void confirmStatus()}
      />
    </div>
  );
}

function UserDetail({ id, canManage }: { id: string; canManage: boolean }) {
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["admin-user", id],
    queryFn: () => getAdminUser(id),
    retry: false,
  });
  const [role, setRole] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    if (role.trim().length < 2) {
      setError("Peran minimal 2 karakter.");
      return;
    }
    setBusy(true);
    try {
      await updateAdminUser(id, { role: role.trim() });
      setSaved(true);
      toast.success("Peran diperbarui (simulasi).");
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      await detail.refetch();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (detail.isPending) return <LoadingState label="Memuat detail pengguna" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
        <DetailItem label="Email" value={row.email} />
        <DetailItem label="Peran" value={<span className="font-mono text-xs">{row.role}</span>} />
        <DetailItem label="Dibuat" value={formatDateTime(row.created_at)} />
        <DetailItem
          label="Aktif terakhir"
          value={row.last_active_at ? formatDateTime(row.last_active_at) : "Belum pernah"}
        />
        <div className="sm:col-span-2">
          <DetailItem
            label="Izin"
            value={
              row.permissions?.length ? (
                <ul className="mt-1 flex flex-wrap gap-1">
                  {row.permissions.map((permission) => (
                    <li key={permission} className="rounded border px-2 py-0.5 font-mono text-xs">
                      {permission}
                    </li>
                  ))}
                </ul>
              ) : (
                "—"
              )
            }
          />
        </div>
      </dl>
      {canManage ? (
        <form onSubmit={saveRole} className="grid gap-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Ubah peran</h3>
          <ActionError message={error} />
          {saved ? (
            <p role="status" className="text-sm text-muted-foreground">
              Peran tersimpan.
            </p>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor="user-role-edit">Peran baru</Label>
            <NativeSelect
              id="user-role-edit"
              defaultValue={row.role}
              onChange={(event) => setRole(event.target.value)}
            >
              <option value={row.role}>{row.role}</option>
              <option value="admin">admin</option>
              <option value="auditor">auditor</option>
              <option value="staff">staff</option>
            </NativeSelect>
          </div>
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Menyimpan…" : "Simpan peran"}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
