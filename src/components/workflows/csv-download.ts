/**
 * Client-side CSV export for rows already displayed from the (SIMULATED) backend. This never
 * creates a payment, settlement, or ledger movement; it only serializes data the page loaded.
 * Filenames and every row carry a SIMULATED marker so the output cannot be mistaken for a real
 * financial record.
 */

export type CsvCell = string | number | boolean | null | undefined;

function escapeCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) lines.push(row.map(escapeCell).join(","));
  return lines.join("\r\n");
}

/** Triggers a browser download of a CSV blob. No network request is made. */
export function downloadCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  const safeName = `simulated-${filename.replace(/[^\w.-]+/g, "_")}.csv`;
  const csv = buildCsv(headers, rows);
  // BOM helps spreadsheet apps read UTF-8 IDs and names correctly.
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke after the browser has started the download; an immediate revoke can cancel it.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
