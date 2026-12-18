import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { formatDate, formatDateTime, formatIdr } from "@/lib/format";
import { resolveSettlementInputSchema, type SettlementDetail } from "@/schemas/workflows";
import {
  getSettlement,
  listSettlements,
  reconcileSettlement,
  resolveSettlement,
} from "@/services/settlements";
import type { DashboardArea } from "@/services/resources";

const FILTERS = [
  { value: "", label: "Semua" },
  { value: "DISCREPANCY", label: "Perlu perhatian" },
  { value: "PENDING", label: "Menunggu rekonsiliasi" },
  { value: "MATCHED", label: "Cocok" },
  { value: "RESOLVED", label: "Diselesaikan" },
] as const;

const RECON_LABEL: Record<string, string> = {
  PENDING: "Menunggu",
  MATCHED: "Cocok",
  DISCREPANCY: "Selisih",
  RESOLVED: "Diselesaikan",
};

export const MerchantSettlementsPage = () => <SettlementsPage area="merchant" />;
export const AdminSettlementsPage = () => <SettlementsPage area="admin" />;

function SettlementsPage({ area }: { area: DashboardArea }) {
  return (
    <PageFrame area={area} pageKey="settlements">
      {({ can }) => (
        <Content area={area} canManage={area === "admin" && can("admin:settlements:manage")} />
      )}
    </PageFrame>
  );
}

function ReconBadge({ status }: { status: string }) {
  return (
    <Badge
      variant={status === "DISCREPANCY" ? "destructive" : "outline"}
      className="font-mono text-[0.6875rem]"
    >
      {RECON_LABEL[status] ?? status}
    </Badge>
  );
}

