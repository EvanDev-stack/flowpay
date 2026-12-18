/**
 * DEVELOPMENT/TEST ONLY domain fixtures for the workflow screens. All values are fabricated.
 * Monetary values are plain IDR numbers produced here so the UI only ever *displays* totals the
 * (simulated) backend reports; the browser never recomputes settlement or balance arithmetic.
 */
import { MERCHANT_ID, OTHER_MERCHANT_ID, SIM, type Row } from "@/mocks/fixtures";
import { ROLE_PERMISSIONS } from "@/lib/auth/permissions";

export function seedApiKeys(): Row[] {
  return [
    {
      id: "sim_key_active",
      merchant_id: MERCHANT_ID,
      name: "SIMULATED Server produksi",
      key_prefix: "np_sim_live_a1b2",
      status: "ACTIVE",
      created_at: "2026-11-05T02:00:00Z",
      last_used_at: "2026-12-12T04:31:00Z",
    },
    {
      id: "sim_key_revoked",
      merchant_id: MERCHANT_ID,
      name: "SIMULATED Kunci lama",
      key_prefix: "np_sim_live_z9y8",
      status: "REVOKED",
      created_at: "2026-09-01T02:00:00Z",
      last_used_at: "2026-10-20T04:31:00Z",
      revoked_at: "2026-10-21T02:00:00Z",
    },
    {
      id: "sim_key_other_merchant",
      merchant_id: OTHER_MERCHANT_ID,
      name: "SIMULATED Kunci merchant lain",
      key_prefix: "np_sim_live_q7w6",
      status: "ACTIVE",
      created_at: "2026-11-15T02:00:00Z",
      last_used_at: null,
    },
  ];
}

export function seedProviders(): Row[] {
  return [
    {
      id: "sim_prov_xendit",
      merchant_id: MERCHANT_ID,
      provider_code: "SIM_PROVIDER_A",
      display_name: "SIMULATED Provider A",
      status: "ACTIVE",
      routing_weight: 70,
      payment_methods: ["QRIS", "BANK_TRANSFER"],
      health_status: "HEALTHY",
      health_checked_at: "2026-12-12T05:00:00Z",
      updated_at: "2026-12-01T02:00:00Z",
    },
    {
      id: "sim_prov_midtrans",
      merchant_id: MERCHANT_ID,
      provider_code: "SIM_PROVIDER_B",
      display_name: "SIMULATED Provider B",
      status: "ACTIVE",
      routing_weight: 30,
      payment_methods: ["E_WALLET", "CREDIT_CARD"],
      health_status: "DEGRADED",
      health_checked_at: "2026-12-12T05:00:00Z",
      updated_at: "2026-12-01T02:00:00Z",
    },
    {
      id: "sim_prov_backup",
      merchant_id: MERCHANT_ID,
      provider_code: "SIM_PROVIDER_C",
      display_name: "SIMULATED Provider C",
      status: "INACTIVE",
      routing_weight: 0,
      payment_methods: ["BANK_TRANSFER"],
      health_status: "HEALTHY",
      health_checked_at: "2026-12-12T05:00:00Z",
      updated_at: "2026-11-15T02:00:00Z",
    },
    {
      id: "sim_prov_other",
      merchant_id: OTHER_MERCHANT_ID,
      provider_code: "SIM_PROVIDER_A",
      display_name: "SIMULATED Provider A (merchant lain)",
      status: "ACTIVE",
      routing_weight: 100,
      payment_methods: ["QRIS"],
      health_status: "HEALTHY",
      health_checked_at: "2026-12-12T05:00:00Z",
      updated_at: "2026-12-02T02:00:00Z",
    },
  ];
}

export const MERCHANT_TEAM_ROLES = [
  {
    key: "OWNER",
    label: "Pemilik",
    permissions: ROLE_PERMISSIONS.merchant,
  },
  {
    key: "FINANCE",
    label: "Keuangan",
    permissions: [
      "merchant:dashboard:read",
      "merchant:transactions:read",
      "merchant:balance:read",
      "merchant:settlements:read",
      "merchant:withdrawals:manage",
      "merchant:reports:read",
      "merchant:reports:export",
    ],
  },
  {
    key: "DEVELOPER",
    label: "Developer",
    permissions: [
      "merchant:dashboard:read",
      "merchant:transactions:read",
      "merchant:keys:manage",
      "merchant:webhooks:manage",
      "merchant:providers:manage",
    ],
  },
  {
    key: "VIEWER",
    label: "Peninjau",
    permissions: [
      "merchant:dashboard:read",
      "merchant:transactions:read",
      "merchant:balance:read",
      "merchant:settlements:read",
      "merchant:reports:read",
    ],
  },
] as const;

