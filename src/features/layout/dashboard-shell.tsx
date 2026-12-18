import { ClientOnly, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, BookOpenText, Menu } from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ErrorState } from "@/components/states/states";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { visibleNavLinks, type NavLinkDefinition } from "@/config/navigation";
import { isApiError } from "@/lib/api/errors";
import type { AppRole } from "@/lib/auth/permissions";
import { homePathForRole } from "@/lib/auth/routing";
import { endDashboardSession } from "@/services/auth";
import { useDashboardSession } from "@/hooks/use-dashboard-session";
import { useRealtimeUpdates } from "@/hooks/use-realtime-updates";
import { shouldEnableRealtime } from "@/lib/api/realtime";

type DashboardArea = "merchant" | "admin";

export function MerchantDashboardLayout() {
  return (
    <ClientOnly fallback={<DashboardFallback />}>
      <DashboardShell area="merchant" />
    </ClientOnly>
  );
}

export function AdminDashboardLayout() {
  return (
    <ClientOnly fallback={<DashboardFallback />}>
      <DashboardShell area="admin" />
    </ClientOnly>
  );
}

function DashboardFallback() {
  return (
    <div className="min-h-screen bg-background">
      <div className="h-16 border-b border-border" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="h-8 w-56 animate-pulse bg-muted" />
        <div className="mt-8 h-64 animate-pulse bg-muted" />
      </div>
    </div>
  );
}

function DashboardShell({ area }: { area: DashboardArea }) {
  const session = useDashboardSession();
  useRealtimeUpdates({
    enabled: shouldEnableRealtime(import.meta.env["VITE_ENABLE_SSE"]) && Boolean(session.data),
  });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<unknown>(null);
  const expectedRole: AppRole = area;
  const title = area === "merchant" ? "Merchant workspace" : "Operations console";

  async function signOut() {
    setSignOutError(null);
    await queryClient.cancelQueries();
    queryClient.clear();
    try {
      await endDashboardSession();
      await navigate({ to: "/login", replace: true });
    } catch (error) {
      setSignOutError(error);
    }
  }

  if (session.isPending) return <DashboardFallback />;
  if (session.error) {
    const unauthenticated = isApiError(session.error) && session.error.status === 401;
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-5 px-5 text-center">
        <ErrorState error={session.error} onRetry={() => void session.refetch()} />
        {unauthenticated ? (
          <Button asChild>
            <Link to="/login">Masuk ke dashboard</Link>
          </Button>
        ) : null}
        <Button asChild variant="outline">
          <Link to="/">Kembali ke NusaPay</Link>
        </Button>
      </main>
    );
  }
  if (!session.data || session.data.role !== expectedRole) {
    const ownHome = session.data ? homePathForRole(session.data.role) : null;
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-5 text-center">
        <Badge variant="outline">Akses terbatas</Badge>
        <h1 className="text-2xl font-semibold">Peran akun tidak sesuai</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Konten ini hanya tersedia untuk peran {expectedRole}. Hak akses akhir tetap diperiksa oleh
          backend.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {ownHome ? (
            <Button asChild>
              <Link to={ownHome}>Buka dashboard Anda</Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link to="/">Kembali</Link>
          </Button>
        </div>
      </main>
    );
  }

  const links = visibleNavLinks(area, session.data);
  const profile = session.data.profile;
  const userName = profile.display_name || session.data.email;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <Brand area={area} title={title} />
        <nav
          aria-label="Navigasi dashboard"
          className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {links.map((item) => (
            <NavItem key={item.href} item={item} active={pathname === item.href} />
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <Link
            to="/documentation"
            className="flex items-center gap-3 px-3 py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <BookOpenText aria-hidden="true" className="size-4" />
            Dokumentasi API
          </Link>
        </div>
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 max-w-[85vw] p-0 md:hidden">
          <SheetTitle className="sr-only">Navigasi dashboard</SheetTitle>
          <SheetDescription className="sr-only">
            Daftar halaman yang tersedia untuk akun Anda.
          </SheetDescription>
          <Brand area={area} title={title} />
          <nav
            aria-label="Navigasi dashboard seluler"
            className="max-h-[calc(100dvh-4rem)] space-y-1 overflow-y-auto px-3 py-4"
          >
            {links.map((item) => (
              <NavItem
                key={item.href}
                item={item}
                active={pathname === item.href}
                onNavigate={() => setMobileOpen(false)}
              />
            ))}
          </nav>
        </SheetContent>
      </Sheet>
      <div className="min-h-screen md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="md:hidden"
              aria-label="Buka navigasi"
              onClick={() => setMobileOpen(true)}
            >
              <Menu aria-hidden="true" />
            </Button>
            <span className="truncate text-sm font-medium">{title}</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <Badge
              variant="outline"
              className="hidden border-primary/30 text-primary sm:inline-flex"
            >
              API PROPOSED
            </Badge>
            <ThemeToggle />
            <div className="flex items-center gap-2 border-l border-border pl-3 sm:pl-4">
              <Avatar className="size-8">
                <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                <AvatarFallback>{userName.slice(0, 1).toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="hidden max-w-40 truncate text-sm sm:inline">{userName}</span>
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                Keluar
              </Button>
            </div>
          </div>
        </header>
        {signOutError ? (
          <div className="px-5 pt-4 sm:px-7">
            <ErrorState error={signOutError} />
          </div>
        ) : null}
        <main className="mx-auto max-w-[1500px] px-5 py-7 sm:px-7 lg:px-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Brand({ area, title }: { area: DashboardArea; title: string }) {
  return (
    <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-5">
      <span className="grid size-8 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
        <Activity aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-sidebar-foreground">NusaPay</span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {area === "merchant" ? "Merchant" : "Admin"} · {title}
        </span>
      </span>
    </div>
  );
}

function NavItem({
  item,
  active,
  onNavigate,
}: {
  item: NavLinkDefinition;
  active: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    // `href` values come from the typed navigation config, which a test matches against the route tree.
    <Link
      to={item.href as never}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors ${active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"}`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

/** Shown when the backend-issued session lacks the permission a page needs. */
export function PermissionNotice() {
  return (
    <section role="alert" className="border-y border-border py-12 text-center">
      <h2 className="text-lg font-semibold">Izin tidak tersedia</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Akun ini tidak memiliki izin untuk halaman tersebut. Hubungi administrator jika Anda
        membutuhkan akses.
      </p>
    </section>
  );
}
