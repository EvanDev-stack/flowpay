/**
 * Schemas for the Stage 2 specialized workflows. Rows come from the SIMULATED generic lists; the
 * schemas validate the fields the UI renders and pass through additional backend fields so a new
 * backend column does not break parsing. Money values are numbers reported by the backend; the
 * browser never recomputes balances or settlement figures.
 */
import { z } from "zod";
import { proposedPaginationSchema } from "@/schemas/api";

const isoDate = z.string().min(1);
const optionalDate = isoDate.nullable().optional();

export function recordList<T extends z.ZodTypeAny>(item: T) {
  return z.object({ data: z.array(item), meta: proposedPaginationSchema });
}
export function recordData<T extends z.ZodTypeAny>(item: T) {
  return z.object({ data: item, message: z.string().optional() });
}

// ---- Transactions ---------------------------------------------------------------------------
export const transactionStatusSchema = z.enum(["PENDING", "SUCCESS", "FAILED", "EXPIRED"]);
export type TransactionStatus = z.infer<typeof transactionStatusSchema>;

export const transactionSummarySchema = z
  .object({
    id: z.string(),
    amount: z.coerce.number(),
    currency: z.string().default("IDR"),
    status: z.string(),
    payment_method: z.string().optional(),
    method: z.string().optional(),
    created_at: isoDate,
    merchant_id: z.string().optional(),
    merchant_name: z.string().optional(),
    fee: z.coerce.number().optional(),
    net_amount: z.coerce.number().optional(),
    reference: z.string().optional(),
    failure_reason: z.string().optional(),
  })
  .passthrough();
export type TransactionSummary = z.infer<typeof transactionSummarySchema>;
export const transactionListSchema = recordList(transactionSummarySchema);
export const transactionDataSchema = recordData(transactionSummarySchema);

// ---- Payment links & requests -----------------------------------------------------------------
export const paymentLinkSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    amount: z.coerce.number(),
    currency: z.string().default("IDR"),
    status: z.string(),
    description: z.string().nullable().optional(),
    url_path: z.string().optional(),
    created_at: isoDate,
    expires_at: optionalDate,
    clicks: z.coerce.number().optional(),
    paid_count: z.coerce.number().optional(),
  })
  .passthrough();
export type PaymentLink = z.infer<typeof paymentLinkSchema>;
export const paymentLinkListSchema = recordList(paymentLinkSchema);
export const paymentLinkDataSchema = recordData(paymentLinkSchema);

export const createPaymentLinkInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama tautan minimal 2 karakter.")
    .max(120, "Nama maksimal 120 karakter."),
  amount: z.coerce.number().positive("Jumlah harus lebih dari 0."),
  description: z.string().trim().max(500, "Deskripsi maksimal 500 karakter.").optional(),
});

export const paymentRequestSchema = z
  .object({
    id: z.string(),
    customer_email: z.string().email(),
    amount: z.coerce.number(),
    currency: z.string().default("IDR"),
    status: z.string(),
    description: z.string().nullable().optional(),
    due_at: optionalDate,
    created_at: isoDate,
    paid_at: optionalDate,
  })
  .passthrough();
export type PaymentRequest = z.infer<typeof paymentRequestSchema>;
export const paymentRequestListSchema = recordList(paymentRequestSchema);
export const paymentRequestDataSchema = recordData(paymentRequestSchema);

export const createPaymentRequestInputSchema = z.object({
  customer_email: z.string().trim().email("Masukkan email pelanggan yang valid."),
  amount: z.coerce.number().positive("Jumlah harus lebih dari 0."),
  description: z
    .string()
    .trim()
    .min(3, "Deskripsi minimal 3 karakter.")
    .max(500, "Deskripsi maksimal 500 karakter."),
  due_at: z.string().optional(),
});

// ---- Payment methods -------------------------------------------------------------------------
export const paymentMethodSchema = z
  .object({
    id: z.string(),
    method: z.string(),
    status: z.string(),
    currency: z.string().optional(),
    fee_percent: z.coerce.number().optional(),
    settlement_delay: z.string().optional(),
    instructions: z.string().optional(),
  })
  .passthrough();
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export const paymentMethodListSchema = recordList(paymentMethodSchema);
export const paymentMethodDataSchema = recordData(paymentMethodSchema);

