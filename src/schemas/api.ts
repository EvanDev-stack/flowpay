import { z } from "zod";

export const proposedProfileSchema = z.object({
  display_name: z.string(),
  avatar_url: z
    .string()
    .url()
    .refine((value) => /^https?:\/\//i.test(value), "Avatar harus berupa URL http(s).")
    .nullable(),
  preferences: z.record(z.string(), z.unknown()),
});

export const proposedSessionSchema = z.object({
  user_id: z.string().min(1),
  merchant_id: z.string().optional(),
  email: z.string().email(),
  profile: proposedProfileSchema,
  role: z.enum(["merchant", "admin"]),
  permissions: z.array(z.string()),
});

export const proposedPaginationSchema = z.object({
  page: z.number().int().positive(),
  page_size: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  total_pages: z.number().int().nonnegative(),
});

export const proposedRecordSchema = z.record(z.string(), z.unknown());

export const proposedListSchema = z.object({
  data: z.array(proposedRecordSchema),
  meta: proposedPaginationSchema,
});

export const proposedOverviewSchema = z.object({
  metrics: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: z.number(),
      change_percent: z.number().optional(),
    }),
  ),
  series: z.array(z.object({ label: z.string(), value: z.number() })),
  recent_transactions: z.array(proposedRecordSchema),
});

export const proposedSuccessSchema = z.object({
  data: z.unknown().optional(),
  message: z.string().optional(),
});