const PERMISSION_LABELS: Record<string, { label: string; group: string; description: string }> = {
  "merchant:dashboard:read": {
    label: "Lihat ringkasan",
    group: "Umum",
    description: "Membaca ringkasan dashboard.",
  },
  "merchant:transactions:read": {
    label: "Lihat transaksi",
    group: "Transaksi",
    description: "Mencari dan membaca transaksi.",
  },
  "merchant:links:write": {
    label: "Kelola payment link",
    group: "Transaksi",
    description: "Membuat payment link.",
  },
  "merchant:requests:write": {
    label: "Kelola payment request",
    group: "Transaksi",
    description: "Membuat payment request.",
  },
  "merchant:providers:manage": {
    label: "Kelola provider",
    group: "Integrasi",
    description: "Mengubah status dan bobot routing provider.",
  },
  "merchant:keys:manage": {
    label: "Kelola API key",
    group: "Integrasi",
    description: "Membuat, memutar, dan mencabut API key.",
  },
  "merchant:webhooks:manage": {
    label: "Kelola webhook",
    group: "Integrasi",
    description: "Mengatur endpoint webhook.",
  },
  "merchant:balance:read": {
    label: "Lihat saldo",
    group: "Keuangan",
    description: "Membaca saldo yang dilaporkan backend.",
  },
  "merchant:settlements:read": {
    label: "Lihat settlement",
    group: "Keuangan",
    description: "Membaca settlement dan rekonsiliasi.",
  },
  "merchant:withdrawals:manage": {
    label: "Kelola penarikan",
    group: "Keuangan",
    description: "Mengajukan penarikan dana.",
  },
  "merchant:reports:read": {
    label: "Lihat laporan",
    group: "Laporan",
    description: "Melihat daftar laporan.",
  },
  "merchant:reports:export": {
    label: "Ekspor laporan",
    group: "Laporan",
    description: "Meminta dan mengunduh ekspor laporan.",
  },
  "merchant:team:manage": {
    label: "Kelola tim",
    group: "Administrasi",
    description: "Mengundang dan mengubah akses anggota tim.",
  },
  "merchant:settings:manage": {
    label: "Kelola pengaturan",
    group: "Administrasi",
    description: "Mengubah pengaturan merchant.",
  },
  "admin:system:read": {
    label: "Lihat ringkasan sistem",
    group: "Umum",
    description: "Membaca ringkasan sistem.",
  },
  "admin:merchants:manage": {
    label: "Kelola merchant",
    group: "Merchant",
    description: "Meninjau dan membuat merchant.",
  },
  "admin:transactions:read": {
    label: "Lihat transaksi",
    group: "Transaksi",
    description: "Memantau transaksi lintas merchant.",
  },
  "admin:providers:read": {
    label: "Lihat provider",
    group: "Integrasi",
    description: "Membaca konfigurasi provider.",
  },
  "admin:providers:manage": {
    label: "Kelola provider",
    group: "Integrasi",
    description: "Mengubah status provider.",
  },
  "admin:fees:manage": {
    label: "Kelola biaya",
    group: "Keuangan",
    description: "Mengubah kebijakan biaya.",
  },
  "admin:settlements:read": {
    label: "Lihat settlement",
    group: "Keuangan",
    description: "Membaca settlement dan rekonsiliasi.",
  },
  "admin:settlements:manage": {
    label: "Kelola settlement",
    group: "Keuangan",
    description: "Menjalankan rekonsiliasi dan menyelesaikan selisih.",
  },
  "admin:withdrawals:read": {
    label: "Lihat penarikan",
    group: "Keuangan",
    description: "Membaca antrean penarikan.",
  },
  "admin:withdrawals:approve": {
    label: "Setujui penarikan",
    group: "Keuangan",
    description: "Menyetujui atau menolak penarikan.",
  },
  "admin:users:manage": {
    label: "Kelola pengguna",
    group: "Administrasi",
    description: "Membuat dan mengelola akun dashboard.",
  },
  "admin:roles:read": {
    label: "Lihat peran",
    group: "Administrasi",
    description: "Membaca peran dan izin.",
  },
  "admin:roles:manage": {
    label: "Kelola peran",
    group: "Administrasi",
    description: "Mengubah izin peran.",
  },
  "admin:logs:read": {
    label: "Lihat log sistem",
    group: "Observabilitas",
    description: "Membaca log sistem.",
  },
  "admin:audit:read": {
    label: "Lihat log audit",
    group: "Observabilitas",
    description: "Membaca jejak audit.",
  },
  "admin:configuration:manage": {
    label: "Kelola konfigurasi",
    group: "Administrasi",
    description: "Meninjau konfigurasi sistem.",
  },
  "admin:security:read": {
    label: "Lihat keamanan",
    group: "Observabilitas",
    description: "Membaca peristiwa keamanan.",
  },
  "admin:security:manage": {
    label: "Kelola keamanan",
    group: "Observabilitas",
    description: "Menandai peristiwa keamanan ditangani.",
  },
};