// ---- Balance, accounts, ledger ----------------------------------------------------------------
export const accountSchema = z
  .object({
    id: z.string(),
    account_type: z.string(),
    balance: z.coerce.number(),
    currency: z.string().default("IDR"),
    status: z.string().optional(),
    updated_at: isoDate,
    pending_release_at: optionalDate,
  })
  .passthrough();
export type Account = z.infer<typeof accountSchema>;
export const accountListSchema = recordList(accountSchema);
export const accountDataSchema = recordData(accountSchema);

export const ledgerEntrySchema = z
  .object({
    id: z.string(),
    entry_type: z.enum(["CREDIT", "DEBIT"]),
    amount: z.coerce.number(),
    currency: z.string().default("IDR"),
    status: z.string().optional(),
    reference: z.string().optional(),
    description: z.string().optional(),
    balance_after: z.coerce.number().optional(),
    created_at: isoDate,
  })
  .passthrough();
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;
export const ledgerListSchema = recordList(ledgerEntrySchema);

// ---- Webhooks ---------------------------------------------------------------------------------
export const webhookEventSchema = z
  .object({
    id: z.string(),
    event_type: z.string(),
    delivery_status: z.string(),
    attempts: z.coerce.number().int(),
    last_status_code: z.coerce.number().int().nullable().optional(),
    created_at: isoDate,
    last_attempt_at: optionalDate,
    payload_preview: z.string().nullable().optional(),
    error_message: z.string().nullable().optional(),
  })
  .passthrough();
export type WebhookEvent = z.infer<typeof webhookEventSchema>;
export const webhookEventListSchema = recordList(webhookEventSchema);
export const webhookEventDataSchema = recordData(webhookEventSchema);

export const webhookConfigInputSchema = z.object({
  webhook_url: z
    .string()
    .trim()
    .url("Masukkan URL webhook yang valid.")
    .refine((value) => /^https:\/\//.test(value) || /^http:\/\/localhost(?::\d+)?\//.test(value), {
      message: "URL harus memakai https (http hanya untuk localhost).",
    }),
});

// ---- Merchant settings ------------------------------------------------------------------------
export const merchantSettingsInputSchema = z.object({
  business_name: z.string().trim().min(2, "Nama bisnis minimal 2 karakter.").max(120),
  support_email: z
    .string()
    .trim()
    .email("Masukkan email dukungan yang valid.")
    .optional()
    .or(z.literal("")),
  settlement_cutoff: z.string().trim().max(20).optional(),
});

export const merchantSettingRowSchema = z
  .object({
    id: z.string().optional(),
    key: z.string(),
    value: z.string().optional(),
    updated_at: isoDate.optional(),
    updated_by: z.string().optional(),
  })
  .passthrough();
export const merchantSettingListSchema = recordList(merchantSettingRowSchema);

// ---- Admin: merchants, fees, users --------------------------------------------------------------
export const merchantSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string().email(),
    status: z.string(),
    plan: z.string().optional(),
    created_at: isoDate,
    total_volume: z.coerce.number().optional(),
    transaction_count: z.coerce.number().int().optional(),
    contact_name: z.string().optional(),
  })
  .passthrough();
export type MerchantSummary = z.infer<typeof merchantSummarySchema>;
export const merchantListSchema = recordList(merchantSummarySchema);
export const merchantDataSchema = recordData(merchantSummarySchema);

export const createMerchantInputSchema = z.object({
  name: z.string().trim().min(2, "Nama merchant minimal 2 karakter.").max(120),
  email: z.string().trim().email("Masukkan email kontak yang valid."),
});

export const feeRuleSchema = z
  .object({
    id: z.string(),
    merchant_id: z.string(),
    rate: z.coerce.number(),
    currency: z.string().optional(),
    fixed_fee: z.coerce.number().optional(),
    status: z.string(),
    created_at: isoDate,
    updated_at: optionalDate,
    description: z.string().optional(),
  })
  .passthrough();
