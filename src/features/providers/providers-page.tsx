import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { getErrorMessage } from "@/lib/api/errors";
import { zodFieldErrors } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import { merchantProviderUpdateSchema, type Provider } from "@/schemas/workflows";
import { listProviders, updateAdminProvider, updateMerchantProvider } from "@/services/providers";
import type { DashboardArea } from "@/services/resources";

const HEALTH_LABEL: Record<Provider["health_status"], string> = {
  HEALTHY: "Sehat",
  DEGRADED: "Menurun",
  DOWN: "Tidak aktif",
};

export const MerchantProvidersPage = () => <ProvidersPage area="merchant" />;
export const AdminProvidersPage = () => <ProvidersPage area="admin" />;

function ProvidersPage({ area }: { area: DashboardArea }) {
  return (
    <PageFrame area={area} pageKey="providers">
      {({ can }) => <Content area={area} canManage={can(`${area}:providers:manage`)} />}
    </PageFrame>
  );
}

function Content({ area, canManage }: { area: DashboardArea; canManage: boolean }) {
  const queryClient = useQueryClient();
  const queryKey = [`${area}-providers`] as const;
  const providers = useQuery({ queryKey, queryFn: () => listProviders(area), retry: false });
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function run(id: string, action: () => Promise<unknown>, success: string) {
    setBusyId(id);
    setError(null);
    try {
      await action();
      toast.success(success);
      await queryClient.invalidateQueries({ queryKey });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  }

  if (providers.isPending) return <LoadingState label="Memuat provider" />;
  if (providers.isError) return <ErrorState error={providers.error} onRetry={providers.refetch} />;
  const rows = providers.data.data;
  if (rows.length === 0) return <EmptyState title="Belum ada provider" />;

  const active = rows.filter((row) => row.status === "ACTIVE");
  const totalWeight = active.reduce((sum, row) => sum + row.routing_weight, 0);

  return (
    <div className="space-y-4">
      {area === "merchant" && active.length === 0 ? (
        <p
          role="alert"
          className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-sm"
        >
          Tidak ada provider aktif. Pembayaran baru tidak dapat dirutekan sampai Anda mengaktifkan
          minimal satu provider.
        </p>
      ) : null}
      {area === "merchant" ? (
        <p className="text-sm text-muted-foreground">
          Total bobot provider aktif: <span className="font-mono">{totalWeight}</span>. Angka ini
          hanya informasi; backend yang menentukan cara bobot diterapkan pada routing.
        </p>
      ) : null}
      <ActionError message={error} />
      <div className="overflow-x-auto border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Provider</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Kesehatan</TableHead>
              <TableHead>Metode</TableHead>
              {area === "merchant" ? <TableHead>Bobot routing</TableHead> : null}
              <TableHead>Diperbarui</TableHead>
              {canManage ? <TableHead className="text-right">Aksi</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="font-medium">{row.display_name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {row.provider_code}
                    {area === "admin" ? ` · ${row.merchant_id}` : ""}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={row.status === "ACTIVE" ? "default" : "outline"}>
                    {row.status === "ACTIVE" ? "Aktif" : "Nonaktif"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={row.health_status === "HEALTHY" ? "outline" : "destructive"}>
                    {HEALTH_LABEL[row.health_status]}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs">{row.payment_methods.join(", ")}</TableCell>
                {area === "merchant" ? (
                  <TableCell>
                    {canManage ? (
                      <WeightEditor
                        provider={row}
                        busy={busyId === row.id}
                        onSave={(weight) =>
                          run(
                            row.id,
                            () => updateMerchantProvider(row.id, { routing_weight: weight }),
                            "Bobot routing disimpan.",
                          )
                        }
                      />
                    ) : (
                      <span className="font-mono">{row.routing_weight}</span>
                    )}
                  </TableCell>
                ) : null}
                <TableCell className="text-xs">{formatDateTime(row.updated_at)}</TableCell>
                {canManage ? (
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === row.id}
                      onClick={() => {
                        const next = row.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
                        void run(
                          row.id,
                          () =>
                            area === "admin"
                              ? updateAdminProvider(row.id, { status: next })
                              : updateMerchantProvider(row.id, { status: next }),
                          next === "ACTIVE" ? "Provider diaktifkan." : "Provider dinonaktifkan.",
                        );
                      }}
                    >
                      {row.status === "ACTIVE"
                        ? `Nonaktifkan ${row.display_name}`
                        : `Aktifkan ${row.display_name}`}
                    </Button>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!canManage ? (
        <p className="text-xs text-muted-foreground">
          Akun Anda hanya dapat melihat provider. Perubahan memerlukan izin pengelolaan.
        </p>
      ) : null}
    </div>
  );
}

function WeightEditor({
  provider,
  busy,
  onSave,
}: {
  provider: Provider;
  busy: boolean;
  onSave: (weight: number) => void;
}) {
  const [value, setValue] = useState(String(provider.routing_weight));
  const [error, setError] = useState<string | undefined>();
  const inputId = `weight-${provider.id}`;

  function submit() {
    const parsed = merchantProviderUpdateSchema.safeParse({
      routing_weight: value.trim() === "" ? Number.NaN : Number(value),
    });
    if (!parsed.success) {
      setError(zodFieldErrors(parsed.error)["routing_weight"] ?? "Bobot tidak valid.");
      return;
    }
    setError(undefined);
    onSave(Number(value));
  }

  return (
    <div className="flex items-start gap-2">
      <div className="grid gap-1">
        <Input
          id={inputId}
          aria-label={`Bobot ${provider.display_name}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          inputMode="numeric"
          className="w-20"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        {error ? (
          <p id={`${inputId}-error`} role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={busy || value === String(provider.routing_weight)}
        onClick={submit}
        aria-label={`Simpan bobot ${provider.display_name}`}
      >
        Simpan
      </Button>
    </div>
  );
}
