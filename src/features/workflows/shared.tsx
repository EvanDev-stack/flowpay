import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { downloadCsv, type CsvCell } from "@/components/workflows/csv-download";

/** Human-readable, consistent status labels; unknown values fall back to the raw code. */
const STATUS_LABEL: Record<string, string> = {
  PENDING: "Menunggu",
  SUCCESS: "Berhasil",
  PAID: "Dibayar",
  ACTIVE: "Aktif",
  INACTIVE: "Nonaktif",
  FAILED: "Gagal",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
  OVERDUE: "Jatuh tempo",
  SUSPENDED: "Ditangguhkan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  PENDING_APPROVAL: "Menunggu persetujuan",
  OPEN: "Terbuka",
  ACKNOWLEDGED: "Ditangani",
  RESOLVED: "Selesai",
  REVIEWED: "Ditinjau",
  MATCHED: "Cocok",
  DISCREPANCY: "Selisih",
  IN_PROGRESS: "Berjalan",
  QUEUED: "Antre",
  READY: "Siap unduh",
};

function tone(status: string): "default" | "secondary" | "destructive" | "outline" {
  if (["FAILED", "CANCELLED", "SUSPENDED", "REJECTED", "EXPIRED", "CRITICAL"].includes(status))
    return "destructive";
  if (["SUCCESS", "PAID", "ACTIVE", "APPROVED", "MATCHED", "RESOLVED", "READY"].includes(status))
    return "default";
  if (["PENDING", "OPEN", "OVERDUE", "DISCREPANCY", "IN_PROGRESS", "QUEUED"].includes(status))
    return "secondary";
  return "outline";
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge variant={tone(status)} className="font-mono text-[0.6875rem]">
      {label ?? STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

/** Read-only definition row inside detail drawers. */
export function DetailItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium">{value}</dd>
    </div>
  );
}

/**
 * Client-side CSV export of rows already loaded from the SIMULATED backend. No request or payment
 * effect occurs; the filename and a `data_mode` column mark the file as simulated data.
 */
export function ExportButton({
  filename,
  headers,
  rows,
  label = "Ekspor CSV",
  disabled = false,
}: {
  filename: string;
  headers: string[];
  rows: CsvCell[][];
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || rows.length === 0}
      onClick={() =>
        downloadCsv(
          filename,
          ["data_mode", ...headers],
          rows.map((row) => ["SIMULATED", ...row]),
        )
      }
      aria-label={`${label} (data simulasi)`}
    >
      <Download aria-hidden="true" /> {label}
    </Button>
  );
}
