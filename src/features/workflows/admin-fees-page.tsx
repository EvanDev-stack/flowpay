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
import { DetailSheet } from "@/components/workflows/detail-sheet";
import { Pagination } from "@/components/data/pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { DetailItem, ExportButton, StatusBadge } from "@/features/workflows/shared";
import { useIntentKey } from "@/hooks/use-intent-key";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/format";
import { createFeeRuleInputSchema } from "@/schemas/workflows-stage2";
import { createFeeRule, getFeeRule, listFees, updateFeeRule } from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "ACTIVE", label: "Aktif" },
  { value: "INACTIVE", label: "Nonaktif" },
];

export function AdminFeesPage() {
  return (
    <PageFrame area="admin" pageKey="fees">
      {({ can }) => <Content canManage={can("admin:fees:manage")} />}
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
  const [createOpen, setCreateOpen] = useState(false);
  const [values, setValues] = useState({ merchant_id: "", rate: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["admin-fees", page, search, status],
    queryFn: () => listFees({ page, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createFeeRuleInputSchema.safeParse({
      merchant_id: values.merchant_id,
      rate: Number(values.rate),
    });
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
      await createFeeRule(parsed.data, intent.key);
      intent.commit();
      toast.success("Aturan biaya dibuat (simulasi).");
      setValues({ merchant_id: "", rate: "" });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin-fees"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.merchant_id,
    row.rate,
    row.fixed_fee ?? "",
    row.status,
    row.created_at,
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Tarif ditampilkan untuk kebijakan platform; tidak ada pemotongan dana sungguhan.
        </p>
        <div className="flex gap-2">
          <ExportButton
            filename="admin-fees"
            headers={["ID", "Merchant", "Tarif (%)", "Biaya tetap", "Status", "Dibuat"]}
            rows={exportRows}
          />
          {canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" /> Buat aturan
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
        statusLabel="Status aturan"
        onReset={() => setPage(1)}
      />

      {list.isPending ? <LoadingState label="Memuat aturan biaya" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada aturan biaya"
          description="Belum ada aturan yang cocok dengan filter."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Merchant</TableHead>
                  <TableHead className="text-right">Tarif</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Diperbarui</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.merchant_id}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.rate}%</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.updated_at
                        ? formatDateTime(row.updated_at)
                        : formatDateTime(row.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDetailId(row.id)}
                      >
                        Detail / Ubah
                      </Button>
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
            <DialogTitle>Buat aturan biaya</DialogTitle>
            <DialogDescription>Tarif dalam persen (0–100) untuk data simulasi.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            <div className="grid gap-2">
              <Label htmlFor="fee-merchant">ID merchant</Label>
              <Input
                id="fee-merchant"
                value={values.merchant_id}
                aria-invalid={errors["merchant_id"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, merchant_id: event.target.value }))}
              />
              {errors["merchant_id"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["merchant_id"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fee-rate">Tarif (%)</Label>
              <Input
                id="fee-rate"
                inputMode="decimal"
                value={values.rate}
                aria-invalid={errors["rate"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, rate: event.target.value }))}
                placeholder="mis. 1.9"
              />
              {errors["rate"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["rate"]}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Menyimpan…" : "Buat aturan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Aturan biaya"
        description={detailId ?? undefined}
      >
        {detailId ? <FeeDetail id={detailId} canManage={canManage} /> : null}
      </DetailSheet>
    </div>
  );
}

function FeeDetail({ id, canManage }: { id: string; canManage: boolean }) {
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["admin-fee", id],
    queryFn: () => getFeeRule(id),
    retry: false,
  });
  const [rate, setRate] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      await updateFeeRule(id, {
        ...(rate.trim() ? { rate: Number(rate) } : {}),
        ...(status ? { status: status as "ACTIVE" | "INACTIVE" } : {}),
      });
      setSaved(true);
      toast.success("Aturan biaya diperbarui (simulasi).");
      await queryClient.invalidateQueries({ queryKey: ["admin-fees"] });
      await detail.refetch();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (detail.isPending) return <LoadingState label="Memuat aturan biaya" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
        <DetailItem label="Merchant" value={row.merchant_id} />
        <DetailItem label="Tarif" value={`${row.rate}%`} />
        <DetailItem label="Biaya tetap" value={row.fixed_fee ?? "—"} />
        <DetailItem label="Dibuat" value={formatDateTime(row.created_at)} />
      </dl>
      {canManage ? (
        <form onSubmit={save} className="grid gap-4 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Ubah aturan</h3>
          <ActionError message={error} />
          {saved ? (
            <p role="status" className="text-sm text-muted-foreground">
              Perubahan tersimpan.
            </p>
          ) : null}
          <div className="grid gap-2">
            <Label htmlFor="edit-fee-rate">Tarif baru (%)</Label>
            <Input
              id="edit-fee-rate"
              inputMode="decimal"
              defaultValue={row.rate}
              onChange={(event) => setRate(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-fee-status">Status</Label>
            <NativeSelect
              id="edit-fee-status"
              defaultValue={row.status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="ACTIVE">Aktif</option>
              <option value="INACTIVE">Nonaktif</option>
            </NativeSelect>
          </div>
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Menyimpan…" : "Simpan perubahan"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Akun Anda hanya melihat aturan ini.</p>
      )}
    </div>
  );
}