export function permissionCatalog(prefix: "merchant:" | "admin:") {
  return Object.entries(PERMISSION_LABELS)
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, value]) => ({ key, ...value }));
}

export function seedTeam(): Row[] {
  return [
    {
      id: "sim_member_owner",
      merchant_id: MERCHANT_ID,
      email: "merchant@example.test",
      display_name: "SIMULATED Merchant",
      role: "OWNER",
      status: "ACTIVE",
      permissions: [...ROLE_PERMISSIONS.merchant],
      last_active_at: "2026-12-12T04:00:00Z",
    },
    {
      id: "sim_member_staff",
      merchant_id: MERCHANT_ID,
      email: "staff@example.test",
      display_name: "SIMULATED Staff",
      role: "VIEWER",
      status: "ACTIVE",
      permissions: [
        "merchant:dashboard:read",
        "merchant:transactions:read",
        "merchant:balance:read",
        "merchant:settlements:read",
        "merchant:reports:read",
      ],
      last_active_at: "2026-12-11T09:00:00Z",
    },
    {
      id: "sim_member_invited",
      merchant_id: MERCHANT_ID,
      email: "invitee@example.test",
      display_name: null,
      role: "FINANCE",
      status: "INVITED",
      permissions: [
        "merchant:dashboard:read",
        "merchant:transactions:read",
        "merchant:balance:read",
        "merchant:settlements:read",
        "merchant:withdrawals:manage",
        "merchant:reports:read",
        "merchant:reports:export",
      ],
      last_active_at: null,
    },
    {
      id: "sim_member_other",
      merchant_id: OTHER_MERCHANT_ID,
      email: "kopi-owner@example.test",
      display_name: "SIMULATED Owner Kopi",
      role: "OWNER",
      status: "ACTIVE",
      permissions: [...ROLE_PERMISSIONS.merchant],
      last_active_at: null,
    },
  ];
}

type WithdrawalSeed = {
  id: string;
  merchant_id: string;
  merchant_name: string;
  amount: number;
  fee: number;
  status: string;
  requested_at: string;
  risk_flags: string[];
  available_balance: number;
  bank_account_masked: string;
  decided_by?: string;
  decided_at?: string;
  decision_note?: string;
};

