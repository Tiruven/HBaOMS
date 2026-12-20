// lib/csvExport.ts
// Safe client-side CSV builder and downloader with formula-injection protection
// and RFC 4180 quoting.

import { mauritiusToday } from "@/lib/time";

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => unknown;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const PLAIN_NUMBER_RE = /^-?\d+(\.\d+)?$/;

/**
 * Escapes a single CSV cell value:
 * - Guards against spreadsheet formula injection (=, +, -, @, tab, CR)
 * - Applies RFC 4180 double-quote escaping when needed
 */
export function escapeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";

  let cellText = raw instanceof Date ? raw.toISOString() : String(raw);

  // Prefix formula-triggering characters with ' to block spreadsheet injection, sparing plain negatives like -1500.5
  if (typeof raw !== "number") {
    const trimmedLeft = cellText.trimStart();
    if (FORMULA_PREFIX_RE.test(trimmedLeft) && !PLAIN_NUMBER_RE.test(cellText.trim())) {
      cellText = `'${cellText}`;
    }
  }

  // RFC 4180 quote wrapping for cells containing commas, quotes, or newlines
  if (/[,"\n\r]/.test(cellText)) {
    return `"${cellText.replace(/"/g, '""')}"`;
  }

  return cellText;
}

/**
 * Builds a UTF-8 BOM-prefixed CSV string for clean Excel rendering.
 */
export function buildCsvString<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const headerLine = columns.map((column) => escapeCsvCell(column.header)).join(",");
  const bodyLines = rows.map((row) =>
    columns.map((column) => escapeCsvCell(column.value(row))).join(",")
  );
  // Prepend UTF-8 BOM so Microsoft Excel detects UTF-8 characters cleanly
  return "\uFEFF" + [headerLine, ...bodyLines].join("\r\n");
}

/**
 * Triggers a browser download of the generated CSV file using Mauritius today's date.
 */
export function downloadCsv<T>(
  filenamePrefix: string,
  rows: T[],
  columns: CsvColumn<T>[]
): { exportedCount: number; filename: string } {
  const cleanPrefix =
    filenamePrefix
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "hbaoms-export";

  const filename = `${cleanPrefix}-${mauritiusToday()}.csv`;
  const csvContent = buildCsvString(rows, columns);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { exportedCount: rows.length, filename };
}
