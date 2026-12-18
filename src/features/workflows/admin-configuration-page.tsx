import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, ErrorState, LoadingState, SuccessMessage } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { useIntentKey } from "@/hooks/use-intent-key";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/format";
import { listConfiguration, saveConfiguration } from "@/services/workflows-stage2";

const GROUP_LABEL: Record<string, string> = {
  general: "Umum",
  payout: "Pencairan dana",
  security: "Keamanan",
  audit: "Audit",
};

export function AdminConfigurationPage() {
  return (
    <PageFrame area="admin" pageKey="configuration">
      {({ can }) => <Content canManage={can("admin:configuration:manage")} />}
    </PageFrame>
  );
}

function Content({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const intent = useIntentKey();
  const list = useQuery({
    queryKey: ["admin-configuration"],
    queryFn: () => listConfiguration(),
    retry: false,
  });
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const rows = list.data?.data ?? [];
  const groups = [...new Set(rows.map((row) => row.group))];

  function setValue(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Object.keys(values).length === 0) {
      setError("Tidak ada perubahan nilai yang dikirim.");
      return;
    }
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      await saveConfiguration(values, intent.key);
      intent.commit();
      setSaved(true);
      toast.success("Konfigurasi tersimpan (simulasi).");
      setValues({});
      await queryClient.invalidateQueries({ queryKey: ["admin-configuration"] });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">
        Nilai konfigurasi disimpan pada backend simulasi dan tidak mengubah kebijakan sistem
        sungguhan.
      </p>
      {list.isPending ? <LoadingState label="Memuat konfigurasi" /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && rows.length === 0 ? (
        <EmptyState
          title="Belum ada konfigurasi"
          description="Backend belum mengirim entri konfigurasi."
        />
      ) : null}
      {list.data && rows.length > 0 ? (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <ActionError message={error} />
          {saved ? <SuccessMessage>Konfigurasi tersimpan.</SuccessMessage> : null}
          {groups.map((group) => (
            <Card key={group}>
              <CardHeader>
                <CardTitle className="text-base">{GROUP_LABEL[group] ?? group}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-5 sm:grid-cols-2">
                {rows
                  .filter((row) => row.group === group)
                  .map((row) => (
                    <div key={row.key} className="grid gap-2">
                      <Label htmlFor={`cfg-${row.key}`}>{row.key}</Label>
                      {row.value_type === "boolean" ? (
                        <NativeSelect
                          id={`cfg-${row.key}`}
                          disabled={!canManage}
                          defaultValue={values[row.key] ?? row.value}
                          onChange={(event) => setValue(row.key, event.target.value)}
                        >
                          <option value="true">Aktif</option>
                          <option value="false">Nonaktif</option>
                        </NativeSelect>
                      ) : row.options?.length ? (
                        <NativeSelect
                          id={`cfg-${row.key}`}
                          disabled={!canManage}
                          defaultValue={values[row.key] ?? row.value}
                          onChange={(event) => setValue(row.key, event.target.value)}
                        >
                          {row.options.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </NativeSelect>
                      ) : (
                        <Input
                          id={`cfg-${row.key}`}
                          disabled={!canManage}
                          defaultValue={values[row.key] ?? row.value}
                          onChange={(event) => setValue(row.key, event.target.value)}
                        />
                      )}
                      {row.description ? (
                        <p className="text-xs text-muted-foreground">{row.description}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">
                        Diperbarui {formatDateTime(row.updated_at)}
                        {row.updated_by ? ` · oleh ${row.updated_by}` : ""}
                      </p>
                    </div>
                  ))}
              </CardContent>
            </Card>
          ))}
          {canManage ? (
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={busy || Object.keys(values).length === 0}>
                {busy ? "Menyimpan…" : "Simpan perubahan"}
              </Button>
              {Object.keys(values).length > 0 ? (
                <span className="text-xs text-muted-foreground">
                  {Object.keys(values).length} entri berubah
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Akun Anda hanya membaca konfigurasi ini; perubahan memerlukan izin kelola konfigurasi.
            </p>
          )}
        </form>
      ) : null}
    </div>
  );
}
