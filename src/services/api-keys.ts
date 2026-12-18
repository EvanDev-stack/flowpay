import { apiRequest, buildQueryString } from "@/lib/api/client";
import { MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import { idempotentRequest } from "@/lib/api/idempotent-request";
import {
  apiKeyListSchema,
  createApiKeyInputSchema,
  createApiKeyResponseSchema,
  revokeApiKeyResponseSchema,
  rotateApiKeyInputSchema,
  rotateApiKeyResponseSchema,
} from "@/schemas/workflows";

export async function listApiKeys(page = 1) {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS["api-keys"]}${buildQueryString({ page, page_size: 50 })}`,
  );
  return apiKeyListSchema.parse(raw);
}

/** The returned `secret` is shown once and must never be cached, logged, or persisted. */
export async function createApiKey(input: { name: string }) {
  const body = createApiKeyInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(MERCHANT_ENDPOINTS["api-keys"], {
    method: "POST",
    body: JSON.stringify(body),
  });
  return createApiKeyResponseSchema.parse(raw).data;
}

export async function revokeApiKey(id: string) {
  const raw = await idempotentRequest<unknown>(buildPath(OPERATIONS.revokeApiKey.path, { id }), {
    method: "POST",
  });
  return revokeApiKeyResponseSchema.parse(raw).data;
}

export async function rotateApiKey(id: string, input: { grace_period_hours: number }) {
  const body = rotateApiKeyInputSchema.parse(input);
  const raw = await idempotentRequest<unknown>(buildPath(OPERATIONS.rotateApiKey.path, { id }), {
    method: "POST",
    body: JSON.stringify(body),
  });
  return rotateApiKeyResponseSchema.parse(raw);
}
