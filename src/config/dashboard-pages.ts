import type { AdminPageKey, MerchantPageKey } from "@/lib/api/endpoints";
import type { PermissionRequirement } from "@/lib/auth/permissions";

export type ResourceField = {
  name: string;
  label: string;
  type: "text" | "email" | "url" | "number";
  required?: boolean;
  /** Minimum text length. */
  min?: number;
  /** Maximum text length. */
  max?: number;
  /** Numeric bounds (number fields); without minValue the value must be > 0. */
  minValue?: number;
  maxValue?: number;
  integer?: boolean;
  /** Regular expression source the whole value must match. */
  pattern?: string;
  patternMessage?: string;
  /** URL must be https (http allowed for localhost only). */
  httpsOnly?: boolean;
  placeholder?: string;
};

export type DashboardPageDefinition = {
  key: MerchantPageKey | AdminPageKey;
  slug: string;
  title: string;
  description: string;
  /** Page access: one key, or any-of a list. The backend session decides; the backend still re-checks. */
  permission: PermissionRequirement;
  mode: "overview" | "records" | "settings";
  createFields?: ResourceField[];
};

export const MERCHANT_PAGES: DashboardPageDefinition[] = [
  {
    key: "overview",
    slug: "overview",
    title: "Ringkasan",
    description: "Pantau performa pembayaran dan aktivitas terbaru.",
    permission: "merchant:dashboard:read",
    mode: "overview",
  },
  {
    key: "transactions",
    slug: "transactions",
    title: "Transaksi",
    description: "Cari, saring, dan tinjau transaksi pembayaran.",
    permission: "merchant:transactions:read",
    mode: "records",
  },
  {
    key: "payment-links",
    slug: "payment-links",
    title: "Payment links",
    description: "Kelola tautan pembayaran yang diterbitkan untuk pelanggan.",
    permission: "merchant:links:write",
    mode: "records",
    createFields: [
      { name: "name", label: "Nama tautan", type: "text", required: true, min: 2, max: 120 },
      { name: "amount", label: "Jumlah (IDR)", type: "number", required: true },
      { name: "description", label: "Deskripsi", type: "text", max: 500 },
    ],
  },
  {
    key: "payment-requests",
    slug: "payment-requests",
    title: "Payment requests",
    description: "Tinjau dan buat permintaan pembayaran pelanggan.",
    permission: "merchant:requests:write",
    mode: "records",
    createFields: [
      { name: "customer_email", label: "Email pelanggan", type: "email", required: true },
      { name: "amount", label: "Jumlah (IDR)", type: "number", required: true },
      { name: "description", label: "Deskripsi", type: "text", required: true, min: 3, max: 500 },
    ],
  },
  {
    key: "payment-methods",
    slug: "payment-methods",
    title: "Metode pembayaran",
    description: "Lihat metode pembayaran yang tersedia untuk merchant.",
    permission: "merchant:transactions:read",
    mode: "records",
  },
  {
    key: "providers",
    slug: "providers",
    title: "Provider",
    description: "Kelola status dan bobot routing provider yang terhubung.",
    permission: "merchant:providers:manage",
    mode: "records",
    createFields: [
      { name: "provider_code", label: "Kode provider", type: "text", required: true, min: 2 },
      {
        name: "routing_weight",
        label: "Bobot routing",
        type: "number",
        required: true,
        integer: true,
        minValue: 0,
        maxValue: 100,
      },
    ],
  },
  {
    key: "api-keys",
    slug: "api-keys",
    title: "API keys",
    description: "Kelola metadata kunci integrasi merchant tanpa menampilkan nilai rahasia.",
    permission: "merchant:keys:manage",
    mode: "records",
    createFields: [{ name: "name", label: "Nama kunci", type: "text", required: true, min: 2 }],
  },
  {
    key: "webhooks",
    slug: "webhooks",
    title: "Webhook",
    description: "Atur endpoint notifikasi dan tinjau status pengiriman.",
    permission: "merchant:webhooks:manage",
    mode: "records",
    createFields: [
      { name: "webhook_url", label: "URL webhook", type: "url", required: true, httpsOnly: true },
    ],
  },
  {
    key: "balance",
    slug: "balance",
    title: "Saldo",
    description: "Lihat saldo dan pergerakan dana yang dilaporkan backend.",
    permission: "merchant:balance:read",
    mode: "records",
  },
  {
    key: "settlements",
    slug: "settlements",
    title: "Settlement",
    description: "Tinjau batch settlement dan rekonsiliasi.",
    permission: "merchant:settlements:read",
    mode: "records",
  },
  {
    key: "withdrawals",
    slug: "withdrawals",
    title: "Penarikan",
    description: "Ajukan dan pantau permintaan penarikan dana.",
    permission: "merchant:withdrawals:manage",
    mode: "records",
    createFields: [
      { name: "amount", label: "Jumlah (IDR)", type: "number", required: true },
      { name: "bank_account_id", label: "ID rekening tersimpan", type: "text", required: true },
    ],
  },
  {
    key: "reports",
    slug: "reports",
    title: "Laporan",
    description: "Lihat data transaksi untuk kebutuhan analisis dan ekspor.",
    permission: "merchant:reports:read",
    mode: "records",
  },
  {
    key: "team",
    slug: "team",
    title: "Tim",
    description: "Kelola anggota tim dan akses dashboard.",
    permission: "merchant:team:manage",
    mode: "records",
    createFields: [
      { name: "email", label: "Email anggota", type: "email", required: true },
      {
        name: "role",
        label: "Peran",
        type: "text",
        required: true,
        pattern: "^[A-Za-z][A-Za-z0-9_-]{1,31}$",
        patternMessage: "Peran hanya huruf, angka, _ atau - (2–32 karakter).",
      },
    ],
  },
  {
    key: "settings",
    slug: "settings",
    title: "Pengaturan merchant",
    description: "Perbarui profil pengguna dan preferensi yang tersimpan di backend.",
    permission: "merchant:settings:manage",
    mode: "settings",
  },
];

