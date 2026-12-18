import { ZodError } from "zod";

export type ApiErrorPayload = {
  code?: string;
  message?: string;
  request_id?: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(status: number, payload: ApiErrorPayload, fallbackMessage: string) {
    super(payload.message || fallbackMessage);
    this.name = "ApiError";
    this.status = status;
    this.code = payload.code || "UNKNOWN_ERROR";
    this.requestId = payload.request_id ?? null;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ZodError) {
    return "Respons dari server tidak sesuai kontrak API yang diharapkan.";
  }
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan yang tidak diketahui.";
}
