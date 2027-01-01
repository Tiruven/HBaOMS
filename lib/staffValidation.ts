// lib/staffValidation.ts
// Pure validation and sanitization helpers for staff UI filters, pagination, and forms.

export const ALLOWED_PAGE_SIZES = [10, 20, 50] as const;
export type AllowedPageSize = (typeof ALLOWED_PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: AllowedPageSize = 10;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a positive base-10 page number from query/UI input.
 * Falls back to 1 on invalid/empty/non-integer values and clamps to [1, maxPage].
 */
export function parsePageParam(raw: string | null | undefined, maxPage?: number): number {
  const trimmed = (raw ?? "").trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  if (typeof maxPage === "number" && Number.isFinite(maxPage)) {
    return Math.min(parsed, Math.max(1, maxPage));
  }
  return parsed;
}

/**
 * Parses an allowed page size (10, 20, or 50). Defaults to 10.
 */
export function parsePageSizeParam(raw: string | null | undefined): AllowedPageSize {
  const trimmed = (raw ?? "").trim();
  if (!/^\d+$/.test(trimmed)) return DEFAULT_PAGE_SIZE;
  const parsed = Number.parseInt(trimmed, 10);
  return (ALLOWED_PAGE_SIZES as readonly number[]).includes(parsed)
    ? (parsed as AllowedPageSize)
    : DEFAULT_PAGE_SIZE;
}

function isRealCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

/**
 * Validates optional YYYY-MM-DD start/end date bounds.
 */
export function validateDateRange(
  from?: string,
  to?: string
): { valid: boolean; error: string | null } {
  const cleanFrom = (from ?? "").trim();
  const cleanTo = (to ?? "").trim();

  if (cleanFrom && !isRealCalendarDate(cleanFrom)) {
    return { valid: false, error: "Invalid start date format." };
  }
  if (cleanTo && !isRealCalendarDate(cleanTo)) {
    return { valid: false, error: "Invalid end date format." };
  }
  if (cleanFrom && cleanTo && cleanFrom > cleanTo) {
    return { valid: false, error: "Start date cannot be after end date." };
  }

  return { valid: true, error: null };
}

/**
 * Strips ASCII control characters and caps search input at 120 characters.
 */
export function sanitizeSearchInput(raw: string): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 120);
}

/**
 * Validates trimmed string length does not exceed max.
 */
export function validateMaxLength(
  value: string,
  max: number,
  fieldLabel: string
): string | null {
  const len = value.trim().length;
  if (len > max) {
    return `${fieldLabel} must be ${max} characters or fewer (currently ${len}).`;
  }
  return null;
}

/**
 * Validates a pricing rule rate override percentage strictly within (-100%, 100%) and non-zero.
 */
export function validatePricingRateOverride(
  raw: string | number
): { valid: boolean; value?: number; error: string | null } {
  const cleaned = typeof raw === "string" ? raw.trim() : String(raw);
  if (!cleaned) {
    return { valid: false, error: "Please enter a valid numeric rate override percentage." };
  }

  const numRate = Number(cleaned);
  if (!Number.isFinite(numRate)) {
    return { valid: false, error: "Please enter a valid numeric rate override percentage." };
  }
  if (numRate === 0) {
    return { valid: false, error: "Rate override percentage cannot be zero." };
  }
  if (numRate >= 100) {
    return { valid: false, error: "Rate override must be less than 100% (cannot be 100% or higher)." };
  }
  if (numRate <= -100) {
    return { valid: false, error: "Rate override must be greater than -100% (cannot be -100% or lower)." };
  }

  return { valid: true, value: numRate, error: null };
}
