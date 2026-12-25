// lib/searchUtils.ts
import { Room, PricingRule } from "@/lib/types";
import { instantToMauritiusParts, mauritiusToday } from "@/lib/time";

export interface OccupiedStay {
  room_id: number;
  check_in_date: string;
  check_out_date: string;
}

/**
 * Normalizes a pricing_rule date (bare YYYY-MM-DD or UTC TIMESTAMPTZ instant)
 * into a Mauritius (UTC+4) calendar date string "YYYY-MM-DD".
 * Prevents startOfMauritiusDay() values (e.g. "2026-12-24T20:00:00.000Z") from shifting back 1 day.
 */
export function normalizePricingRuleDate(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return instantToMauritiusParts(trimmed).dateStr;
}

/**
 * Checks if a room has an active confirmed booking overlapping the target stay dates.
 * Standard interval overlap: (newCheckIn < existingCheckOut) && (newCheckOut > existingCheckIn)
 */
export function isRoomAvailableForDates(
  roomId: number,
  checkIn: string,
  checkOut: string,
  occupiedStays: OccupiedStay[]
): boolean {
  if (!checkIn || !checkOut) return true;

  return !occupiedStays.some((stay) => {
    if (stay.room_id !== roomId) return false;
    const stayIn = stay.check_in_date.split("T")[0];
    const stayOut = stay.check_out_date.split("T")[0];
    return checkIn < stayOut && checkOut > stayIn;
  });
}

/**
 * Calculates effective price for a room over given stay dates based on active pricing rules.
 * When checkInDate/checkOutDate are omitted (e.g. browsing /customer/rooms or /),
 * defaults to referenceDate (Mauritius today) so active overrides display immediately.
 */
export function getEffectiveRoomPrice(
  room: Room,
  checkInDate: string,
  checkOutDate: string,
  pricingRules: PricingRule[],
  referenceDate: string = mauritiusToday()
): { basePrice: number; effectivePrice: number; activeRule?: PricingRule } {
  const basePrice = room.room_type?.price || 5000;
  if (!room.room_type_room_type_id) {
    return { basePrice, effectivePrice: basePrice };
  }

  const effectiveStart = checkInDate || referenceDate;
  const effectiveEnd = checkOutDate || effectiveStart;

  const activeRule = pricingRules.find((rule) => {
    if (rule.room_type_room_type_id !== room.room_type_room_type_id) return false;
    const ruleStart = normalizePricingRuleDate(rule.start_date);
    const ruleEnd = normalizePricingRuleDate(rule.end_date);
    return effectiveStart <= ruleEnd && effectiveEnd >= ruleStart;
  });

  if (!activeRule) {
    return { basePrice, effectivePrice: basePrice };
  }

  const effectivePrice = Math.round(basePrice * (1 + activeRule.rate_override / 100));
  return { basePrice, effectivePrice, activeRule };
}

