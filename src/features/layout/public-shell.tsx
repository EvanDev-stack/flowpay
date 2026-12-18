import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Circle, Menu } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const links = [
  { to: "/features", label: "Produk" },
  { to: "/pricing", label: "Harga" },
  { to: "/documentation", label: "Dokumentasi" },
  { to: "/contact", label: "Kontak" },
] as const;

export function PublicShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background/95">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-5 px-5 sm:px-8">
          <Link
            to="/"
            className="flex items-center gap-2 font-semibold tracking-normal text-foreground"
            aria-label="NusaPay beranda"
          >
            <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
              <Circle aria-hidden="true" className="size-3 fill-current" />
            </span>
            <span>NusaPay</span>
          </Link>
          <nav aria-label="Navigasi utama" className="hidden items-center gap-7 md:flex">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link to="/login">Masuk</Link>
            </Button>
            <Button asChild className="hidden sm:inline-flex">
              <Link to="/register">
                Mulai integrasi <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="md:hidden"
              aria-label={menuOpen ? "Tutup navigasi" : "Buka navigasi"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Menu aria-hidden="true" />
            </Button>
          </div>
        </div>
        {menuOpen ? (
          <nav
            aria-label="Navigasi seluler"
            className="grid gap-1 border-t border-border px-5 py-3 md:hidden"
          >
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className="py-2 text-sm text-muted-foreground"
              >
                {link.label}
              </Link>
            ))}
            <Link to="/login" className="py-2 text-sm text-muted-foreground">
              Masuk
            </Link>
            <Link to="/register" className="py-2 text-sm text-primary">
              Daftar
            </Link>
          </nav>
        ) : null}
      </header>
      {children}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>NusaPay · Payment operations</span>
          <span>
            API pembayaran yang disetujui: <code className="font-mono">POST /v1/payments</code>
          </span>
        </div>
      </footer>
    </div>
  );
}