export function seedWithdrawals(): Row[] {
  const seeds: WithdrawalSeed[] = [
    {
      id: "sim_wd_001",
      merchant_id: MERCHANT_ID,
      merchant_name: "SIMULATED Toko Nusantara",
      amount: 12500000,
      fee: 6500,
      status: "PENDING_APPROVAL",
      requested_at: "2026-12-12T03:00:00Z",
      risk_flags: [],
      available_balance: 18250000,
      bank_account_masked: "****1234",
    },
    {
      id: "sim_wd_002",
      merchant_id: OTHER_MERCHANT_ID,
      merchant_name: "SIMULATED Kopi Senja",
      amount: 75000000,
      fee: 6500,
      status: "PENDING_APPROVAL",
      requested_at: "2026-12-12T04:10:00Z",
      risk_flags: ["AMOUNT_ABOVE_THRESHOLD", "NEW_BANK_ACCOUNT"],
      available_balance: 80000000,
      bank_account_masked: "****9876",
    },
    {
      id: "sim_wd_003",
      merchant_id: MERCHANT_ID,
      merchant_name: "SIMULATED Toko Nusantara",
      amount: 5000000,
      fee: 6500,
      status: "COMPLETED",
      requested_at: "2026-12-08T03:00:00Z",
      risk_flags: [],
      available_balance: 23000000,
      bank_account_masked: "****1234",
      decided_by: "sim_user_admin",
      decided_at: "2026-12-08T05:00:00Z",
      decision_note: "SIMULATED approval",
    },
    {
      id: "sim_wd_004",
      merchant_id: MERCHANT_ID,
      merchant_name: "SIMULATED Toko Nusantara",
      amount: 2000000,
      fee: 6500,
      status: "REJECTED",
      requested_at: "2026-12-05T03:00:00Z",
      risk_flags: ["BANK_ACCOUNT_MISMATCH"],
      available_balance: 2500000,
      bank_account_masked: "****5555",
      decided_by: "sim_user_admin",
      decided_at: "2026-12-05T06:00:00Z",
      decision_note: "Rekening tidak cocok dengan data merchant.",
    },
  ];
  return seeds.map((seed) => {
    const timeline: Row[] = [
      { status: "PENDING_APPROVAL", at: seed.requested_at, actor: "merchant" },
    ];
    if (seed.decided_at) {
      timeline.push({
        status: seed.status === "REJECTED" ? "REJECTED" : "APPROVED",
        at: seed.decided_at,
        actor: seed.decided_by ?? "admin",
        ...(seed.decision_note ? { note: seed.decision_note } : {}),
      });
    }
    return {
      id: seed.id,
      merchant_id: seed.merchant_id,
      merchant_name: seed.merchant_name,
      amount: seed.amount,
      fee: seed.fee,
      net_amount: seed.amount - seed.fee,
      currency: "IDR",
      status: seed.status,
      bank_name: "SIMULATED Bank",
      bank_account_masked: seed.bank_account_masked,
      requested_by: "merchant",
      requested_at: seed.requested_at,
      available_balance: seed.available_balance,
      risk_flags: seed.risk_flags,
      timeline,
      ...(seed.decided_by ? { decided_by: seed.decided_by } : {}),
      ...(seed.decided_at ? { decided_at: seed.decided_at } : {}),
      ...(seed.decision_note ? { decision_note: seed.decision_note } : {}),
      simulation_label: SIM,
    };
  });
}

type SettlementSeed = {
  id: string;
  merchant_id: string;
  merchant_name: string;
  period_start: string;
  period_end: string;
  status: string;
  reconciliation_status: string;
  items: Array<[string, number, string]>;
  provider_reported_delta: number;
  settled_at?: string;
};

