import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getErrorMessage, isApiError } from "@/lib/api/errors";

export function LoadingState({ label = "Memuat data" }: { label?: string }) {
  return (
    <div aria-label={label} aria-busy="true" className="space-y-4 py-4">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-52 w-full" />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const isUnauthorized = isApiError(error) && error.status === 401;
  const isForbidden = isApiError(error) && error.status === 403;
  const heading = isUnauthorized
    ? "Sesi perlu diperbarui"
    : isForbidden
      ? "Akses ditolak"
      : "Layanan belum dapat dijangkau";
  return (
    <section
      role="alert"
      className="flex min-h-64 flex-col items-center justify-center gap-3 border-y border-border px-6 py-10 text-center"
    >
      <span className="grid size-11 place-items-center rounded-full bg-destructive/10 text-destructive">
        <AlertCircle aria-hidden="true" className="size-5" />
      </span>
      <h2 className="text-lg font-semibold text-foreground">{heading}</h2>
      <p className="max-w-lg text-sm text-muted-foreground">
        {isUnauthorized
          ? "Silakan masuk kembali untuk melanjutkan."
          : isForbidden
            ? "Akun Anda tidak memiliki izin untuk tindakan atau data ini."
            : "Data produksi hanya tersedia dari layanan Go. Periksa koneksi atau konfigurasi API."}
      </p>
      <p className="max-w-lg break-words font-mono text-xs text-muted-foreground">
        {getErrorMessage(error)}
      </p>
      {onRetry ? (
        <Button type="button" variant="outline" onClick={onRetry}>
          <RefreshCw aria-hidden="true" /> Coba lagi
        </Button>
      ) : null}
    </section>
  );
}

export function EmptyState({
  title = "Belum ada data",
  description = "Belum ada catatan yang cocok dengan pilihan ini.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center gap-3 border-y border-border px-6 py-10 text-center">
      <Inbox aria-hidden="true" className="size-7 text-muted-foreground" />
      <h2 className="font-semibold text-foreground">{title}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

export function SuccessMessage({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="border-l-2 border-primary bg-primary/5 px-3 py-2 text-sm text-foreground"
    >
      {children}
    </p>
  );
}
