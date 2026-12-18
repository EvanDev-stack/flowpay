/**
 * DEVELOPMENT/TEST ONLY. Everything here is fabricated and carries SIMULATED labels.
 * It must never be treated as production data; the production build rejects this folder.
 */
import { ROLE_PERMISSIONS } from "@/lib/auth/permissions";

export const SIMULATED_PASSWORD = "Simulated-Pass-2026!";

export type SimRole = "merchant" | "admin";

export type SimAccount = {
  user_id: string;
  email: string;
  password: string;
  role: SimRole;
  merchant_id?: string;
  permissions: readonly string[];
  profile: {
    display_name: string;
    avatar_url: string | null;
    preferences: Record<string, unknown>;
  };
};

const merchantOwner = ROLE_PERMISSIONS.merchant;
const adminFull = ROLE_PERMISSIONS.admin;

export const SIMULATED_ACCOUNTS: readonly SimAccount[] = [
  {
    user_id: "sim_user_admin",
    email: "admin@example.test",
    password: SIMULATED_PASSWORD,
    role: "admin",
    permissions: adminFull,
    profile: {
      display_name: "SIMULATED Admin",
      avatar_url: null,
      preferences: { theme: "system", locale: "id-ID" },
    },
  },
  {
    // Read-only operator: can view the withdrawal/settlement/provider queues but cannot act.
    user_id: "sim_user_auditor",
    email: "auditor@example.test",
    password: SIMULATED_PASSWORD,
    role: "admin",
    permissions: [
      "admin:system:read",
      "admin:transactions:read",
      "admin:providers:read",
      "admin:settlements:read",
      "admin:withdrawals:read",
      "admin:roles:read",
      "admin:logs:read",
      "admin:audit:read",
      "admin:security:read",
    ],
    profile: {
      display_name: "SIMULATED Auditor",
      avatar_url: null,
      preferences: { theme: "system", locale: "id-ID" },
    },
  },
  {
    user_id: "sim_user_merchant",
    email: "merchant@example.test",
    password: SIMULATED_PASSWORD,
    role: "merchant",
    merchant_id: "sim_merchant_01",
    permissions: merchantOwner,
    profile: {
      display_name: "SIMULATED Merchant",
      avatar_url: null,
      preferences: { theme: "system", locale: "id-ID" },
    },
  },
  {
    // Limited merchant staff: read-only finance views. No keys, team, providers, withdrawals, export.
    user_id: "sim_user_staff",
    email: "staff@example.test",
    password: SIMULATED_PASSWORD,
    role: "merchant",
    merchant_id: "sim_merchant_01",
    permissions: [
      "merchant:dashboard:read",
      "merchant:transactions:read",
      "merchant:balance:read",
      "merchant:settlements:read",
      "merchant:reports:read",
    ],
    profile: {
      display_name: "SIMULATED Staff",
      avatar_url: null,
      preferences: { theme: "system", locale: "id-ID" },
    },
  },
];

export const SIM = "SIMULATED" as const;

export type Row = Record<string, unknown>;

export const MERCHANT_ID = "sim_merchant_01";
export const OTHER_MERCHANT_ID = "sim_merchant_02";

export function seedTransactions(): Row[] {
  return [
    ["sim_txn_pending", 150000, "PENDING", "QRIS", "2026-12-12T04:30:00Z", MERCHANT_ID],
    ["sim_txn_success", 275000, "SUCCESS", "BANK_TRANSFER", "2026-12-12T03:45:00Z", MERCHANT_ID],
    ["sim_txn_failed", 85000, "FAILED", "E_WALLET", "2026-12-12T02:20:00Z", MERCHANT_ID],
    ["sim_txn_expired", 45000, "EXPIRED", "QRIS", "2026-12-11T23:10:00Z", MERCHANT_ID],
    ["sim_txn_other", 990000, "SUCCESS", "CREDIT_CARD", "2026-12-11T20:00:00Z", OTHER_MERCHANT_ID],
  ].map(([id, amount, status, payment_method, created_at, merchant_id]) => ({
    id,
    amount,
    currency: "IDR",
    status,
    payment_method,
    created_at,
    merchant_id,
    simulation_label: SIM,
  }));
}

