/**
 * Response/request schemas for the PROPOSED workflow endpoints (API keys, withdrawals,
 * settlements, providers, team, reports, roles). Responses are parsed so a backend that drifts
 * from the proposed contract fails loudly instead of rendering wrong money or permissions.
 */
import { z } from "zod";
import { proposedPaginationSchema } from "@/schemas/api";

const isoDate = z.string().min(1);
const nullableDate = isoDate.nullable().optional();

export function listOf<T extends z.ZodTypeAny>(item: T) {
  return z.object({ data: z.array(item), meta: proposedPaginationSchema });
}

export function dataOf<T extends z.ZodTypeAny>(item: T) {
  return z.object({ data: item, message: z.string().optional() });
}

// ---- API keys -------------------------------------------------------------------------------
export const apiKeyStatusSchema = z.enum(["ACTIVE", "EXPIRING", "REVOKED"]);

export const apiKeySchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Non-secret, display-only prefix. The full secret is never returned by list/detail calls. */
  key_prefix: z.string(),
  status: apiKeyStatusSchema,
  created_at: isoDate,
  last_used_at: nullableDate,
  expires_at: nullableDate,
  revoked_at: nullableDate,
});
export type ApiKey = z.infer<typeof apiKeySchema>;

export const apiKeyListSchema = listOf(apiKeySchema);

/** Returned exactly once by create/rotate. `secret` is absent on an idempotent replay. */
export const apiKeyIssuedSchema = apiKeySchema.extend({ secret: z.string().min(1).optional() });
export type ApiKeyIssued = z.infer<typeof apiKeyIssuedSchema>;

export const createApiKeyResponseSchema = dataOf(apiKeyIssuedSchema);
export const rotateApiKeyResponseSchema = z.object({
  data: apiKeyIssuedSchema,
  previous_key: apiKeySchema,
  message: z.string().optional(),
});
export const revokeApiKeyResponseSchema = dataOf(apiKeySchema);

export const createApiKeyInputSchema = z.object({
  name: z.string().trim().min(3, "Nama minimal 3 karakter.").max(64, "Nama maksimal 64 karakter."),
});
export const rotateApiKeyInputSchema = z.object({
  grace_period_hours: z.number().int().min(0).max(168),
});

// ---- Withdrawals ----------------------------------------------------------------------------
export const withdrawalStatusSchema = z.enum([
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);
export type WithdrawalStatus = z.infer<typeof withdrawalStatusSchema>;

export const withdrawalSummarySchema = z.object({
  id: z.string(),
  merchant_id: z.string(),
  merchant_name: z.string().optional(),
  amount: z.number(),
  fee: z.number(),
  net_amount: z.number(),
  currency: z.string(),
  status: withdrawalStatusSchema,
  bank_name: z.string(),
  bank_account_masked: z.string(),
  requested_by: z.string(),
  requested_at: isoDate,
  decided_at: nullableDate,
  decision_note: z.string().nullable().optional(),
});
export type WithdrawalSummary = z.infer<typeof withdrawalSummarySchema>;

export const withdrawalTimelineEntrySchema = z.object({
  status: z.string(),
  at: isoDate,
  actor: z.string(),
  note: z.string().optional(),
});

export const withdrawalDetailSchema = withdrawalSummarySchema.extend({
  available_balance: z.number(),
  risk_flags: z.array(z.string()),
  decided_by: z.string().nullable().optional(),
  timeline: z.array(withdrawalTimelineEntrySchema),
});
export type WithdrawalDetail = z.infer<typeof withdrawalDetailSchema>;

export const withdrawalListSchema = listOf(withdrawalSummarySchema);
export const withdrawalDetailResponseSchema = dataOf(withdrawalDetailSchema);

export const approveWithdrawalInputSchema = z.object({
  note: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional(),
});
export const merchantWithdrawalInputSchema = z.object({
  amount: z.coerce.number().positive("Jumlah harus lebih dari 0."),
  bank_account_id: z.string().trim().min(4, "ID rekening minimal 4 karakter.").max(64),
});

export const rejectWithdrawalInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Alasan penolakan minimal 5 karakter.")
    .max(500, "Alasan maksimal 500 karakter."),
});

