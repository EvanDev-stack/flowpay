import { apiDownload, apiRequest, buildQueryString } from "@/lib/api/client";
import { MERCHANT_ENDPOINTS, OPERATIONS, buildPath } from "@/lib/api/endpoints";
import { idempotentRequest } from "@/lib/api/idempotent-request";
import {
  createReportInputSchema,
  reportJobResponseSchema,
  reportListSchema,
} from "@/schemas/workflows";

export async function listReports() {
  const raw = await apiRequest<unknown>(
    `${MERCHANT_ENDPOINTS.reports}${buildQueryString({ page: 1, page_size: 50 })}`,
  );
  return reportListSchema.parse(raw);
}

export async function requestReportExport(input: {
  report_type: string;
  format: string;
  period_start: string;
  period_end: string;
}) {
  const body = createReportInputSchema().parse(input);
  const raw = await idempotentRequest<unknown>(OPERATIONS.createReportExport.path, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return reportJobResponseSchema.parse(raw).data;
}

export async function downloadReport(id: string) {
  return apiDownload(buildPath(OPERATIONS.downloadReport.path, { id }));
}
