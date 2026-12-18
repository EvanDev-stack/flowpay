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
import { createPaymentRequestInputSchema } from "@/schemas/workflows-stage2";
import {
  cancelPaymentRequest,
  createPaymentRequest,
  getPaymentRequest,
  listPaymentRequests,
} from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "PENDING", label: "Menunggu" },
  { value: "PAID", label: "Dibayar" },
  { value: "OVERDUE", label: "Jatuh tempo" },
  { value: "CANCELLED", label: "Dibatalkan" },
];

export function PaymentRequestsPage() {
  return (
    <PageFrame area="merchant" pageKey="payment-requests">
      {() => <PaymentRequestsContent />}
    </PageFrame>
  );
}

function PaymentRequestsContent() {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [values, setValues] = useState({ customer_email: "", amount: "", description: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const list = useQuery({
    queryKey: ["payment-requests", page, search, status],
    queryFn: () => listPaymentRequests({ page, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createPaymentRequestInputSchema.safeParse({
      customer_email: values.customer_email,
      amount: Number(values.amount),
      description: values.description,
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      await createPaymentRequest(parsed.data, intent.key);
      intent.commit();
      toast.success("Permintaan pembayaran dikirim (simulasi).");
      setValues({ customer_email: "", amount: "", description: "" });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["payment-requests"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancel(id: string) {
    setBusy(true);
    try {
      await cancelPaymentRequest(id, intent.key);
      intent.commit();
      toast.success("Permintaan dibatalkan (simulasi).");
      setCancelId(null);
      await queryClient.invalidateQueries({ queryKey: ["payment-requests"] });
    } catch (caught) {
      toast.error(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const exportRows = rows.map((row) => [
    row.id,
    row.customer_email,
    row.currency,
    row.amount,
    row.status,
    row.created_at,
    row.due_at ?? "",
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Tagihan simulasi kepada pelanggan; tidak ada faktur atau pembayaran nyata.
        </p>
        <div className="flex gap-2">
          <ExportButton
            filename="payment-requests"
            headers={["ID", "Email", "Mata uang", "Jumlah", "Status", "Dibuat", "Jatuh tempo"]}
            rows={exportRows}
          />
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" /> Buat permintaan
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

      {list.isPending ? <LoadingState label="Memuat permintaan pembayaran" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Belum ada permintaan"
          description="Buat permintaan pertama untuk ditampilkan di sini."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pelanggan</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Jatuh tempo</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.customer_email}</div>
                      {row.description ? (
                        <div className="max-w-56 truncate text-xs text-muted-foreground">
                          {row.description}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIdr(row.amount)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(row.due_at)}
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
            <DialogTitle>Buat permintaan pembayaran</DialogTitle>
            <DialogDescription>
              Permintaan ini hanya data simulasi pada dashboard pengembang.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <ActionError message={error} />
            <div className="grid gap-2">
              <Label htmlFor="req-email">Email pelanggan</Label>
              <Input
                id="req-email"
                type="email"
                value={values.customer_email}
                aria-invalid={errors["customer_email"] ? true : undefined}
                aria-describedby={errors["customer_email"] ? "req-email-error" : undefined}
                onChange={(event) =>
                  setValues((c) => ({ ...c, customer_email: event.target.value }))
                }
              />
              {errors["customer_email"] ? (
                <p id="req-email-error" role="alert" className="text-xs text-destructive">
                  {errors["customer_email"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="req-amount">Jumlah (IDR)</Label>
              <Input
                id="req-amount"
                inputMode="decimal"
                value={values.amount}
                aria-invalid={errors["amount"] ? true : undefined}
                aria-describedby={errors["amount"] ? "req-amount-error" : undefined}
                onChange={(event) => setValues((c) => ({ ...c, amount: event.target.value }))}
              />
              {errors["amount"] ? (
                <p id="req-amount-error" role="alert" className="text-xs text-destructive">
                  {errors["amount"]}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="req-description">Deskripsi</Label>
              <Textarea
                id="req-description"
                rows={3}
                value={values.description}
                aria-invalid={errors["description"] ? true : undefined}
                onChange={(event) => setValues((c) => ({ ...c, description: event.target.value }))}
              />
              {errors["description"] ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors["description"]}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Mengirim…" : "Kirim permintaan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail permintaan pembayaran"
        description={detailId ?? undefined}
      >
        {detailId ? (
          <RequestDetail
            id={detailId}
            onCancel={(id) => {
              setDetailId(null);
              setCancelId(id);
            }}
          />
        ) : null}
      </DetailSheet>

      <ConfirmDialog
        open={cancelId !== null}
        onOpenChange={(open) => !open && !busy && setCancelId(null)}
        title="Batalkan permintaan ini?"
        description="Permintaan yang dibatalkan tidak lagi menunggu pembayaran pelanggan."
        confirmLabel="Batalkan permintaan"
        busy={busy}
        onConfirm={() => {
          if (cancelId) void confirmCancel(cancelId);
        }}
      />
    </div>
  );
}

function RequestDetail({ id, onCancel }: { id: string; onCancel: (id: string) => void }) {
  const detail = useQuery({
    queryKey: ["payment-request", id],
    queryFn: () => getPaymentRequest(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail permintaan" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  const cancellable = row.status === "PENDING" || row.status === "OVERDUE";
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DetailItem label="ID" value={<span className="font-mono text-xs">{row.id}</span>} />
        <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
        <DetailItem label="Email" value={row.customer_email} />
        <DetailItem label="Jumlah" value={formatIdr(row.amount)} />
        <DetailItem label="Dibuat" value={formatDateTime(row.created_at)} />
        <DetailItem label="Jatuh tempo" value={formatDateTime(row.due_at)} />
        {row.paid_at ? <DetailItem label="Dibayar" value={formatDateTime(row.paid_at)} /> : null}
      </dl>
      {row.description ? <DetailItem label="Deskripsi" value={row.description} /> : null}
      {cancellable ? (
        <Button type="button" variant="destructive" onClick={() => onCancel(row.id)}>
          Batalkan permintaan
        </Button>
      ) : null}
    </div>
  );
}