export type FeeRule = z.infer<typeof feeRuleSchema>;
export const feeListSchema = recordList(feeRuleSchema);
export const feeDataSchema = recordData(feeRuleSchema);

export const createFeeRuleInputSchema = z.object({
  merchant_id: z.string().trim().min(1, "ID merchant wajib diisi."),
  rate: z.coerce.number().positive("Tarif harus lebih dari 0.").max(100, "Tarif maksimal 100%."),
});

export const updateFeeRuleInputSchema = z
  .object({
    rate: z.coerce
      .number()
      .positive("Tarif harus lebih dari 0.")
      .max(100, "Tarif maksimal 100%.")
      .optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  })
  .refine((value) => value.rate !== undefined || value.status !== undefined, {
    message: "Tidak ada perubahan untuk disimpan.",
  });

export const adminUserSchema = z
  .object({
    id: z.string(),
    email: z.string().email(),
    role: z.string(),
    status: z.string(),
    permissions: z.array(z.string()).optional(),
    created_at: isoDate,
    last_active_at: optionalDate,
  })
  .passthrough();
export type AdminUser = z.infer<typeof adminUserSchema>;
export const adminUserListSchema = recordList(adminUserSchema);
export const adminUserDataSchema = recordData(adminUserSchema);

export const createAdminUserInputSchema = z.object({
  email: z.string().trim().email("Masukkan email pengguna yang valid."),
  role: z.string().trim().min(2, "Peran wajib diisi.").max(32),
});

export const updateAdminUserInputSchema = z
  .object({
    status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
    role: z.string().trim().min(2).max(32).optional(),
  })
  .refine((value) => value.status !== undefined || value.role !== undefined, {
    message: "Tidak ada perubahan untuk disimpan.",
  });

// ---- Admin: configuration, audit, security, system logs ------------------------------------------
export const configEntrySchema = z
  .object({
    id: z.string(),
    key: z.string(),
    value: z.string(),
    group: z.string(),
    value_type: z.enum(["string", "number", "boolean", "select"]).default("string"),
    options: z.array(z.string()).optional(),
    description: z.string().optional(),
    updated_at: isoDate,
    updated_by: z.string().optional(),
  })
  .passthrough();
export type ConfigEntry = z.infer<typeof configEntrySchema>;
export const configListSchema = recordList(configEntrySchema);

export const configurationInputSchema = z
  .record(z.string(), z.string())
  .refine((value) => Object.keys(value).length > 0, { message: "Tidak ada nilai yang disimpan." });

export const auditEntrySchema = z
  .object({
    id: z.string(),
    actor: z.string(),
    action: z.string(),
    target: z.string(),
    created_at: isoDate,
    ip_address: z.string().optional(),
    user_agent: z.string().optional(),
    before: z.unknown().optional(),
    after: z.unknown().optional(),
  })
  .passthrough();
export type AuditEntry = z.infer<typeof auditEntrySchema>;
export const auditListSchema = recordList(auditEntrySchema);
export const auditDataSchema = recordData(auditEntrySchema);

export const securityEventSchema = z
  .object({
    id: z.string(),
    severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
    event_type: z.string(),
    status: z.string(),
    actor: z.string().optional(),
    location: z.string().optional(),
    created_at: isoDate,
    acknowledged_at: optionalDate,
    acknowledged_by: z.string().nullable().optional(),
    detail: z.string().nullable().optional(),
  })
  .passthrough();
export type SecurityEvent = z.infer<typeof securityEventSchema>;
export const securityEventListSchema = recordList(securityEventSchema);
export const securityEventDataSchema = recordData(securityEventSchema);

export const systemLogSchema = z
  .object({
    id: z.string(),
    level: z.enum(["DEBUG", "INFO", "WARNING", "ERROR"]),
    service: z.string(),
    message: z.string(),
    created_at: isoDate,
    trace_id: z.string().optional(),
    meta: z.unknown().optional(),
  })
  .passthrough();
export type SystemLog = z.infer<typeof systemLogSchema>;
export const systemLogListSchema = recordList(systemLogSchema);
export const systemLogDataSchema = recordData(systemLogSchema);
