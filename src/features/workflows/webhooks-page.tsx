import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Webhook } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { zodFieldErrors } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import { webhookConfigInputSchema } from "@/schemas/workflows-stage2";
import {
  getWebhookEvent,
  listWebhookEvents,
  retryWebhookEvent,
  saveWebhookConfig,
} from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "SUCCESS", label: "Terkirim" },
  { value: "FAILED", label: "Gagal" },
  { value: "QUEUED", label: "Antre" },
];

export function WebhooksPage() {
  return (
    <PageFrame area="merchant" pageKey="webhooks">
      {({ can }) => <WebhooksContent canManage={can("merchant:webhooks:manage")} />}
    </PageFrame>
  );
}

function WebhooksContent({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [retryId, setRetryId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["webhook-events", page, search, status],
    queryFn: () => listWebhookEvents({ page, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  const exportRows = rows.map((row) => [
    row.id,
    row.event_type,
    row.delivery_status,
    row.attempts,
    row.last_status_code ?? "",
    row.created_at,
  ]);

  async function confirmRetry() {
    if (!retryId) return;
    setBusy(true);
    setActionError(null);
    try {
      await retryWebhookEvent(retryId, intent.key);
      intent.commit();
      toast.success("Pengiriman webhook dijadwalkan ulang (simulasi).");
      setRetryId(null);
      await queryClient.invalidateQueries({ queryKey: ["webhook-events"] });
    } catch (caught) {
      setActionError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <WebhookConfigForm canManage={canManage} />
      <section aria-label="Riwayat pengiriman event" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Riwayat pengiriman</h2>
          <ExportButton
            filename="webhook-events"
            headers={["ID", "Event", "Status", "Percobaan", "Kode HTTP", "Waktu"]}
            rows={exportRows}
          />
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
          statusLabel="Status pengiriman"
          onReset={() => setPage(1)}
        />
        <ActionError message={actionError} />
        {list.isPending ? <LoadingState label="Memuat event webhook" /> : null}
        {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
        {list.data && rows.length === 0 ? (
          <EmptyState
            title="Belum ada event"
            description="Event pengiriman webhook akan muncul di sini saat terjadi."
          />
        ) : null}
        {list.data && rows.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Percobaan</TableHead>
                    <TableHead>Waktu</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <div className="font-mono text-xs">{row.event_type}</div>
                        <div className="max-w-52 truncate text-xs text-muted-foreground">
                          {row.id}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={row.delivery_status} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.attempts}</TableCell>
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
              page={list.data.meta.page}
              totalPages={list.data.meta.total_pages}
              onPageChange={setPage}
            />
          </>
        ) : null}
      </section>

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail event webhook"
        description={detailId ?? undefined}
      >
        {detailId ? (
          <WebhookEventDetail
            id={detailId}
            canManage={canManage}
            onRetry={(id) => {
              setDetailId(null);
              setRetryId(id);
            }}
          />
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={retryId !== null}
        onOpenChange={(open) => !open && !busy && setRetryId(null)}
        title="Coba ulang pengiriman ini?"
        description="Event yang gagal akan dikirim ulang ke endpoint terkonfigurasi pada lingkungan simulasi; tidak ada callback luar yang dikirim."
        confirmLabel="Kirim ulang"
        busy={busy}
        danger={false}
        onConfirm={() => void confirmRetry()}
      />
    </div>
  );
}

function WebhookConfigForm({ canManage }: { canManage: boolean }) {
  const [url, setUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = webhookConfigInputSchema.safeParse({ webhook_url: url });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      await saveWebhookConfig(parsed.data);
      setSaved(true);
      toast.success("Konfigurasi webhook tersimpan (simulasi).");
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Webhook aria-hidden="true" className="size-4" /> Endpoint notifikasi
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="grid gap-4 sm:max-w-xl">
          <ActionError message={error} />
          <div className="grid gap-2">
            <Label htmlFor="webhook-url">URL webhook (https)</Label>
            <Input
              id="webhook-url"
              type="url"
              disabled={!canManage || busy}
              value={url}
              aria-invalid={errors["webhook_url"] ? true : undefined}
              aria-describedby={errors["webhook_url"] ? "webhook-url-error" : undefined}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.invalid/hooks/flowpay"
            />
            {errors["webhook_url"] ? (
              <p id="webhook-url-error" role="alert" className="text-xs text-destructive">
                {errors["webhook_url"]}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!canManage || busy}>
              {busy ? "Menyimpan…" : "Simpan konfigurasi"}
            </Button>
            {saved ? (
              <span className="text-sm text-muted-foreground" role="status">
                Konfigurasi tersimpan pada simulasi.
              </span>
            ) : null}
            {!canManage ? (
              <p className="text-xs text-muted-foreground">
                Akun Anda hanya melihat konfigurasi ini; simpan memerlukan izin kelola webhook.
              </p>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function WebhookEventDetail({
  id,
  canManage,
  onRetry,
}: {
  id: string;
  canManage: boolean;
  onRetry: (id: string) => void;
}) {
  const detail = useQuery({
    queryKey: ["webhook-event", id],
    queryFn: () => getWebhookEvent(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail event" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  const retryable = canManage && row.delivery_status === "FAILED";
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Status" value={<StatusBadge status={row.delivery_status} />} />
        <DetailItem label="Event" value={row.event_type} />
        <DetailItem label="Percobaan" value={row.attempts} />
        <DetailItem label="Kode HTTP" value={row.last_status_code ?? "—"} />
        <DetailItem label="Waktu" value={formatDateTime(row.created_at)} />
        {row.last_attempt_at ? (
          <DetailItem label="Percobaan terakhir" value={formatDateTime(row.last_attempt_at)} />
        ) : null}
      </dl>
      {row.error_message ? (
        <DetailItem
          label="Pesan error"
          value={<span className="text-destructive">{row.error_message}</span>}
        />
      ) : null}
      {row.payload_preview ? (
        <DetailItem
          label="Pratinjau payload"
          value={
            <pre className="overflow-x-auto rounded border bg-muted p-2 text-xs">
              {row.payload_preview}
            </pre>
          }
        />
      ) : null}
      {retryable ? (
        <Button type="button" variant="outline" onClick={() => onRetry(row.id)}>
          Kirim ulang event ini
        </Button>
      ) : null}
    </div>
  );
}
