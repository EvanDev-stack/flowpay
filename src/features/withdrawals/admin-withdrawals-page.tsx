import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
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
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { Pagination } from "@/components/data/pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { getErrorMessage } from "@/lib/api/errors";
import { zodFieldErrors } from "@/lib/forms";
import { formatDateTime, formatIdr } from "@/lib/format";
import { rejectWithdrawalInputSchema, type WithdrawalDetail } from "@/schemas/workflows";
import {
  approveAdminWithdrawal,
  getAdminWithdrawal,
  listAdminWithdrawals,
  rejectAdminWithdrawal,
} from "@/services/withdrawals";

const FILTERS = [
  { value: "", label: "Semua" },
  { value: "PENDING_APPROVAL", label: "Menunggu persetujuan" },
  { value: "APPROVED", label: "Disetujui" },
  { value: "REJECTED", label: "Ditolak" },
  { value: "COMPLETED", label: "Selesai" },
] as const;

const RISK_LABEL: Record<string, string> = {
  AMOUNT_ABOVE_THRESHOLD: "Nominal di atas ambang batas",
  NEW_BANK_ACCOUNT: "Rekening tujuan baru",
  BANK_ACCOUNT_MISMATCH: "Rekening tidak cocok dengan data merchant",
};

export function AdminWithdrawalsPage() {
  return (
    <PageFrame area="admin" pageKey="withdrawals">
      {({ can }) => <Content canDecide={can("admin:withdrawals:approve")} />}
    </PageFrame>
  );
}

function Content({ canDecide }: { canDecide: boolean }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["admin-withdrawals", status, page],
    queryFn: () => listAdminWithdrawals({ page, ...(status ? { status } : {}) }),
    retry: false,
  });

  return (
    <div className="space-y-5">
      <div role="group" aria-label="Filter status penarikan" className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Button
            key={filter.value || "all"}
            type="button"
            size="sm"
            variant={status === filter.value ? "default" : "outline"}
            aria-pressed={status === filter.value}
            onClick={() => {
              setStatus(filter.value);
              setPage(1);
            }}
          >
            {filter.label}
          </Button>
        ))}
      </div>
      {list.isPending ? <LoadingState label="Memuat penarikan" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && list.data.data.length === 0 ? (
        <EmptyState
          title="Tidak ada penarikan"
          description="Tidak ada penarikan pada filter ini."
        />
      ) : null}
      {list.data && list.data.data.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Merchant</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Diajukan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.data.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.id}</TableCell>
                    <TableCell>{row.merchant_name ?? row.merchant_id}</TableCell>
                    <TableCell className="text-right">{formatIdr(row.amount)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[0.6875rem]">
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDateTime(row.requested_at)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`Tinjau penarikan ${row.id}`}
                        onClick={() => setSelectedId(row.id)}
                      >
                        Tinjau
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

      <Sheet open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Detail penarikan</SheetTitle>
            <SheetDescription>{selectedId}</SheetDescription>
          </SheetHeader>
          {selectedId ? <WithdrawalDetailPanel id={selectedId} canDecide={canDecide} /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function WithdrawalDetailPanel({ id, canDecide }: { id: string; canDecide: boolean }) {
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["admin-withdrawal", id],
    queryFn: () => getAdminWithdrawal(id),
    retry: false,
  });
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote("");
    setReason("");
    setReasonError(undefined);
    setConfirming(false);
    setError(null);
  }, [id]);

  async function afterDecision(updated: WithdrawalDetail, message: string) {
    queryClient.setQueryData(["admin-withdrawal", id], updated);
    await queryClient.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    toast.success(message);
  }

  async function approve() {
    setBusy(true);
    setError(null);
    try {
      const trimmed = note.trim();
      await afterDecision(
        await approveAdminWithdrawal(id, trimmed ? { note: trimmed } : {}),
        "Penarikan disetujui.",
      );
      setConfirming(false);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    const parsed = rejectWithdrawalInputSchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(zodFieldErrors(parsed.error)["reason"]);
      return;
    }
    setReasonError(undefined);
    setBusy(true);
    setError(null);
    try {
      await afterDecision(await rejectAdminWithdrawal(id, parsed.data), "Penarikan ditolak.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  if (detail.isPending) return <LoadingState label="Memuat detail penarikan" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  const pending = row.status === "PENDING_APPROVAL";

  return (
    <div className="space-y-6 px-4 pb-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Item label="Merchant" value={row.merchant_name ?? row.merchant_id} />
        <Item label="Status" value={<Badge variant="outline">{row.status}</Badge>} />
        <Item label="Jumlah" value={formatIdr(row.amount)} />
        <Item label="Biaya" value={formatIdr(row.fee)} />
        <Item label="Diterima merchant" value={formatIdr(row.net_amount)} />
        <Item label="Saldo tersedia" value={formatIdr(row.available_balance)} />
        <Item label="Bank tujuan" value={`${row.bank_name} ${row.bank_account_masked}`} />
        <Item label="Diajukan" value={formatDateTime(row.requested_at)} />
      </dl>

      {row.risk_flags.length > 0 ? (
        <section
          aria-label="Penanda risiko"
          className="border-l-2 border-destructive bg-destructive/5 p-3"
        >
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle aria-hidden="true" className="size-4 text-destructive" /> Penanda risiko
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {row.risk_flags.map((flag) => (
              <li key={flag}>{RISK_LABEL[flag] ?? flag}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Riwayat">
        <h3 className="mb-2 text-sm font-semibold">Riwayat</h3>
        <ol className="space-y-2 border-l border-border pl-4 text-sm">
          {row.timeline.map((entry, index) => (
            <li key={`${entry.status}-${index}`}>
              <span className="font-mono text-xs">{entry.status}</span>
              <span className="text-muted-foreground">
                {" "}
                · {formatDateTime(entry.at)} · {entry.actor}
              </span>
              {entry.note ? <p className="text-muted-foreground">{entry.note}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      <ActionError message={error} />

      {pending && canDecide ? (
        <section aria-label="Keputusan" className="space-y-4 border-t border-border pt-4">
          <FormField id="approve-note" label="Catatan persetujuan (opsional)">
            {(control) => (
              <Textarea
                {...control}
                maxLength={500}
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </FormField>
          {confirming ? (
            <div className="space-y-2 border border-border p-3 text-sm">
              <p>
                Setujui penarikan <strong>{formatIdr(row.amount)}</strong> untuk{" "}
                {row.merchant_name ?? row.merchant_id}? Dana akan diteruskan ke pembayaran.
              </p>
              <div className="flex gap-2">
                <Button type="button" disabled={busy} onClick={() => void approve()}>
                  {busy ? "Memproses…" : "Ya, setujui"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  Batal
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" disabled={busy} onClick={() => setConfirming(true)}>
              Setujui penarikan
            </Button>
          )}
          <FormField id="reject-reason" label="Alasan penolakan" error={reasonError}>
            {(control) => (
              <Textarea
                {...control}
                maxLength={500}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </FormField>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void reject()}>
            Tolak penarikan
          </Button>
        </section>
      ) : null}
      {pending && !canDecide ? (
        <p className="border-t border-border pt-4 text-sm text-muted-foreground">
          Akun Anda hanya dapat melihat penarikan ini. Persetujuan memerlukan izin tambahan.
        </p>
      ) : null}
      {!pending && row.decision_note ? (
        <p className="border-t border-border pt-4 text-sm">
          <span className="font-semibold">Catatan keputusan:</span> {row.decision_note}
        </p>
      ) : null}
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
