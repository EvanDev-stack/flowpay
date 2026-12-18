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
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime, formatIdr } from "@/lib/format";
import { createMerchantInputSchema } from "@/schemas/workflows-stage2";
import {
  createMerchant,
  getMerchant,
  listMerchants,
  setMerchantStatus,
} from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "ACTIVE", label: "Aktif" },
  { value: "PENDING", label: "Menunggu verifikasi" },
  { value: "SUSPENDED", label: "Ditangguhkan" },
];

type Action = { id: string; action: "suspend" | "activate" };

export function AdminMerchantsPage() {
  return (
    <PageFrame area="admin" pageKey="merchants">
      {({ can }) => <Content canManage={can("admin:merchants:manage")} />}
    </PageFrame>
  );
}

function Content({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [values, setValues] = useState({ name: "", email: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["admin-merchants", page, search, status],
    queryFn: () => listMerchants({ page, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createMerchantInputSchema.safeParse(values);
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
      await createMerchant(parsed.data, intent.key);
      intent.commit();
      toast.success("Merchant terdaftar pada direktori simulasi.");
      setValues({ name: "", email: "" });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin-merchants"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirmAction() {
    if (!action) return;
    setBusy(true);
    try {
      await setMerchantStatus(action.id, action.action, intent.key);
      intent.commit();
      toast.success(
        action.action === "suspend"
          ? "Merchant ditangguhkan (simulasi)."
          : "Merchant diaktifkan kembali (simulasi).",
      );
      setAction(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-merchants"] });
    } catch (caught) {
      toast.error(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.name,
    row.email,
    row.status,
    row.plan ?? "",
    row.transaction_count ?? 0,
    row.total_volume ?? 0,
    row.created_at,
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Direktori merchant pada lingkungan simulasi; pengelolaan status tidak memengaruhi akun
          sungguhan.
        </p>
        <div className="flex gap-2">
          <ExportButton
            filename="admin-merchants"
            headers={["ID", "Nama", "Email", "Status", "Paket", "Transaksi", "Volume", "Dibuat"]}
            rows={exportRows}
          />
          {canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" /> Tambah merchant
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
        statusLabel="Status merchant"
        onReset={() => setPage(1)}
      />

      {list.isPending ? <LoadingState label="Memuat merchant" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada merchant"
          description="Tidak ada merchant yang cocok dengan filter."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Merchant</TableHead>
                  <TableHead>Email kontak</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Volume</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{row.id}</div>
                    </TableCell>
                    <TableCell className="text-xs">{row.email}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIdr(row.total_volume ?? 0)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(row.created_at)}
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
                        {canManage && row.status === "ACTIVE" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => setAction({ id: row.id, action: "suspend" })}
                          >
                            Tangguhkan
                          </Button>
                        ) : null}
                        {canManage && (row.status === "SUSPENDED" || row.status === "PENDING") ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setAction({ id: row.id, action: "activate" })}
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
            <DialogTitle>Tambah merchant</DialogTitle>
            <DialogDescription>
              Catatan direktori simulasi; tidak ada kontrak yang ditandatangani.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            <div className="grid gap-2">
              <Label htmlFor="m-name">Nama merchant</Label>
              <Input
                id="m-name"
                value={values.name}
                aria-invalid={errors["name"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, name: event.target.value }))}
              />
              {errors["name"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["name"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="m-email">Email kontak</Label>
              <Input
                id="m-email"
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
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan…" : "Daftarkan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail merchant"
        description={detailId ?? undefined}
      >
        {detailId ? <MerchantDetail id={detailId} /> : null}
      </DetailSheet>

      <ConfirmDialog
        open={action !== null}
        onOpenChange={(open) => !open && !busy && setAction(null)}
        title={
          action?.action === "suspend"
            ? "Tangguhkan merchant ini?"
            : "Aktifkan kembali merchant ini?"
        }
        description={
          action?.action === "suspend"
            ? "Akses merchant akan dibekukan pada data simulasi; tidak ada perubahan pada sistem pembayaran sungguhan."
            : "Merchant dapat kembali mengakses dashboard simulasi setelah diaktifkan."
        }
        confirmLabel={action?.action === "suspend" ? "Tangguhkan" : "Aktifkan"}
        busy={busy}
        danger={action?.action === "suspend"}
        onConfirm={() => void confirmAction()}
      />
    </div>
  );
}

function MerchantDetail({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: ["admin-merchant", id],
    queryFn: () => getMerchant(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail merchant" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
      <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
      <DetailItem label="Nama" value={row.name} />
      <DetailItem label="Email" value={row.email} />
      <DetailItem label="Paket" value={row.plan ?? "—"} />
      <DetailItem label="Kontak" value={row.contact_name ?? "—"} />
      <DetailItem label="Jumlah transaksi" value={row.transaction_count ?? 0} />
      <DetailItem label="Volume" value={formatIdr(row.total_volume ?? 0)} />
      <DetailItem label="Dibuat" value={formatDateTime(row.created_at)} />
    </dl>
  );
}
