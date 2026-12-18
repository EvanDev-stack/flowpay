import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Masukkan email yang valid."),
  password: z.string().min(8, "Kata sandi minimal 8 karakter."),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  email: z.string().email("Masukkan email yang valid."),
  password: z.string().min(12, "Kata sandi minimal 12 karakter."),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter."),
  email: z.string().email("Masukkan email yang valid."),
  message: z.string().trim().min(12, "Pesan minimal 12 karakter."),
});

export type ResourceFieldRule = {
  name: string;
  label: string;
  type: string;
  required?: boolean;
  min?: number;
  max?: number;
  minValue?: number;
  maxValue?: number;
  integer?: boolean;
  pattern?: string;
  patternMessage?: string;
  httpsOnly?: boolean;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Only http(s) URLs: blocks `javascript:`, `data:` and similar schemes. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** https only, except localhost for development. */
export function isSecureWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
}

function fieldRule(field: ResourceFieldRule) {
  let rule = z.string();
  if (field.required) rule = rule.min(field.min ?? 1, `${field.label} wajib diisi.`);
  else if (field.min) rule = rule.min(field.min, `${field.label} minimal ${field.min} karakter.`);
  if (field.max) rule = rule.max(field.max, `${field.label} maksimal ${field.max} karakter.`);
  if (field.type === "email") rule = rule.email("Masukkan email yang valid.");
  if (field.type === "url") {
    rule = rule.refine(
      field.httpsOnly ? isSecureWebhookUrl : isHttpUrl,
      field.httpsOnly
        ? "URL harus memakai https (http hanya untuk localhost)."
        : "Masukkan alamat URL http(s) yang valid.",
    );
  }
  if (field.pattern) {
    const regex = new RegExp(field.pattern);
    rule = rule.refine(
      (value) => regex.test(value),
      field.patternMessage ?? `${field.label} tidak valid.`,
    );
  }
  if (field.type === "number") {
    const lower = field.minValue;
    const upper = field.maxValue;
    rule = rule.refine((value) => {
      const number = Number(value);
      if (value.trim() === "" || !Number.isFinite(number)) return false;
      if (field.integer && !Number.isInteger(number)) return false;
      if (lower === undefined ? number <= 0 : number < lower) return false;
      return upper === undefined || number <= upper;
    }, numberMessage(field));
  }
  return rule;
}

function numberMessage(field: ResourceFieldRule): string {
  const parts = [field.integer ? "bilangan bulat" : "angka"];
  if (field.minValue === undefined) parts.push("lebih besar dari 0");
  else parts.push(`minimal ${field.minValue}`);
  if (field.maxValue !== undefined) parts.push(`maksimal ${field.maxValue}`);
  return `${field.label} harus berupa ${parts.join(", ")}.`;
}

export function validateResourceFields(
  fields: ResourceFieldRule[],
  values: Record<string, string>,
) {
  const shape: Record<string, z.ZodType<string>> = {};
  for (const field of fields) {
    const rule = fieldRule(field);
    // An optional field left empty is simply not sent; it must not fail format checks.
    shape[field.name] = field.required
      ? rule
      : z.string().superRefine((value, ctx) => {
          if (value.trim() === "") return;
          const checked = rule.safeParse(value);
          if (!checked.success) {
            ctx.addIssue({
              code: "custom",
              message: checked.error.issues[0]?.message ?? "Nilai tidak valid.",
            });
          }
        });
  }
  // Untouched fields are absent from `values`; treat them as empty strings.
  const normalised = Object.fromEntries(
    fields.map((field) => [field.name, values[field.name] ?? ""]),
  );
  return z.object(shape).safeParse(normalised);
}

/** Builds the request body: trims strings, drops empty optionals, sends numbers as numbers. */
export function buildResourcePayload(
  fields: ResourceFieldRule[],
  values: Record<string, string>,
): Record<string, string | number> {
  const payload: Record<string, string | number> = {};
  for (const field of fields) {
    const value = (values[field.name] ?? "").trim();
    if (value === "") continue;
    payload[field.name] = field.type === "number" ? Number(value) : value;
  }
  return payload;
}
