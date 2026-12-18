import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { PageFrame } from "@/features/dashboard/page-frame";
import { DetailItem, ExportButton, StatusBadge } from "@/features/workflows/shared";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime, formatIdr } from "@/lib/format";
import { getTransaction, listTransactions } from "@/services/workflows-stage2";
import type { DashboardArea } from "@/services/resources";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "SUCCESS", label: "Berhasil" },
  { value: "PENDING", label: "Menunggu" },
  { value: "FAILED", label: "Gagal" },
  { value: "EXPIRED", label: "Kedaluwarsa" },
];

const METHOD_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua metode" },
  { value: "QRIS", label: "QRIS" },
  { value: "BANK_TRANSFER", label: "Transfer bank" },
  { value: "E_WALLET", label: "E-wallet" },
  { value: "CREDIT_CARD", label: "Kartu kredit" },
];

export function TransactionsPage({ area }: { area: DashboardArea }) {
  return (
    <PageFrame area={area} pageKey="transactions">
      {() => <TransactionsContent area={area} />}
    </PageFrame>
  );
}

function TransactionsContent({ area }: { area: DashboardArea }) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const list = useQuery({
    queryKey: ["transactions", area, page, search, status, method],
    queryFn: () => listTransactions(area, { page, search, status, method }),
    retry: false,
  });

  const rows = list.data?.data ?? [];
  const toggle = (id: string) =>
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const exportRows = rows.map((row) => [
    row.id,
    row.merchant_name ?? row.merchant_id ?? "",
    row.payment_method ?? row.method ?? "",
    row.currency,
    row.amount,
    row.status,
    row.created_at,
  ]);

  return (
    <div className="space-y-5">
      <FilterBar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
          setChecked(new Set());
        }}
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setPage(1);
          setChecked(new Set());
        }}
        statusOptions={STATUS_OPTIONS}
        statusLabel="Status transaksi"
        onReset={() => {
          setMethod("");
          setChecked(new Set());
        }}
        extra={
          <div className="grid gap-2">
            <label htmlFor="tx-method">Metode</label>
            <select
              id="tx-method"
              value={method}
              onChange={(event) => {
                setMethod(event.target.value);
                setPage(1);
              }}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm sm:w-48"
            >
              {METHOD_OPTIONS.map((option) => (
                <option key={option.value || "all"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Data simulasi dari backend PROPOSED; tidak ada pembayaran nyata.
        </p>
        <ExportButton
          filename={`transactions-${area}`}
          headers={["ID", "Merchant", "Metode", "Mata uang", "Jumlah", "Status", "Waktu"]}
          rows={exportRows}
          label={checked.size ? `Ekspor ${checked.size} terpilih` : "Ekspor halaman"}
        />
      </div>

      {list.isPending ? <LoadingState label="Memuat transaksi" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada transaksi"
          description="Tidak ada transaksi yang cocok dengan filter ini."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <span className="sr-only">Pilih semua</span>
                  </TableHead>
                  <TableHead>ID</TableHead>
                  {area === "admin" ? <TableHead>Merchant</TableHead> : null}
                  <TableHead>Metode</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Waktu</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Pilih transaksi ${row.id}`}
                        checked={checked.has(row.id)}
                        onCheckedChange={() => toggle(row.id)}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{row.id}</TableCell>
                    {area === "admin" ? (
                      <TableCell>{row.merchant_name ?? row.merchant_id ?? "—"}</TableCell>
                    ) : null}
                    <TableCell>{row.payment_method ?? row.method ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIdr(row.amount)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(row.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`Lihat detail transaksi ${row.id}`}
                        onClick={() => setSelectedId(row.id)}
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

      <DetailSheet
        open={selectedId !== null}
        onClose={() => setSelectedId(null)}
        title="Detail transaksi"
        description={selectedId ?? undefined}
      >
        {selectedId ? <TransactionDetail area={area} id={selectedId} /> : null}
      </DetailSheet>
    </div>
  );
}

function TransactionDetail({ area, id }: { area: DashboardArea; id: string }) {
  const detail = useQuery({
    queryKey: ["transaction", area, id],
    queryFn: () => getTransaction(area, id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail transaksi" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
      <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
      <DetailItem label="Jumlah" value={formatIdr(row.amount)} />
      <DetailItem label="Mata uang" value={row.currency} />
      <DetailItem label="Metode" value={row.payment_method ?? row.method ?? "—"} />
      <DetailItem label="Waktu" value={formatDateTime(row.created_at)} />
      {area === "admin" ? (
        <DetailItem label="Merchant" value={row.merchant_name ?? row.merchant_id ?? "—"} />
      ) : null}
      {row.reference ? <DetailItem label="Referensi" value={row.reference} /> : null}
      {row.failure_reason ? (
        <DetailItem
          label="Alasan gagal"
          value={<span className="text-destructive">{row.failure_reason}</span>}
        />
      ) : null}
    </dl>
  );
}