// ---- Settlements & reconciliation -----------------------------------------------------------
export const settlementStatusSchema = z.enum(["PENDING", "PROCESSING", "SETTLED", "FAILED"]);
export const reconciliationStatusSchema = z.enum(["PENDING", "MATCHED", "DISCREPANCY", "RESOLVED"]);
export type ReconciliationStatus = z.infer<typeof reconciliationStatusSchema>;

export const settlementSummarySchema = z.object({
  id: z.string(),
  merchant_id: z.string(),
  merchant_name: z.string().optional(),
  period_start: z.string(),
  period_end: z.string(),
  currency: z.string(),
  gross_amount: z.number(),
  fee_amount: z.number(),
  net_amount: z.number(),
  transaction_count: z.number().int(),
  status: settlementStatusSchema,
  reconciliation_status: reconciliationStatusSchema,
  settled_at: nullableDate,
});
export type SettlementSummary = z.infer<typeof settlementSummarySchema>;

export const settlementItemSchema = z.object({
  transaction_id: z.string(),
  amount: z.number(),
  fee: z.number(),
  net_amount: z.number(),
  provider_reference: z.string(),
  reconciliation_status: reconciliationStatusSchema,
});

/** All reconciliation figures come from the backend; the browser never recomputes them. */
export const settlementDetailSchema = settlementSummarySchema.extend({
  reconciliation: z.object({
    expected_amount: z.number(),
    provider_reported_amount: z.number().nullable(),
    difference: z.number().nullable(),
    last_checked_at: isoDate,
  }),
  items: z.array(settlementItemSchema),
  resolution: z
    .object({ note: z.string(), resolved_by: z.string(), resolved_at: isoDate })
    .nullable()
    .optional(),
});
export type SettlementDetail = z.infer<typeof settlementDetailSchema>;

export const settlementListSchema = listOf(settlementSummarySchema);
export const settlementDetailResponseSchema = dataOf(settlementDetailSchema);

export const resolveSettlementInputSchema = z.object({
  note: z
    .string()
    .trim()
    .min(10, "Catatan penyelesaian minimal 10 karakter.")
    .max(1000, "Catatan maksimal 1000 karakter."),
});

// ---- Providers ------------------------------------------------------------------------------
export const providerSchema = z.object({
  id: z.string(),
  merchant_id: z.string(),
  provider_code: z.string(),
  display_name: z.string(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  routing_weight: z.number().int().min(0).max(100),
  payment_methods: z.array(z.string()),
  health_status: z.enum(["HEALTHY", "DEGRADED", "DOWN"]),
  health_checked_at: isoDate,
  updated_at: isoDate,
});
export type Provider = z.infer<typeof providerSchema>;
export const providerListSchema = listOf(providerSchema);
export const providerResponseSchema = dataOf(providerSchema);

export const merchantProviderUpdateSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
    routing_weight: z
      .number({ message: "Bobot harus berupa angka." })
      .int("Bobot harus bilangan bulat.")
      .min(0, "Bobot minimal 0.")
      .max(100, "Bobot maksimal 100.")
      .optional(),
  })
  .refine((value) => value.status !== undefined || value.routing_weight !== undefined, {
    message: "Tidak ada perubahan untuk disimpan.",
  });
export const adminProviderUpdateSchema = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) });

// ---- Team & permissions ---------------------------------------------------------------------
export const teamRoleKeySchema = z.enum(["OWNER", "FINANCE", "DEVELOPER", "VIEWER"]);
export const teamMemberSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string().nullable(),
  role: teamRoleKeySchema,
  status: z.enum(["ACTIVE", "INVITED", "SUSPENDED"]),
  permissions: z.array(z.string()),
  last_active_at: nullableDate,
});
export type TeamMember = z.infer<typeof teamMemberSchema>;
export const teamListSchema = listOf(teamMemberSchema);
export const teamMemberResponseSchema = dataOf(teamMemberSchema);

