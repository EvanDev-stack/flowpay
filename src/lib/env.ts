import { z } from "zod";

const clientEnvironmentSchema = z.object({
  VITE_API_BASE_URL: z.string().url().optional(),
  VITE_ENABLE_MSW: z.enum(["true", "false"]).optional(),
  VITE_ENABLE_SSE: z.enum(["true", "false"]).optional(),
});

const rawEnvironment = import.meta.env as ImportMetaEnv & {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_ENABLE_MSW?: string;
  readonly VITE_ENABLE_SSE?: string;
};

export const clientEnvironment = clientEnvironmentSchema.safeParse({
  VITE_API_BASE_URL: rawEnvironment.VITE_API_BASE_URL || undefined,
  VITE_ENABLE_MSW: rawEnvironment.VITE_ENABLE_MSW,
  VITE_ENABLE_SSE: rawEnvironment.VITE_ENABLE_SSE,
});

export function getApiBaseUrl(): string {
  if (!clientEnvironment.success) {
    throw new Error("La configuración de la API no es válida.");
  }
  const baseUrl = clientEnvironment.data.VITE_API_BASE_URL;
  if (!baseUrl) {
    throw new Error("La API aún no está configurada. Define VITE_API_BASE_URL.");
  }
  return baseUrl.replace(/\/$/, "");
}
