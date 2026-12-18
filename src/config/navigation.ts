import {
  Banknote,
  Building2,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileBarChart,
  FileClock,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Network,
  ScrollText,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  Wallet,
  Webhook,
  ArrowLeftRight,
  type LucideIcon,
} from "lucide-react";
import { getDashboardPage } from "@/config/dashboard-pages";
import { sessionSatisfies, type PermissionHolder } from "@/lib/auth/permissions";

export type NavLinkDefinition = {
  readonly href: string;
  readonly label: string;
  readonly icon: LucideIcon;
  /** Page key in `dashboard-pages.ts`; its permission requirement controls visibility. */
  readonly pageKey: string;
};

export const MERCHANT_NAV = [
  { href: "/merchant/overview", label: "Ringkasan", icon: LayoutDashboard, pageKey: "overview" },
  {
    href: "/merchant/transactions",
    label: "Transaksi",
    icon: ArrowLeftRight,
    pageKey: "transactions",
  },
  {
    href: "/merchant/payment-links",
    label: "Payment links",
    icon: CreditCard,
    pageKey: "payment-links",
  },
  {
    href: "/merchant/payment-requests",
    label: "Payment requests",
    icon: ClipboardList,
    pageKey: "payment-requests",
  },
  {
    href: "/merchant/payment-methods",
    label: "Metode pembayaran",
    icon: Wallet,
    pageKey: "payment-methods",
  },
  { href: "/merchant/providers", label: "Provider", icon: Network, pageKey: "providers" },
  { href: "/merchant/api-keys", label: "API keys", icon: KeyRound, pageKey: "api-keys" },
  { href: "/merchant/webhooks", label: "Webhook", icon: Webhook, pageKey: "webhooks" },
  { href: "/merchant/balance", label: "Saldo", icon: Banknote, pageKey: "balance" },
  {
    href: "/merchant/settlements",
    label: "Settlement",
    icon: CircleDollarSign,
    pageKey: "settlements",
  },
  { href: "/merchant/withdrawals", label: "Penarikan", icon: Building2, pageKey: "withdrawals" },
  { href: "/merchant/reports", label: "Laporan", icon: FileBarChart, pageKey: "reports" },
  { href: "/merchant/team", label: "Tim", icon: Users, pageKey: "team" },
  { href: "/merchant/settings", label: "Pengaturan", icon: Settings2, pageKey: "settings" },
] as const satisfies readonly NavLinkDefinition[];

export const ADMIN_NAV = [
  {
    href: "/admin/overview",
    label: "Ringkasan sistem",
    icon: LayoutDashboard,
    pageKey: "overview",
  },
  { href: "/admin/merchants", label: "Merchant", icon: Building2, pageKey: "merchants" },
  {
    href: "/admin/transactions",
    label: "Transaksi",
    icon: ArrowLeftRight,
    pageKey: "transactions",
  },
  { href: "/admin/providers", label: "Provider", icon: Network, pageKey: "providers" },
  { href: "/admin/fees", label: "Biaya", icon: CircleDollarSign, pageKey: "fees" },
  { href: "/admin/settlements", label: "Settlement", icon: Wallet, pageKey: "settlements" },
  { href: "/admin/withdrawals", label: "Penarikan", icon: Banknote, pageKey: "withdrawals" },
  { href: "/admin/users", label: "Pengguna", icon: Users, pageKey: "users" },
  { href: "/admin/roles", label: "Peran & izin", icon: LockKeyhole, pageKey: "roles" },
  { href: "/admin/system-logs", label: "Log sistem", icon: FileClock, pageKey: "system-logs" },
  { href: "/admin/audit-logs", label: "Log audit", icon: ScrollText, pageKey: "audit-logs" },
  {
    href: "/admin/configuration",
    label: "Konfigurasi",
    icon: SlidersHorizontal,
    pageKey: "configuration",
  },
  { href: "/admin/security", label: "Keamanan", icon: ShieldAlert, pageKey: "security" },
] as const satisfies readonly NavLinkDefinition[];

export type NavArea = "merchant" | "admin";

export function getNavLinks(area: NavArea) {
  return area === "merchant" ? MERCHANT_NAV : ADMIN_NAV;
}

/**
 * Navigation the signed-in user can see. Visibility follows the permissions returned by the
 * backend session. It is a usability filter only; the backend authorizes every request.
 */
export function visibleNavLinks(area: NavArea, session: PermissionHolder | null | undefined) {
  return getNavLinks(area).filter((link) => {
    const page = getDashboardPage(area, link.pageKey);
    return page ? sessionSatisfies(session, page.permission) : false;
  });
}
