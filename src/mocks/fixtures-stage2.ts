import type { Row } from "./fixtures";
import type { SimStore } from "./state";

/**
 * Extra SIMULATED rows for the Stage 2 specialized workflows. Nothing here represents a real
 * payment, settlement, balance, or user account; every value exists only to render the UI and
 * exercise permission-filtered, filtered, paginated and idempotent flows.
 */
export function seedStage2Collections(store: SimStore) {
  const generic = store.generic;
  const push = (key: string, row: Row) => {
    const list = generic[key] ?? [];
    list.push(row);
    generic[key] = list;
  };

  const MERCHANT_ID = "sim_merchant_01";

  // --- Enrich generic merchant rows --------------------------------------------------------------
  for (const row of generic["paymentLinks"] ?? []) {
    row["merchant_id"] = MERCHANT_ID;
    row["clicks"] = row["clicks"] ?? 0;
    row["paid_count"] = row["paid_count"] ?? 0;
    row["url_path"] = row["url_path"] ?? `pl_${String(row["id"]).slice(-6)}`;
    row["expires_at"] = row["expires_at"] ?? null;
    row["description"] = row["description"] ?? null;
  }
  push("paymentLinks", {
    id: "sim_link_02",
    merchant_id: MERCHANT_ID,
    name: "Paket desain November (simulasi)",
    amount: 750_000,
    currency: "IDR",
    description: "Contoh tautan yang telah kedaluwarsa.",
    status: "EXPIRED",
    url_path: "pl_simlink02",
    clicks: 2,
    paid_count: 0,
    created_at: "2026-11-20T09:15:00Z",
    expires_at: "2026-11-27T09:15:00Z",
  });

  for (const row of generic["paymentRequests"] ?? []) {
    row["merchant_id"] = MERCHANT_ID;
    row["due_at"] = row["due_at"] ?? null;
    row["paid_at"] = row["paid_at"] ?? null;
    row["description"] = row["description"] ?? null;
  }
  push("paymentRequests", {
    id: "sim_req_02",
    merchant_id: MERCHANT_ID,
    customer_email: "budi.customer@example.invalid",
    amount: 1_250_000,
    currency: "IDR",
    description: "Tagihan layanan November (simulasi).",
    status: "OVERDUE",
    created_at: "2026-11-18T13:40:00Z",
    due_at: "2026-12-02T13:40:00Z",
    paid_at: null,
  });

  for (const row of generic["paymentMethods"] ?? []) {
    row["currency"] = row["currency"] ?? "IDR";
    row["fee_percent"] = row["fee_percent"] ?? 0.7;
    row["settlement_delay"] = row["settlement_delay"] ?? "T+1 hari kerja (simulasi)";
    row["instructions"] =
      row["instructions"] ?? "Konfigurasi ditentukan penyedia; tidak ada transaksi nyata.";
  }

  // --- Ledger movements (SIMULATED; never a real balance) ------------------------------------------
  const ledger: Row[] = [
    {
      id: "lg_008",
      entry_type: "CREDIT",
      amount: 480_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "sim_txn_success",
      description: "Hasil transaksi simulasi",
      balance_after: 12_480_000,
      created_at: "2026-12-12T09:12:00Z",
    },
    {
      id: "lg_007",
      entry_type: "DEBIT",
      amount: -1_500_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "wd_001",
      description: "Penarikan diajukan (simulasi)",
      balance_after: 12_000_000,
      created_at: "2026-12-11T16:40:00Z",
    },
    {
      id: "lg_006",
      entry_type: "CREDIT",
      amount: 320_000,
      currency: "IDR",
      status: "PENDING",
      reference: "sim_txn_pending",
      description: "Dana menunggu pemrosesan settlement (simulasi)",
      balance_after: 13_500_000,
      created_at: "2026-12-12T08:05:00Z",
    },
    {
      id: "lg_005",
      entry_type: "CREDIT",
      amount: 990_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "sim_txn_failed",
      description: "Koreksi catatan simulasi",
      balance_after: 13_180_000,
      created_at: "2026-12-10T19:22:00Z",
    },
    {
      id: "lg_004",
      entry_type: "DEBIT",
      amount: -45_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "fee_service",
      description: "Biaya layanan bulan berjalan (simulasi)",
      balance_after: 12_190_000,
      created_at: "2026-12-01T00:05:00Z",
    },
    {
      id: "lg_003",
      entry_type: "CREDIT",
      amount: 1_200_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "stl_m11_a",
      description: "Settlement batch November (simulasi)",
      balance_after: 12_235_000,
      created_at: "2026-11-28T10:00:00Z",
    },
    {
      id: "lg_002",
      entry_type: "DEBIT",
      amount: -2_000_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "wd_seed",
      description: "Penarikan sebelumnya (simulasi)",
      balance_after: 11_035_000,
      created_at: "2026-11-21T11:30:00Z",
    },
    {
      id: "lg_001",
      entry_type: "CREDIT",
      amount: 850_000,
      currency: "IDR",
      status: "SETTLED",
      reference: "txn_seed",
      description: "Saldo awal demo (simulasi)",
      balance_after: 13_035_000,
      created_at: "2026-11-10T08:00:00Z",
    },
  ];
  for (const row of ledger) push("ledger", row);

  // --- Webhook delivery events -----------------------------------------------------------------------
  const webhookEvents: Row[] = [
    {
      id: "sim_evt_03",
      event_type: "payment.failed",
      delivery_status: "FAILED",
      attempts: 3,
      last_status_code: 500,
      created_at: "2026-12-12T07:45:00Z",
      last_attempt_at: "2026-12-12T07:52:00Z",
      payload_preview: '{"event_type":"payment.failed","payment_id":"sim_txn_failed"}',
      error_message: "Endpoint target mengembalikan 500 (simulasi).",
    },
    {
      id: "sim_evt_04",
      event_type: "refund.created",
      delivery_status: "SUCCESS",
      attempts: 1,
      last_status_code: 200,
      created_at: "2026-12-11T15:20:00Z",
      last_attempt_at: "2026-12-11T15:20:00Z",
      payload_preview: '{"event_type":"refund.created","refund_id":"rf_sim_001"}',
      error_message: null,
    },
    {
      id: "sim_evt_05",
      event_type: "settlement.completed",
      delivery_status: "FAILED",
      attempts: 2,
      last_status_code: 408,
      created_at: "2026-12-10T22:10:00Z",
      last_attempt_at: "2026-12-10T22:18:00Z",
      payload_preview: '{"event_type":"settlement.completed","batch_id":"stl_m11_a"}',
      error_message: "Koneksi ke target timeout (simulasi).",
    },
    {
      id: "sim_evt_06",
      event_type: "webhook.ping",
      delivery_status: "PENDING",
      attempts: 0,
      last_status_code: null,
      created_at: "2026-12-12T18:00:00Z",
      last_attempt_at: null,
      payload_preview: '{"event_type":"webhook.ping"}',
      error_message: null,
    },
  ];
  for (const row of webhookEvents) {
    row["merchant_id"] = MERCHANT_ID;
    push("webhookEvents", row);
  }

  // --- Admin: merchants enrichment ----------------------------------------------------------------------
  for (const row of generic["merchants"] ?? []) {
    row["plan"] = row["plan"] ?? "STANDARD";
    row["total_volume"] = row["total_volume"] ?? 0;
    row["transaction_count"] = row["transaction_count"] ?? 0;
    row["contact_name"] = row["contact_name"] ?? row["name"];
  }
  push("merchants", {
    id: "sim_merchant_pending_1",
    name: "Warung Kopi Nusantara (simulasi)",
    email: "ops@kopi-nusantara.example.invalid",
    contact_name: "Siti Aminah",
    status: "PENDING",
    plan: "STANDARD",
    total_volume: 0,
    transaction_count: 0,
    created_at: "2026-12-10T08:30:00Z",
  });

  // --- Admin: fee rules -----------------------------------------------------------------------------------
  const fees: Row[] = [
    {
      id: "sim_fee_02",
      merchant_id: "sim_merchant_02",
      rate: 0.9,
      fixed_fee: 1_500,
      currency: "IDR",
      status: "INACTIVE",
      description: "Tarif promosi lama (simulasi)",
      created_at: "2026-10-02T10:00:00Z",
      updated_at: "2026-11-01T09:00:00Z",
    },
    {
      id: "sim_fee_03",
      merchant_id: "sim_merchant_pending_1",
      rate: 1.2,
      fixed_fee: 2_500,
      currency: "IDR",
      status: "ACTIVE",
      description: "Tarif standar merchant baru (simulasi)",
      created_at: "2026-12-10T08:35:00Z",
      updated_at: "2026-12-10T08:35:00Z",
    },
  ];
  for (const row of fees) push("fees", row);
  for (const row of generic["fees"] ?? []) {
    row["fixed_fee"] = row["fixed_fee"] ?? 2_000;
    row["currency"] = row["currency"] ?? "IDR";
    row["description"] = row["description"] ?? "Tarif dasar (simulasi)";
    row["updated_at"] = row["updated_at"] ?? row["created_at"];
  }

  // --- Admin: users ------------------------------------------------------------------------------------------
  const users: Row[] = [
    {
      id: "sim_user_auditor",
      email: "auditor@example.test",
      role: "auditor",
      status: "ACTIVE",
      permissions: ["admin:audit:read", "admin:transactions:read"],
      created_at: "2026-10-05T08:00:00Z",
      last_active_at: "2026-12-15T18:12:00Z",
    },
    {
      id: "sim_user_ops",
      email: "ops.lead@example.test",
      role: "operator",
      status: "ACTIVE",
      permissions: ["admin:withdrawals:read", "admin:withdrawals:approve"],
      created_at: "2026-10-20T08:00:00Z",
      last_active_at: "2026-12-12T06:45:00Z",
    },
    {
      id: "sim_user_suspended",
      email: "former.ops@example.test",
      role: "operator",
      status: "SUSPENDED",
      permissions: [],
      created_at: "2026-08-11T08:00:00Z",
      last_active_at: "2026-11-02T12:00:00Z",
    },
  ];
  for (const row of users) push("users", row);
  for (const row of generic["users"] ?? []) {
    row["last_active_at"] = row["last_active_at"] ?? null;
    row["permissions"] = row["permissions"] ?? [];
  }

  // --- Admin: configuration entries ---------------------------------------------------------------------------
  const config: Row[] = [
    {
      id: "sim_cfg_02",
      key: "security.session_timeout_minutes",
      value: "30",
      group: "Keamanan",
      value_type: "number",
      description: "Batas idle sesi admin (simulasi).",
      updated_at: "2026-12-01T07:30:00Z",
      updated_by: "admin@example.test",
    },
    {
      id: "sim_cfg_03",
      key: "payout.min_withdrawal_idr",
      value: "50000",
      group: "Settlement",
      value_type: "number",
      description: "Penarikan minimum dalam IDR (simulasi).",
      updated_at: "2026-11-25T15:00:00Z",
      updated_by: "admin@example.test",
    },
    {
      id: "sim_cfg_04",
      key: "general.support_email",
      value: "support@flowpay.example.invalid",
      group: "Umum",
      value_type: "string",
      description: "Kontak dukungan yang ditampilkan (simulasi).",
      updated_at: "2026-11-20T10:00:00Z",
      updated_by: "admin@example.test",
    },
    {
      id: "sim_cfg_05",
      key: "general.maintenance_mode",
      value: "false",
      group: "Umum",
      value_type: "boolean",
      description: "Mode pemeliharaan global; tidak mengubah lalu lintas nyata.",
      updated_at: "2026-11-20T10:00:00Z",
      updated_by: "admin@example.test",
    },
  ];
  for (const row of config) push("configuration", row);
  for (const row of generic["configuration"] ?? []) {
    row["group"] = row["group"] ?? "Settlement";
    row["value_type"] = row["value_type"] ?? "string";
    row["description"] = row["description"] ?? "Nilai konfigurasi simulasi.";
    row["updated_by"] = row["updated_by"] ?? "admin@example.test";
  }

  // --- Audit logs ----------------------------------------------------------------------------------------------
  const auditLogs: Row[] = [
    {
      id: "sim_audit_02",
      actor: "admin@example.test",
      action: "merchant.suspend",
      target: "sim_merchant_02",
      created_at: "2026-12-12T09:40:00Z",
      ip_address: "203.0.113.10",
      before: { status: "ACTIVE" },
      after: { status: "SUSPENDED" },
    },
    {
      id: "sim_audit_03",
      actor: "ops.lead@example.test",
      action: "withdrawal.approve",
      target: "wd_001",
      created_at: "2026-12-11T16:42:00Z",
      ip_address: "203.0.113.11",
      before: { status: "PENDING" },
      after: { status: "APPROVED" },
    },
    {
      id: "sim_audit_04",
      actor: "auditor@example.test",
      action: "audit.export",
      target: "audit-logs:2026-12",
      created_at: "2026-12-11T12:00:00Z",
      ip_address: "203.0.113.12",
      before: null,
      after: { format: "CSV-SIMULATED" },
    },
    {
      id: "sim_audit_05",
      actor: "admin@example.test",
      action: "fee.update",
      target: "sim_fee_01",
      created_at: "2026-12-01T07:31:00Z",
      ip_address: "203.0.113.10",
      before: { rate: 0.6 },
      after: { rate: 0.7 },
    },
    {
      id: "sim_audit_06",
      actor: "unknown",
      action: "auth.login_failed",
      target: "admin@example.test",
      created_at: "2026-12-12T05:12:00Z",
      ip_address: "198.51.100.24",
      before: null,
      after: { attempts: 3 },
    },
  ];
  for (const row of auditLogs) push("auditLogs", row);

  // --- Security events ------------------------------------------------------------------------------------------
  const securityEvents: Row[] = [
    {
      id: "sim_sec_02",
      severity: "CRITICAL",
      event_type: "auth.burst_lockout",
      status: "OPEN",
      actor: "unknown",
      location: "198.51.100.24",
      created_at: "2026-12-12T05:14:00Z",
      acknowledged_at: null,
      acknowledged_by: null,
      detail: "5 percobaan login gagal berturut-turut untuk akun admin (simulasi).",
    },
    {
      id: "sim_sec_03",
      severity: "HIGH",
      event_type: "permission.escalation_blocked",
      status: "OPEN",
      actor: "former.ops@example.test",
      location: "203.0.113.40",
      created_at: "2026-12-10T20:02:00Z",
      acknowledged_at: null,
      acknowledged_by: null,
      detail: "Akses ke endpoint pengelolaan merchant ditolak oleh izin (simulasi).",
    },
    {
      id: "sim_sec_04",
      severity: "MEDIUM",
      event_type: "api_key.rotated",
      status: "ACKNOWLEDGED",
      actor: "merchant@example.test",
      location: "browser",
      created_at: "2026-12-09T11:20:00Z",
      acknowledged_at: "2026-12-09T11:35:00Z",
      acknowledged_by: "admin@example.test",
      detail: "Kunci API utama dipergantian oleh pemilik (simulasi).",
    },
    {
      id: "sim_sec_05",
      severity: "MEDIUM",
      event_type: "webhook.delivery_failure_spike",
      status: "OPEN",
      actor: "system",
      location: "sim_merchant_01",
      created_at: "2026-12-12T07:53:00Z",
      acknowledged_at: null,
      acknowledged_by: null,
      detail: "3 pengiriman webhook gagal berturut-turut (simulasi).",
    },
  ];
  for (const row of securityEvents) push("securityEvents", row);

  // --- System logs -------------------------------------------------------------------------------------------------
  const systemLogs: Row[] = [
    {
      id: "sim_log_02",
      level: "ERROR",
      service: "webhook-dispatcher",
      message: "Pengiriman event payment.failed gagal setelah 3 percobaan (simulasi).",
      created_at: "2026-12-12T07:52:00Z",
      trace_id: "tr_9c10",
      meta: { event_id: "sim_evt_03", attempts: 3 },
    },
    {
      id: "sim_log_03",
      level: "WARNING",
      service: "auth-service",
      message: "Lonjakan kegagalan login terdeteksi untuk satu identitas (simulasi).",
      created_at: "2026-12-12T05:13:00Z",
      trace_id: "tr_9b09",
      meta: { failures: 5 },
    },
    {
      id: "sim_log_04",
      level: "INFO",
      service: "settlement-engine",
      message: "Batch stl_m11_a ditandai MATCHED (simulasi).",
      created_at: "2026-12-11T23:10:00Z",
      trace_id: "tr_8a12",
      meta: { batch_id: "stl_m11_a" },
    },
    {
      id: "sim_log_05",
      level: "ERROR",
      service: "payout-gateway",
      message: "Koneksi ke bank simulasi sempat timeout; percobaan ulang dijadwalkan (simulasi).",
      created_at: "2026-12-10T21:44:00Z",
      trace_id: "tr_5e08",
      meta: { withdrawal_id: "wd_001" },
    },
    {
      id: "sim_log_06",
      level: "WARNING",
      service: "api-key-service",
      message: "Kunci API mendekati tanggal rotasi yang disarankan (simulasi).",
      created_at: "2026-12-10T09:10:00Z",
      trace_id: "tr_4c33",
      meta: { prefix: "fplive_demo" },
    },
    {
      id: "sim_log_07",
      level: "DEBUG",
      service: "scheduler",
      message: "Cron job pembersihan token berjalan sesuai jadwal (simulasi).",
      created_at: "2026-12-09T03:00:00Z",
      trace_id: "tr_6f22",
      meta: { duration_ms: 412 },
    },
  ];
  for (const row of systemLogs) push("systemLogs", row);
}
