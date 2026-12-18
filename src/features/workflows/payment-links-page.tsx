import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Plus } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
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
import { formatDateTime, formatIdr } from "@/lib/format";
import { createPaymentLinkInputSchema } from "@/schemas/workflows-stage2";
import {
  cancelPaymentLink,
  createPaymentLink,
  getPaymentLink,
  listPaymentLinks,
} from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "ACTIVE", label: "Aktif" },
  { value: "PAID", label: "Dibayar" },
  { value: "EXPIRED", label: "Kedaluwarsa" },
  { value: "CANCELLED", label: "Dibatalkan" },
];

export function PaymentLinksPage() {
  return (
    <PageFrame area="merchant" pageKey="payment-links">
      {() => <PaymentLinksContent />}
    </PageFrame>
  );
}

function PaymentLinksContent() {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [values, setValues] = useState({ name: "", amount: "", description: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["payment-links", page, search, status],
    queryFn: () => listPaymentLinks({ page, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createPaymentLinkInputSchema.safeParse({
      name: values.name,
      amount: Number(values.amount),
      ...(values.description.trim() ? { description: values.description.trim() } : {}),
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      await createPaymentLink(parsed.data, intent.key);
      intent.commit();
      toast.success("Tautan pembayaran diterbitkan (simulasi).");
      setValues({ name: "", amount: "", description: "" });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["payment-links"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.name,
    row.currency,
    row.amount,
    row.status,
    row.clicks ?? 0,
    row.paid_count ?? 0,
    row.created_at,
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Tautan yang diterbitkan hanya data simulasi; tidak ada pembayaran sungguhan.
        </p>
        <div className="flex gap-2">
          <ExportButton
            filename="payment-links"
            headers={["ID", "Nama", "Mata uang", "Jumlah", "Status", "Klik", "Dibayar", "Dibuat"]}
            rows={exportRows}
          />
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" /> Terbitkan tautan
          </Button>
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
        onReset={() => setPage(1)}
      />

      {list.isPending ? <LoadingState label="Memuat tautan pembayaran" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Belum ada tautan"
          description="Terbitkan tautan pertama untuk melihat datanya di sini."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Penggunaan</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-56 truncate font-medium">{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIdr(row.amount)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.clicks ?? 0} klik · {row.paid_count ?? 0} dibayar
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
            page={list.data.meta.page}
            totalPages={list.data.meta.total_pages}
            onPageChange={setPage}
          />
        </>
      ) : null}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Terbitkan tautan pembayaran</DialogTitle>
            <DialogDescription>
              Payload simulasi; kunci idempotensi diterbitkan ulang untuk setiap intent baru.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            <div className="grid gap-2">
              <Label htmlFor="link-name">Nama tautan</Label>
              <Input
                id="link-name"
                value={values.name}
                aria-invalid={errors["name"] ? true : undefined}
                aria-describedby={errors["name"] ? "link-name-error" : undefined}
                onChange={(event) => setValues((c) => ({ ...c, name: event.target.value }))}
                placeholder="mis. Paket November"
              />
              {errors["name"] ? (
                <p id="link-name-error" role="alert" className="text-xs text-destructive">
                  {errors["name"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="link-amount">Jumlah (IDR)</Label>
              <Input
                id="link-amount"
                inputMode="decimal"
                value={values.amount}
                aria-invalid={errors["amount"] ? true : undefined}
                aria-describedby={errors["amount"] ? "link-amount-error" : undefined}
                onChange={(event) => setValues((c) => ({ ...c, amount: event.target.value }))}
                placeholder="250000"
              />
              {errors["amount"] ? (
                <p id="link-amount-error" role="alert" className="text-xs text-destructive">
                  {errors["amount"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="link-description">Deskripsi (opsional)</Label>
              <Textarea
                id="link-description"
                rows={3}
                value={values.description}
                onChange={(event) => setValues((c) => ({ ...c, description: event.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Mengirim…" : "Terbitkan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail tautan pembayaran"
        description={detailId ?? undefined}
      >
        {detailId ? (
          <LinkDetail
            id={detailId}
            onCancel={(id) => {
              setDetailId(null);
              setCancelId(id);
            }}
            canCancel
          />
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={cancelId !== null}
        onOpenChange={(open) => !open && !busy && setCancelId(null)}
        title="Batalkan tautan ini?"
        description="Tautan yang dibatalkan tidak dapat dibuka lagi. Tindakan ini dicatat pada log audit simulasi."
        confirmLabel="Batalkan tautan"
        busy={busy}
        onConfirm={() => {
          if (cancelId) void confirmCancel(cancelId);
        }}
      />
    </div>
  );

  async function confirmCancel(id: string) {
    setBusy(true);
    try {
      await cancelPaymentLink(id, intent.key);
      intent.commit();
      toast.success("Tautan dibatalkan (simulasi).");
      setCancelId(null);
      await queryClient.invalidateQueries({ queryKey: ["payment-links"] });
    } catch (caught) {
      toast.error(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
}

function LinkDetail({
  id,
  onCancel,
  canCancel,
}: {
  id: string;
  onCancel: (id: string) => void;
  canCancel: boolean;
}) {
  const detail = useQuery({
    queryKey: ["payment-link", id],
    queryFn: () => getPaymentLink(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail tautan" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  const cancellable = canCancel && (row.status === "ACTIVE" || row.status === "PENDING");
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
        <DetailItem label="Nama" value={row.name} />
        <DetailItem label="Jumlah" value={formatIdr(row.amount)} />
        <DetailItem label="Dibuat" value={formatDateTime(row.created_at)} />
        <DetailItem label="Kedaluwarsa" value={formatDateTime(row.expires_at)} />
        <DetailItem
          label="URL pembayaran (contoh)"
          value={
            <span className="inline-flex items-center gap-1 font-mono text-xs">
              <ExternalLink aria-hidden="true" />
              https://pay.example.invalid/{row.url_path ?? row.id}
            </span>
          }
        />
        <DetailItem
          label="Penggunaan"
          value={`${row.clicks ?? 0} klik · ${row.paid_count ?? 0} dibayar`}
        />
      </dl>
      {row.description ? <DetailItem label="Deskripsi" value={row.description} /> : null}
      {cancellable ? (
        <Button type="button" variant="destructive" onClick={() => onCancel(row.id)}>
          Batalkan tautan
        </Button>
      ) : null}
    </div>
  );
}