export function seedSettlements(): Row[] {
  const seeds: SettlementSeed[] = [
    {
      id: "sim_stl_001",
      merchant_id: MERCHANT_ID,
      merchant_name: "SIMULATED Toko Nusantara",
      period_start: "2026-12-01",
      period_end: "2026-12-03",
      status: "SETTLED",
      reconciliation_status: "MATCHED",
      items: [
        ["sim_txn_success", 275000, "sim_ref_001"],
        ["sim_txn_s2", 1200000, "sim_ref_002"],
      ],
      provider_reported_delta: 0,
      settled_at: "2026-12-04T02:00:00Z",
    },
    {
      id: "sim_stl_002",
      merchant_id: MERCHANT_ID,
      merchant_name: "SIMULATED Toko Nusantara",
      period_start: "2026-12-04",
      period_end: "2026-12-06",
      status: "PROCESSING",
      reconciliation_status: "PENDING",
      items: [["sim_txn_s3", 800000, "sim_ref_003"]],
      provider_reported_delta: 0,
    },
    {
      id: "sim_stl_003",
      merchant_id: MERCHANT_ID,
      merchant_name: "SIMULATED Toko Nusantara",
      period_start: "2026-12-07",
      period_end: "2026-12-09",
      status: "SETTLED",
      reconciliation_status: "DISCREPANCY",
      items: [
        ["sim_txn_s4", 2000000, "sim_ref_004"],
        ["sim_txn_s5", 2000000, "sim_ref_005"],
      ],
      provider_reported_delta: -25000,
      settled_at: "2026-12-10T02:00:00Z",
    },
    {
      id: "sim_stl_004",
      merchant_id: OTHER_MERCHANT_ID,
      merchant_name: "SIMULATED Kopi Senja",
      period_start: "2026-12-01",
      period_end: "2026-12-03",
      status: "SETTLED",
      reconciliation_status: "MATCHED",
      items: [["sim_txn_s6", 990000, "sim_ref_006"]],
      provider_reported_delta: 0,
      settled_at: "2026-12-04T02:00:00Z",
    },
  ];
  return seeds.map((seed) => {
    const feeRate = 0.007;
    const items = seed.items.map(([transaction_id, amount, provider_reference]) => {
      const fee = Math.round(amount * feeRate);
      return {
        transaction_id,
        amount,
        fee,
        net_amount: amount - fee,
        provider_reference,
        reconciliation_status:
          seed.reconciliation_status === "DISCREPANCY" && transaction_id === "sim_txn_s5"
            ? "DISCREPANCY"
            : seed.reconciliation_status === "PENDING"
              ? "PENDING"
              : "MATCHED",
      };
    });
    const gross = items.reduce((sum, item) => sum + item.amount, 0);
    const fee = items.reduce((sum, item) => sum + item.fee, 0);
    const net = gross - fee;
    return {
      id: seed.id,
      merchant_id: seed.merchant_id,
      merchant_name: seed.merchant_name,
      period_start: seed.period_start,
      period_end: seed.period_end,
      currency: "IDR",
      gross_amount: gross,
      fee_amount: fee,
      net_amount: net,
      transaction_count: items.length,
      status: seed.status,
      reconciliation_status: seed.reconciliation_status,
      ...(seed.settled_at ? { settled_at: seed.settled_at } : {}),
      reconciliation: {
        expected_amount: net,
        provider_reported_amount:
          seed.reconciliation_status === "PENDING" ? null : net + seed.provider_reported_delta,
        difference: seed.reconciliation_status === "PENDING" ? null : seed.provider_reported_delta,
        last_checked_at: "2026-12-12T01:00:00Z",
      },
      items,
      simulation_label: SIM,
    };
  });
}

export function seedReports(): Row[] {
  return [
    {
      id: "sim_rpt_ready",
      merchant_id: MERCHANT_ID,
      report_type: "TRANSACTIONS",
      format: "CSV",
      status: "READY",
      period_start: "2026-12-01",
      period_end: "2026-12-07",
      requested_at: "2026-12-08T02:00:00Z",
      completed_at: "2026-12-08T02:01:00Z",
      expires_at: "2026-12-15T02:01:00Z",
      row_count: 3,
      requested_by: "sim_user_merchant",
      simulation_label: SIM,
    },
    {
      id: "sim_rpt_processing",
      merchant_id: MERCHANT_ID,
      report_type: "SETTLEMENTS",
      format: "CSV",
      status: "PROCESSING",
      period_start: "2026-11-01",
      period_end: "2026-11-30",
      requested_at: "2026-12-12T04:50:00Z",
      requested_by: "sim_user_merchant",
      simulation_label: SIM,
    },
    {
      id: "sim_rpt_failed",
      merchant_id: MERCHANT_ID,
      report_type: "BALANCE",
      format: "CSV",
      status: "FAILED",
      period_start: "2026-10-01",
      period_end: "2026-10-31",
      requested_at: "2026-12-02T02:00:00Z",
      requested_by: "sim_user_merchant",
      simulation_label: SIM,
    },
  ];
}

export function seedRoles(): Row[] {
  return [
    {
      id: "sim_role_admin",
      key: "platform_admin",
      label: "Platform admin",
      permissions: [...ROLE_PERMISSIONS.admin],
      user_count: 1,
      is_system: true,
    },
    {
      id: "sim_role_auditor",
      key: "auditor",
      label: "Auditor (hanya baca)",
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
      user_count: 1,
      is_system: true,
    },
    {
      id: "sim_role_finance_ops",
      key: "finance_ops",
      label: "Finance operations",
      permissions: [
        "admin:system:read",
        "admin:settlements:read",
        "admin:settlements:manage",
        "admin:withdrawals:read",
      ],
      user_count: 0,
      is_system: false,
    },
  ];
}
