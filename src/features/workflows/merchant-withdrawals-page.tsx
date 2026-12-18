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
import { DetailSheet } from "@/components/workflows/detail-sheet";
import { Pagination } from "@/components/data/pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { DetailItem, ExportButton, StatusBadge } from "@/features/workflows/shared";
import { useIntentKey } from "@/hooks/use-intent-key";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime, formatIdr } from "@/lib/format";
import { merchantWithdrawalInputSchema } from "@/schemas/workflows";
import { createMerchantWithdrawal, listMerchantWithdrawals } from "@/services/withdrawals";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "PENDING_APPROVAL", label: "Menunggu persetujuan" },
  { value: "APPROVED", label: "Disetujui" },
  { value: "PROCESSING", label: "Diproses" },
  { value: "COMPLETED", label: "Selesai" },
  { value: "REJECTED", label: "Ditolak" },
  { value: "FAILED", label: "Gagal" },
];

export function MerchantWithdrawalsPage() {
  return (
    <PageFrame area="merchant" pageKey="withdrawals">
      {({ can }) => <Content canRequest={can("merchant:withdrawals:manage")} />}
    </PageFrame>
  );
}

function Content({ canRequest }: { canRequest: boolean }) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [values, setValues] = useState({ amount: "", bank_account_id: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["merchant-withdrawals", page, search, status],
    queryFn: () => listMerchantWithdrawals({ page, ...(status ? { status } : {}) }),
    retry: false,
  });
  const rows = list.data?.data ?? [];
  const selected = rows.find((row) => row.id === detailId) ?? null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = merchantWithdrawalInputSchema.safeParse({
      amount: Number(values.amount),
      bank_account_id: values.bank_account_id,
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
      await createMerchantWithdrawal(parsed.data, intent.key);
      intent.commit();
      toast.success("Permintaan penarikan diterima (simulasi); dana tidak benar-benar ditransfer.");
      setValues({ amount: "", bank_account_id: "" });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["merchant-withdrawals"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.amount,
    row.fee,
    row.net_amount,
    row.currency,
    row.status,
    row.requested_at,
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Ajuan penarikan pada dasbor simulasi; tidak ada transfer bank atau pencairan dana nyata.
        </p>
        <div className="flex gap-2">
          <ExportButton
            filename="merchant-withdrawals"
            headers={["ID", "Jumlah", "Biaya", "Bersih", "Mata uang", "Status", "Diajukan"]}
            rows={exportRows}
          />
          {canRequest ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" /> Ajukan penarikan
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
        statusLabel="Status penarikan"
        onReset={() => setPage(1)}
      />

      {list.isPending ? <LoadingState label="Memuat penarikan" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Belum ada penarikan"
          description="Ajukan penarikan pertama untuk melihat riwayat di halaman ini."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Rekening</TableHead>
                  <TableHead>Diajukan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.id}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIdr(row.amount)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs">
                      {row.bank_name} {row.bank_account_masked}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(row.requested_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDetailId(row.id)}
                      >
                        Detail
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
            <DialogTitle>Ajukan penarikan</DialogTitle>
            <DialogDescription>
              Simulasi internal: tidak ada instruksi transfer yang dikirim ke bank.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            <div className="grid gap-2">
              <Label htmlFor="wd-amount">Jumlah (IDR)</Label>
              <Input
                id="wd-amount"
                inputMode="decimal"
                value={values.amount}
                aria-invalid={errors["amount"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, amount: event.target.value }))}
              />
              {errors["amount"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["amount"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="wd-bank">ID rekening tersimpan</Label>
              <Input
                id="wd-bank"
                value={values.bank_account_id}
                aria-invalid={errors["bank_account_id"] ? true : undefined}
                onChange={(event) =>
                  setValues((c) => ({ ...c, bank_account_id: event.target.value }))
                }
                placeholder="mis. acct_8f32"
              />
              {errors["bank_account_id"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["bank_account_id"]}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Mengirim…" : "Ajukan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DetailSheet
        open={selected !== null}
        onClose={() => setDetailId(null)}
        title="Detail penarikan"
        description={selected?.id}
      >
        {selected ? (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailItem
              label="ID"
              value={<span className="font-mono text-xs">{selected.id}</span>}
            />
            <DetailItem label="Status" value={<StatusBadge status={selected.status} />} />
            <DetailItem label="Jumlah" value={formatIdr(selected.amount)} />
            <DetailItem label="Biaya proses" value={formatIdr(selected.fee)} />
            <DetailItem label="Diterima merchant" value={formatIdr(selected.net_amount)} />
            <DetailItem
              label="Rekening"
              value={`${selected.bank_name} ${selected.bank_account_masked}`}
            />
            <DetailItem label="Diajukan" value={formatDateTime(selected.requested_at)} />
            {selected.decision_note ? (
              <DetailItem label="Catatan keputusan" value={selected.decision_note} />
            ) : null}
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Detail lengkap timeline tersedia untuk operator persetujuan; baris ini menampilkan
              ringkasan yang diterbitkan backend merchant.
            </p>
          </dl>
        ) : null}
      </DetailSheet>
    </div>
  );
}
