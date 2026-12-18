import { apiRequest } from "@/lib/api/client";
import { OPERATIONS } from "@/lib/api/endpoints";

export type ContactMessageInput = { name: string; email: string; message: string };

export async function sendContactMessage(input: ContactMessageInput) {
  return apiRequest<unknown>(OPERATIONS.submitContact.path, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
