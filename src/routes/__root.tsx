import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";

import appCss from "../styles.css?url";
import { ThemeProvider } from "@/app/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { RouteErrorBoundary } from "@/components/states/route-boundaries";
import { shouldEnableMsw } from "@/mocks/config";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "NusaPay | Payment operations" },
      {
        name: "description",
        content: "Platform orkestrasi pembayaran untuk merchant dan tim operasional.",
      },
      { property: "og:title", content: "NusaPay | Payment operations" },
      {
        property: "og:description",
        content: "Platform orkestrasi pembayaran untuk merchant dan tim operasional.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: RouteErrorBoundary,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const simulatedMode = shouldEnableMsw(import.meta.env.DEV, import.meta.env["VITE_ENABLE_MSW"]);
  const [mockState, setMockState] = useState<"starting" | "ready" | "failed">(
    simulatedMode ? "starting" : "ready",
  );

  useEffect(() => {
    // Keep this compile-time branch literal so Vite can remove the dynamic MSW import
    // entirely from production output, not merely prevent it from running at runtime.
    if (!import.meta.env.DEV || import.meta.env["VITE_ENABLE_MSW"] !== "true") return;
    let active = true;
    void import("@/mocks/browser")
      .then(({ startMockWorker }) => startMockWorker())
      .then(() => {
        if (active) setMockState("ready");
      })
      .catch((error: unknown) => {
        console.error("SIMULATED API could not start.", error);
        if (active) setMockState("failed");
      });
    return () => {
      active = false;
    };
  }, [simulatedMode]);

  const mockStartup =
    mockState === "starting" ? (
      <main
        role="status"
        className="grid min-h-screen place-items-center bg-background px-5 text-sm text-muted-foreground"
      >
        Memulai layanan SIMULATED…
      </main>
    ) : mockState === "failed" ? (
      <main
        role="alert"
        className="grid min-h-screen place-items-center bg-background px-5 text-center text-sm text-destructive"
      >
        Layanan SIMULATED gagal dimulai. Permintaan API ditahan agar tidak terkirim ke layanan
        nyata.
      </main>
    ) : null;

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <ThemeProvider>
        {mockStartup ?? (
          <>
            {simulatedMode ? (
              <div
                role="status"
                className="border-b border-border bg-accent px-4 py-2 text-center font-mono text-[11px] font-medium text-accent-foreground"
              >
                SIMULATED DATA · DEVELOPMENT ONLY · NO LIVE FUNDS
              </div>
            ) : null}
            <Outlet />
          </>
        )}
        <Toaster position="top-right" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