export const permissionDescriptorSchema = z.object({
  key: z.string(),
  label: z.string(),
  group: z.string(),
  description: z.string(),
});
export type PermissionDescriptor = z.infer<typeof permissionDescriptorSchema>;

export const merchantPermissionCatalogSchema = z.object({
  roles: z.array(
    z.object({ key: teamRoleKeySchema, label: z.string(), permissions: z.array(z.string()) }),
  ),
  permissions: z.array(permissionDescriptorSchema),
});
export type MerchantPermissionCatalog = z.infer<typeof merchantPermissionCatalogSchema>;

export const adminPermissionCatalogSchema = z.object({
  permissions: z.array(permissionDescriptorSchema),
});

export const inviteTeamMemberInputSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254, "Email maksimal 254 karakter.")
    .email("Masukkan email yang valid."),
  role: teamRoleKeySchema.exclude(["OWNER"], { message: "Pilih peran yang valid." }),
});
export const updateTeamMemberInputSchema = z
  .object({
    role: teamRoleKeySchema.exclude(["OWNER"]).optional(),
    permissions: z.array(z.string()).optional(),
    status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Tidak ada perubahan untuk disimpan.",
  });

export const adminRoleSchema = z.object({
  id: z.string(),
  key: z.string(),
  label: z.string(),
  permissions: z.array(z.string()),
  user_count: z.number().int(),
  is_system: z.boolean(),
});
export type AdminRole = z.infer<typeof adminRoleSchema>;
export const adminRoleListSchema = listOf(adminRoleSchema);
export const adminRoleResponseSchema = dataOf(adminRoleSchema);
export const updateAdminRoleInputSchema = z.object({
  permissions: z.array(z.string()).min(1, "Peran harus memiliki minimal satu izin."),
});

// ---- Report exports -------------------------------------------------------------------------
export const REPORT_TYPES = ["TRANSACTIONS", "SETTLEMENTS", "BALANCE"] as const;
export const REPORT_FORMATS = ["CSV"] as const;
export const reportStatusSchema = z.enum(["QUEUED", "PROCESSING", "READY", "FAILED", "EXPIRED"]);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const reportJobSchema = z.object({
  id: z.string(),
  report_type: z.enum(REPORT_TYPES),
  format: z.enum(REPORT_FORMATS),
  status: reportStatusSchema,
  period_start: z.string(),
  period_end: z.string(),
  requested_at: isoDate,
  completed_at: nullableDate,
  expires_at: nullableDate,
  row_count: z.number().int().nullable().optional(),
});
export type ReportJob = z.infer<typeof reportJobSchema>;
export const reportListSchema = listOf(reportJobSchema);
export const reportJobResponseSchema = dataOf(reportJobSchema);

const MAX_REPORT_RANGE_DAYS = 366;
export function createReportInputSchema(today: Date = new Date()) {
  return z
    .object({
      report_type: z.enum(REPORT_TYPES, { message: "Pilih jenis laporan." }),
      format: z.enum(REPORT_FORMATS, { message: "Pilih format." }),
      period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai wajib diisi."),
      period_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal akhir wajib diisi."),
    })
    .superRefine((value, context) => {
      const start = Date.parse(`${value.period_start}T00:00:00Z`);
      const end = Date.parse(`${value.period_end}T00:00:00Z`);
      if (Number.isNaN(start) || Number.isNaN(end)) return;
      const endOfToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
      if (end < start) {
        context.addIssue({
          code: "custom",
          path: ["period_end"],
          message: "Tanggal akhir tidak boleh sebelum tanggal mulai.",
        });
      } else if (end > endOfToday) {
        context.addIssue({
          code: "custom",
          path: ["period_end"],
          message: "Tanggal akhir tidak boleh di masa depan.",
        });
      } else if ((end - start) / 86_400_000 + 1 > MAX_REPORT_RANGE_DAYS) {
        context.addIssue({
          code: "custom",
          path: ["period_end"],
          message: `Rentang maksimal ${MAX_REPORT_RANGE_DAYS} hari.`,
        });
      }
    });
}
