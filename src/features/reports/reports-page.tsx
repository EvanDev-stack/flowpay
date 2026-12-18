import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useState, type FormEvent } from "react";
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
import { FormField } from "@/components/forms/form-field";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { ActionError, PageFrame } from "@/features/dashboard/page-frame";
import { getErrorMessage } from "@/lib/api/errors";
import { zodFieldErrors } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import {
  createReportInputSchema,
  REPORT_FORMATS,
  REPORT_TYPES,
  type ReportJob,
} from "@/schemas/workflows";
import { downloadReport, listReports, requestReportExport } from "@/services/reports";

const REPORTS_KEY = ["merchant-reports"] as const;
export const REPORT_POLL_MS = 3000;

const TYPE_LABEL: Record<(typeof REPORT_TYPES)[number], string> = {
  TRANSACTIONS: "Transaksi",
  SETTLEMENTS: "Settlement",
  BALANCE: "Saldo",
};
const STATUS_LABEL: Record<ReportJob["status"], string> = {
  QUEUED: "Dalam antrean",
  PROCESSING: "Diproses",
  READY: "Siap diunduh",
  FAILED: "Gagal",
  EXPIRED: "Kedaluwarsa",
};

export function ReportsPage() {
  return (
    <PageFrame area="merchant" pageKey="reports">
      {({ can }) => <ReportsContent canExport={can("merchant:reports:export")} />}
    </PageFrame>
  );
}

function ReportsContent({ canExport }: { canExport: boolean }) {
  const queryClient = useQueryClient();
  const reports = useQuery({
    queryKey: REPORTS_KEY,
    queryFn: listReports,
    retry: false,
    // Poll only while a job is still being prepared by the backend.
    refetchInterval: (query) =>
      query.state.data?.data.some((job) => job.status === "QUEUED" || job.status === "PROCESSING")
        ? REPORT_POLL_MS
        : false,
  });
  const [form, setForm] = useState({
    report_type: "",
    format: "CSV",
    period_start: "",
    period_end: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = createReportInputSchema().safeParse(form);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setBusy(true);
    try {
      await requestReportExport(parsed.data);
      toast.success("Permintaan laporan dikirim.");
      await queryClient.invalidateQueries({ queryKey: REPORTS_KEY });
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function download(job: ReportJob) {
    setDownloading(job.id);
    setError(null);
    try {
      const file = await downloadReport(job.id);
      const url = URL.createObjectURL(file.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.filename;
      anchor.click();
      // Revoke after the browser has started the download (an immediate revoke can cancel it).
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setDownloading(null);
    }
  }

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-8">
      {canExport ? (
        <form
          onSubmit={submit}
          noValidate
          aria-label="Buat laporan"
          className="grid gap-4 border border-border p-4 sm:grid-cols-2"
        >
          <FormField id="report-type" label="Jenis laporan" error={errors["report_type"]}>
            {(props) => (
              <NativeSelect
                {...props}
                value={form.report_type}
                onChange={(event) => set("report_type")(event.target.value)}
              >
                <option value="">Pilih jenis</option>
                {REPORT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABEL[type]}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <FormField id="report-format" label="Format" error={errors["format"]}>
            {(props) => (
              <NativeSelect
                {...props}
                value={form.format}
                onChange={(event) => set("format")(event.target.value)}
              >
                {REPORT_FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {format}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <FormField id="report-start" label="Tanggal mulai" error={errors["period_start"]}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={form.period_start}
                onChange={(event) => set("period_start")(event.target.value)}
              />
            )}
          </FormField>
          <FormField id="report-end" label="Tanggal akhir" error={errors["period_end"]}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={form.period_end}
                onChange={(event) => set("period_end")(event.target.value)}
              />
            )}
          </FormField>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={busy}>
              Buat laporan
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Akun Anda dapat melihat laporan tetapi tidak memiliki izin membuat ekspor baru.
        </p>
      )}

      <ActionError message={error} />

      {reports.isPending ? (
        <LoadingState label="Memuat laporan" />
      ) : reports.isError ? (
        <ErrorState error={reports.error} onRetry={reports.refetch} />
      ) : reports.data.data.length === 0 ? (
        <EmptyState title="Belum ada laporan" />
      ) : (
        <div className="overflow-x-auto border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Laporan</TableHead>
                <TableHead>Periode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Diminta</TableHead>
                <TableHead className="text-right">Unduh</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.data.data.map((job) => (
                <TableRow key={job.id}>
                  <TableCell>
                    {TYPE_LABEL[job.report_type]} · {job.format}
                    <div className="font-mono text-[11px] text-muted-foreground">{job.id}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {job.period_start} – {job.period_end}
                  </TableCell>
                  <TableCell>
                    <Badge variant={job.status === "READY" ? "default" : "outline"}>
                      {STATUS_LABEL[job.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">{formatDateTime(job.requested_at)}</TableCell>
                  <TableCell className="text-right">
                    {job.status === "READY" && canExport ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={downloading === job.id}
                        onClick={() => void download(job)}
                        aria-label={`Unduh laporan ${job.id}`}
                      >
                        <Download className="size-4" /> Unduh
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
