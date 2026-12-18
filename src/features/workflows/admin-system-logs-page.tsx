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
import { getSystemLog, listSystemLogs } from "@/services/workflows-stage2";

const LEVEL_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua tingkat" },
  { value: "DEBUG", label: "Debug" },
  { value: "INFO", label: "Info" },
  { value: "WARNING", label: "Peringatan" },
  { value: "ERROR", label: "Error" },
];

const LEVEL_TONE: Record<string, string> = {
  ERROR: "text-destructive font-medium",
  WARNING: "text-amber-600 font-medium dark:text-amber-400",
  INFO: "text-foreground",
  DEBUG: "text-muted-foreground",
};

export function AdminSystemLogsPage() {
  return (
    <PageFrame area="admin" pageKey="system-logs">
      {() => <Content />}
    </PageFrame>
  );
}

function Content() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [service, setService] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["admin-system-logs", page, search, level, service],
    queryFn: () =>
      listSystemLogs({
        page,
        search,
        ...(level ? { level } : {}),
        ...(service ? { service } : {}),
      }),
    retry: false,
  });
  const rows = list.data?.data ?? [];
  const services = [...new Set(rows.map((row) => row.service))].sort();

  const exportRows = rows.map((row) => [
    row.id,
    row.level,
    row.service,
    row.message,
    row.trace_id ?? "",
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
        status={level}
        onStatus={(value) => {
          setLevel(value);
          setPage(1);
        }}
        statusOptions={LEVEL_OPTIONS}
        statusLabel="Tingkat log"
        onReset={() => {
          setService("");
          setPage(1);
        }}
        extra={
          <div className="grid gap-2">
            <label htmlFor="log-service">Layanan</label>
            <select
              id="log-service"
              value={service}
              onChange={(event) => {
                setService(event.target.value);
                setPage(1);
              }}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm sm:w-48"
            >
              <option value="">Semua layanan</option>
              {services.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        }
      />
      {list.isPending ? <LoadingState label="Memuat log sistem" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada log"
          description="Tidak ada catatan sistem yang cocok dengan filter."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Tingkat</TableHead>
                  <TableHead>Layanan</TableHead>
                  <TableHead>Pesan</TableHead>
                  <TableHead>Trace</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(row.created_at)}
                    </TableCell>
                    <TableCell className={LEVEL_TONE[row.level] ?? ""}>{row.level}</TableCell>
                    <TableCell className="font-mono text-xs">{row.service}</TableCell>
                    <TableCell className="max-w-72 truncate text-xs">{row.message}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {row.trace_id ?? "—"}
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Pagination
              page={list.data.meta.page}
              totalPages={list.data.meta.total_pages}
              onPageChange={setPage}
            />
            <ExportButton
              filename="system-logs"
              headers={["ID", "Tingkat", "Layanan", "Pesan", "Trace", "Waktu"]}
              rows={exportRows}
            />
          </div>
        </>
      ) : null}

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail log sistem"
        description={detailId ?? undefined}
      >
        {detailId ? <SystemLogDetail id={detailId} /> : null}
      </DetailSheet>
    </div>
  );
}

function SystemLogDetail({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: ["admin-system-log", id],
    queryFn: () => getSystemLog(id),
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
        <DetailItem label="Tingkat" value={row.level} />
        <DetailItem
          label="Layanan"
          value={<span className="font-mono text-xs">{row.service}</span>}
        />
        <DetailItem label="Waktu" value={formatDateTime(row.created_at)} />
        <DetailItem
          label="Trace ID"
          value={<span className="font-mono text-xs">{row.trace_id ?? "—"}</span>}
        />
      </dl>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Pesan</h3>
        <p className="text-sm">{row.message}</p>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Metadata</h3>
        <pre className="max-h-72 overflow-auto rounded border bg-muted p-3 text-xs">
          {row.meta ? JSON.stringify(row.meta, null, 2) : "—"}
        </pre>
      </div>
    </div>
  );
}
