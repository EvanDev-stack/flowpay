import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { reportLovableError } from "@/lib/lovable-error-reporting";

export function RouteErrorBoundary({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "route_error" });
  }, [error]);
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold text-foreground">Halaman tidak dapat dimuat</h1>
      <p role="alert" className="text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Terjadi kesalahan."}
      </p>
      <div className="flex gap-2">
        <Button
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Coba lagi
        </Button>
        <Button variant="outline" asChild>
          <Link to="/">Beranda</Link>
        </Button>
      </div>
    </main>
  );
}

export function RouteNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-sm text-primary">404</p>
      <h1 className="text-2xl font-semibold text-foreground">Halaman tidak ditemukan</h1>
      <Button asChild>
        <Link to="/">Kembali ke beranda</Link>
      </Button>
    </main>
  );
}
