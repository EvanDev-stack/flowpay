import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatDateTime, formatIdr } from "@/lib/format";
import { listAccounts, listLedger } from "@/services/workflows-stage2";

const TYPE_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua arus" },
  { value: "CREDIT", label: "Masuk (kredit)" },
  { value: "DEBIT", label: "Keluar (debit)" },
];

export function BalancePage() {
  return (
    <PageFrame area="merchant" pageKey="balance">
      {() => <BalanceContent />}
    </PageFrame>
  );
}

function BalanceContent() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [entryType, setEntryType] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const accounts = useQuery({ queryKey: ["accounts"], queryFn: listAccounts, retry: false });
  const ledger = useQuery({
    queryKey: ["ledger", page, search, entryType],
    queryFn: () => listLedger({ page, search, ...(entryType ? { entry_type: entryType } : {}) }),
    retry: false,
  });
  const rows = ledger.data?.data ?? [];
  const selected = rows.find((row) => row.id === detailId) ?? null;

  const exportRows = rows.map((row) => [
    row.id,
    row.entry_type,
    row.currency,
    row.amount,
    row.status,
    row.reference ?? "",
    row.created_at,
  ]);

  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">
        Saldo dan mutasi dilaporkan backend secara read-only; browser tidak menghitung ulang angka.
        Seluruh angka pada halaman ini adalah data simulasi.
      </p>
      {accounts.isPending ? <LoadingState label="Memuat saldo" /> : null}
      {accounts.error ? (
        <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : null}
      {accounts.data ? (
        <section aria-label="Ringkasan saldo" className="grid gap-4 sm:grid-cols-2">
          {accounts.data.data.map((account) => (
            <Card key={account.id}>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {account.account_type === "AVAILABLE" ? "Saldo tersedia" : "Saldo tertahan"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">{formatIdr(account.balance)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Diperbarui {formatDateTime(account.updated_at)} · {account.currency}
                </p>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}

      <section aria-label="Mutasi buku besar" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Mutasi dana</h2>
          <ExportButton
            filename="ledger"
            headers={["ID", "Arus", "Mata uang", "Jumlah", "Status", "Referensi", "Waktu"]}
            rows={exportRows}
          />
        </div>
        <FilterBar
          search={search}
          onSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
          status={entryType}
          onStatus={(value) => {
            setEntryType(value);
            setPage(1);
          }}
          statusOptions={TYPE_OPTIONS}
          statusLabel="Jenis mutasi"
          onReset={() => setPage(1)}
        />
        {ledger.isPending ? <LoadingState label="Memuat mutasi" /> : null}
        {ledger.error ? (
          <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} />
        ) : null}
        {ledger.data && rows.length === 0 ? (
          <EmptyState
            title="Belum ada mutasi"
            description="Belum ada pergerakan pada filter ini."
          />
        ) : null}
        {ledger.data && rows.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Referensi</TableHead>
                    <TableHead>Arus</TableHead>
                    <TableHead className="text-right">Jumlah</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Saldo setelah</TableHead>
                    <TableHead>Waktu</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="font-mono text-xs">{row.reference ?? row.id}</div>
                        <div className="max-w-52 truncate text-xs text-muted-foreground">
                          {row.description}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={row.entry_type === "CREDIT" ? "SUCCESS" : "CANCELLED"}
                          label={row.entry_type}
                        />
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${row.entry_type === "DEBIT" ? "text-destructive" : ""}`}
                      >
                        {row.entry_type === "DEBIT" ? "-" : "+"}
                        {formatIdr(Math.abs(row.amount))}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.status ?? "UNKNOWN"} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.balance_after !== undefined ? formatIdr(row.balance_after) : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(row.created_at)}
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
              page={ledger.data.meta.page}
              totalPages={ledger.data.meta.total_pages}
              onPageChange={setPage}
            />
          </>
        ) : null}
      </section>

      <DetailSheet
        open={selected !== null}
        onClose={() => setDetailId(null)}
        title="Detail mutasi"
        description={selected?.reference ?? selected?.id ?? ""}
      >
        {selected ? (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailItem
              label="ID"
              value={<span className="font-mono text-xs">{selected.id}</span>}
            />
            <DetailItem label="Arus" value={selected.entry_type} />
            <DetailItem label="Jumlah" value={formatIdr(selected.amount)} />
            <DetailItem
              label="Status"
              value={<StatusBadge status={selected.status ?? "UNKNOWN"} />}
            />
            <DetailItem label="Referensi" value={selected.reference ?? "—"} />
            <DetailItem label="Waktu" value={formatDateTime(selected.created_at)} />
            <div className="sm:col-span-2">
              <DetailItem label="Keterangan" value={selected.description ?? "—"} />
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-muted-foreground">
                Mutasi ini dicatat oleh backend; UI hanya menampilkan. Tidak ada dana yang
                dipindahkan dari peramban.
              </p>
            </div>
          </dl>
        ) : null}
      </DetailSheet>
    </div>
  );
}