export const ADMIN_PAGES: DashboardPageDefinition[] = [
  {
    key: "overview",
    slug: "overview",
    title: "Ringkasan sistem",
    description: "Pantau aktivitas sistem yang dilaporkan backend.",
    permission: "admin:system:read",
    mode: "overview",
  },
  {
    key: "merchants",
    slug: "merchants",
    title: "Merchant",
    description: "Tinjau dan kelola merchant yang terdaftar.",
    permission: "admin:merchants:manage",
    mode: "records",
    createFields: [
      { name: "name", label: "Nama merchant", type: "text", required: true, min: 2 },
      { name: "email", label: "Email kontak", type: "email", required: true },
    ],
  },
  {
    key: "transactions",
    slug: "transactions",
    title: "Pemantauan transaksi",
    description: "Telusuri aktivitas pembayaran lintas merchant.",
    permission: "admin:transactions:read",
    mode: "records",
  },
  {
    key: "providers",
    slug: "providers",
    title: "Provider pembayaran",
    description: "Tinjau konfigurasi routing provider tanpa membuka kredensial.",
    permission: ["admin:providers:read", "admin:providers:manage"],
    mode: "records",
  },
  {
    key: "fees",
    slug: "fees",
    title: "Biaya",
    description: "Kelola kebijakan biaya platform yang tersimpan di backend.",
    permission: "admin:fees:manage",
    mode: "records",
    createFields: [
      { name: "merchant_id", label: "ID merchant", type: "text", required: true },
      { name: "rate", label: "Tarif biaya (%)", type: "number", required: true, maxValue: 100 },
    ],
  },
  {
    key: "settlements",
    slug: "settlements",
    title: "Pemantauan settlement",
    description: "Tinjau status batch settlement dan pencocokan dana.",
    permission: ["admin:settlements:read", "admin:settlements:manage"],
    mode: "records",
  },
  {
    key: "withdrawals",
    slug: "withdrawals",
    title: "Persetujuan penarikan",
    description: "Tinjau permintaan penarikan yang menunggu tindakan.",
    permission: ["admin:withdrawals:read", "admin:withdrawals:approve"],
    mode: "records",
  },
  {
    key: "users",
    slug: "users",
    title: "Pengguna",
    description: "Kelola akun dashboard dan status akses.",
    permission: "admin:users:manage",
    mode: "records",
    createFields: [
      { name: "email", label: "Email pengguna", type: "email", required: true },
      {
        name: "role",
        label: "Peran",
        type: "text",
        required: true,
        pattern: "^[A-Za-z][A-Za-z0-9_-]{1,31}$",
        patternMessage: "Peran hanya huruf, angka, _ atau - (2–32 karakter).",
      },
    ],
  },
  {
    key: "roles",
    slug: "roles",
    title: "Peran & izin",
    description: "Tinjau matriks peran dan izin yang dikelola backend.",
    permission: ["admin:roles:read", "admin:roles:manage"],
    mode: "records",
  },
  {
    key: "system-logs",
    slug: "system-logs",
    title: "Log sistem",
    description: "Cari catatan operasional yang dikirim backend.",
    permission: "admin:logs:read",
    mode: "records",
  },
  {
    key: "audit-logs",
    slug: "audit-logs",
    title: "Log audit",
    description: "Tinjau jejak perubahan dan aktor terkait.",
    permission: "admin:audit:read",
    mode: "records",
  },
  {
    key: "configuration",
    slug: "configuration",
    title: "Konfigurasi sistem",
    description: "Tinjau pengaturan platform yang dikendalikan backend.",
    permission: "admin:configuration:manage",
    mode: "records",
  },
  {
    key: "security",
    slug: "security",
    title: "Pemantauan keamanan",
    description: "Tinjau peristiwa keamanan dan hasil pemeriksaan backend.",
    permission: "admin:security:read",
    mode: "records",
  },
];

export function getDashboardPage(area: "merchant" | "admin", key: string) {
  const pages = area === "merchant" ? MERCHANT_PAGES : ADMIN_PAGES;
  return pages.find((page) => page.key === key);
}
