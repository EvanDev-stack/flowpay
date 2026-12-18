import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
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
import { ConfirmDialog } from "@/components/workflows/confirm-dialog";
import { DetailSheet } from "@/components/workflows/detail-sheet";
import { Pagination } from "@/components/data/pagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { PageFrame } from "@/features/dashboard/page-frame";
import { DetailItem, ExportButton, StatusBadge } from "@/features/workflows/shared";
import { useIntentKey } from "@/hooks/use-intent-key";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/format";
import {
  acknowledgeSecurityEvent,
  getSecurityEvent,
  listSecurityEvents,
} from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "OPEN", label: "Terbuka" },
  { value: "ACKNOWLEDGED", label: "Ditangani" },
  { value: "RESOLVED", label: "Selesai" },
];

const SEVERITY_LABEL: Record<string, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  CRITICAL: "Kritis",
};

export function AdminSecurityPage() {
  return (
    <PageFrame area="admin" pageKey="security">
      {({ can }) => <Content canManage={can("admin:security:manage")} />}
    </PageFrame>
  );
}

function Content({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [ackId, setAckId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["admin-security-events", page, search, status, severity],
    queryFn: () => listSecurityEvents({ page, search, ...(status ? { status } : {}) }),
    retry: false,
  });
  const allRows = list.data?.data ?? [];
  const rows = severity ? allRows.filter((row) => row.severity === severity) : allRows;

  async function confirmAcknowledge() {
    if (!ackId) return;
    setBusy(true);
    try {
      await acknowledgeSecurityEvent(ackId, intent.key);
      intent.commit();
      toast.success("Peristiwa ditandai ditangani (simulasi).");
      setAckId(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-security-events"] });
    } catch (caught) {
      toast.error(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.severity,
    row.event_type,
    row.status,
    row.actor ?? "",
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
        status={status}
        onStatus={(value) => {
          setStatus(value);
          setPage(1);
        }}
        statusOptions={STATUS_OPTIONS}
        statusLabel="Status peristiwa"
        onReset={() => {
          setSeverity("");
          setPage(1);
        }}
        extra={
          <div className="grid gap-2">
            <label htmlFor="security-severity">Tingkat keparahan</label>
            <select
              id="security-severity"
              value={severity}
              onChange={(event) => {
                setSeverity(event.target.value);
                setPage(1);
              }}
              className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm sm:w-48"
            >
              <option value="">Semua tingkat</option>
              {Object.entries(SEVERITY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        }
      />
      {list.isPending ? <LoadingState label="Memuat peristiwa keamanan" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada peristiwa"
          description="Tidak ada peristiwa yang cocok dengan filter."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Peristiwa</TableHead>
                  <TableHead>Tingkat</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Lokasi</TableHead>
                  <TableHead>Waktu</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.event_type}</div>
                      <div className="font-mono text-xs text-muted-foreground">{row.id}</div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={row.severity}
                        label={SEVERITY_LABEL[row.severity] ?? row.severity}
                      />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs">{row.location ?? "—"}</TableCell>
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
                        {canManage && row.status === "OPEN" ? (
                          <Button type="button" size="sm" onClick={() => setAckId(row.id)}>
                            Tangani
                          </Button>
                        ) : null}
                      </div>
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
              filename="security-events"
              headers={["ID", "Tingkat", "Peristiwa", "Status", "Aktor", "Waktu"]}
              rows={exportRows}
            />
          </div>
        </>
      ) : null}
      {!canManage ? (
        <p className="text-sm text-muted-foreground">
          Akun Anda hanya memantau peristiwa ini; penandaan tangani memerlukan izin kelola keamanan.
        </p>
      ) : null}

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail peristiwa keamanan"
        description={detailId ?? undefined}
      >
        {detailId ? (
          <SecurityDetail
            id={detailId}
            canManage={canManage}
            onAcknowledge={(id) => {
              setDetailId(null);
              setAckId(id);
            }}
          />
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={ackId !== null}
        onOpenChange={(open) => !open && !busy && setAckId(null)}
        title="Tandai peristiwa sudah ditangani?"
        description="Status berubah pada rekaman simulasi dan aktor dicatat sebagai penangan."
        confirmLabel="Tangani peristiwa"
        busy={busy}
        danger={false}
        onConfirm={() => void confirmAcknowledge()}
      />
    </div>
  );
}

function SecurityDetail({
  id,
  canManage,
  onAcknowledge,
}: {
  id: string;
  canManage: boolean;
  onAcknowledge: (id: string) => void;
}) {
  const detail = useQuery({
    queryKey: ["admin-security-event", id],
    queryFn: () => getSecurityEvent(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail peristiwa" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
        <DetailItem label="Peristiwa" value={row.event_type} />
        <DetailItem label="Tingkat" value={SEVERITY_LABEL[row.severity] ?? row.severity} />
        <DetailItem label="Aktor" value={row.actor ?? "—"} />
        <DetailItem label="Lokasi" value={row.location ?? "—"} />
        <DetailItem label="Waktu" value={formatDateTime(row.created_at)} />
        <DetailItem
          label="Penangan"
          value={
            row.acknowledged_at
              ? `${row.acknowledged_by ?? "—"} · ${formatDateTime(row.acknowledged_at)}`
              : "—"
          }
        />
        {row.detail ? (
          <div className="sm:col-span-2">
            <DetailItem label="Keterangan" value={row.detail} />
          </div>
        ) : null}
      </dl>
      {canManage && row.status === "OPEN" ? (
        <Button type="button" onClick={() => onAcknowledge(row.id)}>
          Tandai ditangani
        </Button>
      ) : null}
    </div>
  );
}