function Content({ area, canManage }: { area: DashboardArea; canManage: boolean }) {
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["settlements", area, filter, page],
    queryFn: () =>
      listSettlements(area, { page, ...(filter ? { reconciliation_status: filter } : {}) }),
    retry: false,
  });

  return (
    <div className="space-y-5">
      <div role="group" aria-label="Filter rekonsiliasi" className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <Button
            key={item.value || "all"}
            type="button"
            size="sm"
            variant={filter === item.value ? "default" : "outline"}
            aria-pressed={filter === item.value}
            onClick={() => {
              setFilter(item.value);
              setPage(1);
            }}
          >
            {item.label}
          </Button>
        ))}
      </div>
      {list.isPending ? <LoadingState label="Memuat settlement" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && list.data.data.length === 0 ? (
        <EmptyState
          title="Tidak ada settlement"
          description="Tidak ada settlement pada filter ini."
        />
      ) : null}
      {list.data && list.data.data.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  {area === "admin" ? <TableHead>Merchant</TableHead> : null}
                  <TableHead>Periode</TableHead>
                  <TableHead className="text-right">Neto</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Rekonsiliasi</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.data.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.id}</TableCell>
                    {area === "admin" ? (
                      <TableCell>{row.merchant_name ?? row.merchant_id}</TableCell>
                    ) : null}
                    <TableCell>
                      {formatDate(row.period_start)} – {formatDate(row.period_end)}
                    </TableCell>
                    <TableCell className="text-right">{formatIdr(row.net_amount)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[0.6875rem]">
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ReconBadge status={row.reconciliation_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`Lihat settlement ${row.id}`}
                        onClick={() => setSelected(row.id)}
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

      <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>Detail settlement</SheetTitle>
            <SheetDescription>{selected}</SheetDescription>
          </SheetHeader>
          {selected ? <DetailPanel area={area} id={selected} canManage={canManage} /> : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DetailPanel({
  area,
  id,
  canManage,
}: {
  area: DashboardArea;
  id: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["settlement", area, id],
    queryFn: () => getSettlement(area, id),
    retry: false,
  });
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote("");
    setNoteError(undefined);
    setError(null);
  }, [id]);

  async function apply(action: () => Promise<SettlementDetail>, message: string) {
    setBusy(true);
    setError(null);
    try {
      queryClient.setQueryData(["settlement", area, id], await action());
      await queryClient.invalidateQueries({ queryKey: ["settlements"] });
      toast.success(message);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  function resolve() {
    const parsed = resolveSettlementInputSchema.safeParse({ note });
    if (!parsed.success) {
      setNoteError(zodFieldErrors(parsed.error)["note"]);
      return;
    }
    setNoteError(undefined);
    void apply(() => resolveSettlement(id, parsed.data), "Selisih diselesaikan.");
  }

  if (detail.isPending) return <LoadingState label="Memuat detail settlement" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  const recon = row.reconciliation;
  const hasDifference = recon.difference !== null && recon.difference !== 0;

  return (
    <div className="space-y-6 px-4 pb-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Item
          label="Periode"
          value={`${formatDate(row.period_start)} – ${formatDate(row.period_end)}`}
        />
        <Item label="Status" value={<Badge variant="outline">{row.status}</Badge>} />
        <Item label="Bruto" value={formatIdr(row.gross_amount)} />
        <Item label="Biaya" value={formatIdr(row.fee_amount)} />
        <Item label="Neto" value={formatIdr(row.net_amount)} />
        <Item label="Jumlah transaksi" value={String(row.transaction_count)} />
        <Item label="Diselesaikan" value={formatDateTime(row.settled_at)} />
      </dl>

      <section
        aria-label="Rekonsiliasi"
        className={`space-y-3 border p-4 ${hasDifference && row.reconciliation_status === "DISCREPANCY" ? "border-destructive" : "border-border"}`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Rekonsiliasi dengan provider</h3>
          <ReconBadge status={row.reconciliation_status} />
        </div>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Item label="Diharapkan" value={formatIdr(recon.expected_amount)} />
          <Item label="Dilaporkan provider" value={formatIdr(recon.provider_reported_amount)} />
          <Item
            label="Selisih"
            value={
              <span className={hasDifference ? "text-destructive" : undefined}>
                {formatIdr(recon.difference)}
              </span>
            }
          />
        </dl>
        <p className="text-xs text-muted-foreground">
          Dicek terakhir {formatDateTime(recon.last_checked_at)}. Angka dihitung dan dijamin oleh
          backend.
        </p>
        {row.resolution ? (
          <p className="border-t border-border pt-3 text-sm">
            <span className="font-semibold">Penyelesaian:</span> {row.resolution.note}
            <span className="block text-xs text-muted-foreground">
              {row.resolution.resolved_by} · {formatDateTime(row.resolution.resolved_at)}
            </span>
          </p>
        ) : null}
      </section>

      <section aria-label="Rincian transaksi">
        <h3 className="mb-2 text-sm font-semibold">Rincian transaksi</h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Transaksi</TableHead>
                <TableHead>Ref. provider</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
                <TableHead className="text-right">Neto</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {row.items.map((item) => (
                <TableRow key={item.transaction_id}>
                  <TableCell className="font-mono text-xs">{item.transaction_id}</TableCell>
                  <TableCell className="font-mono text-xs">{item.provider_reference}</TableCell>
                  <TableCell className="text-right">{formatIdr(item.amount)}</TableCell>
                  <TableCell className="text-right">{formatIdr(item.net_amount)}</TableCell>
                  <TableCell>
                    <ReconBadge status={item.reconciliation_status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <ActionError message={error} />

      {canManage && row.reconciliation_status === "PENDING" ? (
        <Button
          type="button"
          disabled={busy}
          onClick={() => void apply(() => reconcileSettlement(id), "Rekonsiliasi dijalankan.")}
        >
          {busy ? "Memproses…" : "Jalankan rekonsiliasi"}
        </Button>
      ) : null}
      {canManage && row.reconciliation_status === "DISCREPANCY" ? (
        <section
          aria-label="Penyelesaian selisih"
          className="space-y-3 border-t border-border pt-4"
        >
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void apply(() => reconcileSettlement(id), "Rekonsiliasi diulang.")}
          >
            Ulangi rekonsiliasi
          </Button>
          <FormField
            id="resolve-note"
            label="Catatan penyelesaian selisih"
            hint="Jelaskan penyebab dan tindak lanjut (minimal 10 karakter)."
            error={noteError}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            )}
          </FormField>
          <Button type="button" disabled={busy} onClick={resolve}>
            Tandai selisih diselesaikan
          </Button>
        </section>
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
