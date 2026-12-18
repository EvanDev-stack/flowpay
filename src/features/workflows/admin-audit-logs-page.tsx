import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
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
import { DetailItem, ExportButton } from "@/features/workflows/shared";
import { formatDateTime } from "@/lib/format";
import { getAuditLog, listAuditLogs } from "@/services/workflows-stage2";

const ACTION_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua tindakan" },
  { value: "CREATE", label: "Pembuatan" },
  { value: "UPDATE", label: "Perubahan" },
  { value: "DELETE", label: "Penghapusan" },
  { value: "AUTH", label: "Autentikasi" },
];

export function AdminAuditLogsPage() {
  return (
    <PageFrame area="admin" pageKey="audit-logs">
      {() => <Content />}
    </PageFrame>
  );
}

function Content() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["admin-audit-logs", page, search],
    queryFn: () => listAuditLogs({ page, search }),
    retry: false,
  });
  const allRows = list.data?.data ?? [];
  const rows = action
    ? allRows.filter((row) => row.action.toUpperCase().includes(action))
    : allRows;

  const exportRows = rows.map((row) => [
    row.id,
    row.actor,
    row.action,
    row.target,
    row.ip_address ?? "",
    row.created_at,
  ]);

  return (
    <div className="space-y-5">
      <FilterBar
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        status={action}
        onStatus={(value) => {
          setAction(value);
          setPage(1);
        }}
        statusOptions={ACTION_OPTIONS}
        statusLabel="Tindakan"
        onReset={() => setPage(1)}
      />
      {list.isPending ? <LoadingState label="Memuat log audit" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada jejak audit"
          description="Tidak ada log yang cocok dengan filter."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Aktor</TableHead>
                  <TableHead>Tindakan</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>IP</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(row.created_at)}
                    </TableCell>
                    <TableCell className="font-medium">{row.actor}</TableCell>
                    <TableCell className="font-mono text-xs">{row.action}</TableCell>
                    <TableCell className="max-w-52 truncate text-xs">{row.target}</TableCell>
                    <TableCell className="font-mono text-xs">{row.ip_address ?? "—"}</TableCell>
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Pagination
              page={list.data.meta.page}
              totalPages={list.data.meta.total_pages}
              onPageChange={setPage}
            />
            <ExportButton
              filename="audit-logs"
              headers={["ID", "Aktor", "Tindakan", "Target", "IP", "Waktu"]}
              rows={exportRows}
            />
          </div>
        </>
      ) : null}

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail jejak audit"
        description={detailId ?? undefined}
        wide
      >
        {detailId ? <AuditDetail id={detailId} /> : null}
      </DetailSheet>
    </div>
  );
}

function AuditDetail({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: ["admin-audit-log", id],
    queryFn: () => getAuditLog(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail log" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Waktu" value={formatDateTime(row.created_at)} />
        <DetailItem label="Aktor" value={row.actor} />
        <DetailItem
          label="Tindakan"
          value={<span className="font-mono text-xs">{row.action}</span>}
        />
        <DetailItem label="Target" value={row.target} />
        <DetailItem label="IP" value={row.ip_address ?? "—"} />
        <DetailItem label="Agen pengguna" value={row.user_agent ?? "—"} />
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Sebelum</h3>
          <pre className="max-h-64 overflow-auto rounded border bg-muted p-3 text-xs">
            {row.before ? JSON.stringify(row.before, null, 2) : "—"}
          </pre>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">Sesudah</h3>
          <pre className="max-h-64 overflow-auto rounded border bg-muted p-3 text-xs">
            {row.after ? JSON.stringify(row.after, null, 2) : "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}