export function seedGenericCollections(): Record<string, Row[]> {
  return {
    paymentLinks: [
      {
        id: "sim_link_01",
        merchant_id: MERCHANT_ID,
        name: "SIMULATED Paket Starter",
        amount: 250000,
        status: "ACTIVE",
        created_at: "2026-12-01T02:00:00Z",
      },
    ],
    paymentRequests: [
      {
        id: "sim_req_01",
        merchant_id: MERCHANT_ID,
        customer_email: "buyer@example.test",
        amount: 120000,
        status: "PENDING",
        created_at: "2026-12-10T02:00:00Z",
      },
    ],
    paymentMethods: [
      { id: "sim_pm_qris", merchant_id: MERCHANT_ID, method: "QRIS", status: "ACTIVE" },
      { id: "sim_pm_va", merchant_id: MERCHANT_ID, method: "BANK_TRANSFER", status: "ACTIVE" },
      { id: "sim_pm_ew", merchant_id: MERCHANT_ID, method: "E_WALLET", status: "INACTIVE" },
    ],
    webhookEvents: [
      {
        id: "sim_evt_01",
        merchant_id: MERCHANT_ID,
        event_type: "payment.succeeded",
        delivery_status: "SUCCESS",
        attempts: 1,
        created_at: "2026-12-12T03:46:00Z",
      },
      {
        id: "sim_evt_02",
        merchant_id: MERCHANT_ID,
        event_type: "payment.failed",
        delivery_status: "FAILED",
        attempts: 3,
        created_at: "2026-12-12T02:21:00Z",
      },
    ],
    accounts: [
      {
        id: "sim_acc_01",
        merchant_id: MERCHANT_ID,
        account_type: "AVAILABLE",
        balance: 18250000,
        currency: "IDR",
        updated_at: "2026-12-12T05:00:00Z",
      },
      {
        id: "sim_acc_02",
        merchant_id: MERCHANT_ID,
        account_type: "PENDING",
        balance: 3400000,
        currency: "IDR",
        updated_at: "2026-12-12T05:00:00Z",
      },
    ],
    merchantSettings: [
      {
        id: "sim_set_01",
        merchant_id: MERCHANT_ID,
        key: "business_name",
        value: "SIMULATED Toko Nusantara",
      },
    ],
    merchants: [
      {
        id: MERCHANT_ID,
        name: "SIMULATED Toko Nusantara",
        email: "owner@example.test",
        status: "ACTIVE",
        created_at: "2026-11-01T02:00:00Z",
      },
      {
        id: OTHER_MERCHANT_ID,
        name: "SIMULATED Kopi Senja",
        email: "kopi@example.test",
        status: "PENDING",
        created_at: "2026-12-05T02:00:00Z",
      },
    ],
    fees: [
      {
        id: "sim_fee_01",
        merchant_id: MERCHANT_ID,
        rate: 0.7,
        status: "ACTIVE",
        created_at: "2026-11-02T02:00:00Z",
      },
    ],
    users: [
      {
        id: "sim_user_admin",
        email: "admin@example.test",
        role: "admin",
        status: "ACTIVE",
        created_at: "2026-10-01T02:00:00Z",
      },
      {
        id: "sim_user_merchant",
        email: "merchant@example.test",
        role: "merchant",
        status: "ACTIVE",
        created_at: "2026-11-01T02:00:00Z",
      },
    ],
    systemLogs: [
      {
        id: "sim_log_01",
        level: "INFO",
        service: "settlement-worker",
        message: "SIMULATED batch completed",
        created_at: "2026-12-12T01:00:00Z",
      },
    ],
    auditLogs: [
      {
        id: "sim_audit_01",
        actor: "sim_user_admin",
        action: "SIMULATED_LOGIN",
        target: "session",
        created_at: "2026-12-12T00:30:00Z",
      },
    ],
    configuration: [
      {
        id: "sim_cfg_01",
        key: "settlement.cutoff_time",
        value: "17:00 WIB",
        updated_at: "2026-11-20T02:00:00Z",
      },
    ],
    securityEvents: [
      {
        id: "sim_sec_01",
        severity: "LOW",
        event_type: "FAILED_LOGIN",
        status: "REVIEWED",
        created_at: "2026-12-11T20:00:00Z",
      },
    ],
  };
}

export const MERCHANT_OVERVIEW = {
  metrics: [
    { key: "volume", label: "Volume pembayaran (SIMULATED)", value: 12450000, change_percent: 4.2 },
    { key: "success_rate", label: "Tingkat sukses (SIMULATED)", value: 96.4, change_percent: -0.3 },
    { key: "pending", label: "Transaksi pending (SIMULATED)", value: 12 },
    { key: "balance", label: "Saldo tersedia (SIMULATED)", value: 18250000 },
  ],
  series: [
    { label: "Sen", value: 1200000 },
    { label: "Sel", value: 1850000 },
    { label: "Rab", value: 1500000 },
    { label: "Kam", value: 2200000 },
    { label: "Jum", value: 2600000 },
  ],
};

export const ADMIN_OVERVIEW = {
  metrics: [
    {
      key: "gmv",
      label: "Total volume platform (SIMULATED)",
      value: 842000000,
      change_percent: 2.1,
    },
    { key: "merchants", label: "Merchant aktif (SIMULATED)", value: 2 },
    { key: "pending_withdrawals", label: "Penarikan menunggu (SIMULATED)", value: 2 },
    { key: "open_discrepancies", label: "Selisih rekonsiliasi terbuka (SIMULATED)", value: 1 },
  ],
  series: [
    { label: "Sen", value: 98000000 },
    { label: "Sel", value: 120000000 },
    { label: "Rab", value: 101000000 },
    { label: "Kam", value: 143000000 },
    { label: "Jum", value: 160000000 },
  ],
};
