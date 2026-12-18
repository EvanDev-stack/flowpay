import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FilterBar, type FilterOption } from "@/components/workflows/filter-bar";
import { DetailSheet } from "@/components/workflows/detail-sheet";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { PageFrame } from "@/features/dashboard/page-frame";
import { DetailItem, StatusBadge } from "@/features/workflows/shared";
import { getPaymentMethod, listPaymentMethods } from "@/services/workflows-stage2";

const STATUS_OPTIONS: FilterOption[] = [
  { value: "", label: "Semua status" },
  { value: "ACTIVE", label: "Aktif" },
  { value: "INACTIVE", label: "Nonaktif" },
];

export function PaymentMethodsPage() {
  return (
    <PageFrame area="merchant" pageKey="payment-methods">
      {() => <PaymentMethodsContent />}
    </PageFrame>
  );
}

function PaymentMethodsContent() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["payment-methods", search, status],
    queryFn: () => listPaymentMethods({ page: 1, search, status }),
    retry: false,
  });
  const rows = list.data?.data ?? [];

  return (
    <div className="space-y-5">
      <FilterBar
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        statusOptions={STATUS_OPTIONS}
        statusLabel="Ketersediaan"
        onReset={() => {}}
      />
      {list.isPending ? <LoadingState label="Memuat metode pembayaran" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Tidak ada metode"
          description="Tidak ada metode pembayaran yang cocok dengan filter ini."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => (
            <Card key={row.id}>
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
                <CardTitle className="text-base">{row.method}</CardTitle>
                <StatusBadge status={row.status} />
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Biaya</span>
                  <span className="font-medium text-foreground">
                    {row.fee_percent !== undefined ? `${row.fee_percent}%` : "—"}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Penyelesaian</span>
                  <span className="font-medium text-foreground">{row.settlement_delay ?? "—"}</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDetailId(row.id)}
                >
                  Lihat detail
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <DetailSheet
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        title="Detail metode pembayaran"
        description={detailId ?? undefined}
      >
        {detailId ? <MethodDetail id={detailId} /> : null}
      </DetailSheet>
    </div>
  );
}

function MethodDetail({ id }: { id: string }) {
  const detail = useQuery({
    queryKey: ["payment-method", id],
    queryFn: () => getPaymentMethod(id),
    retry: false,
  });
  if (detail.isPending) return <LoadingState label="Memuat detail metode" />;
  if (detail.error)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const row = detail.data;
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <DetailItem label="Kode" value={<span className="font-mono text-xs">{row.id}</span>} />
      <DetailItem label="Status" value={<StatusBadge status={row.status} />} />
      <DetailItem label="Mata uang" value={row.currency ?? "IDR"} />
      <DetailItem
        label="Biaya"
        value={row.fee_percent !== undefined ? `${row.fee_percent}%` : "—"}
      />
      <DetailItem label="Penyelesaian" value={row.settlement_delay ?? "—"} />
      <DetailItem label="Batas saldo" value="Tidak ada batas khusus (simulasi)" />
      <div className="sm:col-span-2">
        <DetailItem label="Catatan integrasi" value={row.instructions ?? "—"} />
      </div>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        Metode ini bersifat katalog terbaca; perubahan routing memerlukan halaman Provider dan
        persetujuan backend. Angka di atas tidak menggerakkan dana nyata.
      </p>
    </dl>
  );
}
