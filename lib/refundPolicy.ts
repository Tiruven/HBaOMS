// lib/refundPolicy.ts
// Admin-configurable graduated cancellation refund policy helpers & bulk adjustments (v9).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { RefundPolicyCategory, RefundPolicyRule } from "@/lib/types";

export const VALID_POLICY_CATEGORIES: RefundPolicyCategory[] = [
  "room",
  "scheduled_service",
  "trip",
  "on_demand_service",
];

export const DEFAULT_REFUND_POLICIES: RefundPolicyRule[] = [
  { item_category: "room", tier_key: "room_high", tier_label: "7 or more days before check-in", min_threshold: 7, threshold_unit: "days", refund_percent: 100, sort_order: 1 },
  { item_category: "room", tier_key: "room_mid", tier_label: "3 to 6 days before check-in", min_threshold: 3, threshold_unit: "days", refund_percent: 50, sort_order: 2 },
  { item_category: "room", tier_key: "room_low", tier_label: "2 days or less before check-in", min_threshold: 0, threshold_unit: "days", refund_percent: 0, sort_order: 3 },
  { item_category: "scheduled_service", tier_key: "service_high", tier_label: "48 or more hours before slot start", min_threshold: 48, threshold_unit: "hours", refund_percent: 100, sort_order: 1 },
  { item_category: "scheduled_service", tier_key: "service_mid", tier_label: "24 to 47 hours before slot start", min_threshold: 24, threshold_unit: "hours", refund_percent: 50, sort_order: 2 },
  { item_category: "scheduled_service", tier_key: "service_low", tier_label: "Under 24 hours before slot start", min_threshold: 0, threshold_unit: "hours", refund_percent: 0, sort_order: 3 },
  { item_category: "trip", tier_key: "trip_high", tier_label: "48 or more hours before departure", min_threshold: 48, threshold_unit: "hours", refund_percent: 100, sort_order: 1 },
  { item_category: "trip", tier_key: "trip_mid", tier_label: "24 to 47 hours before departure", min_threshold: 24, threshold_unit: "hours", refund_percent: 50, sort_order: 2 },
  { item_category: "trip", tier_key: "trip_low", tier_label: "Under 24 hours before departure", min_threshold: 0, threshold_unit: "hours", refund_percent: 0, sort_order: 3 },
  { item_category: "on_demand_service", tier_key: "ondemand_pending", tier_label: "Pending (before service starts)", min_threshold: 0, threshold_unit: "status", refund_percent: 100, sort_order: 1 },
];

export type RefundPresetKey = "standard" | "flexible" | "strict" | "non_refundable";
export type RefundBulkScope = "all" | "room" | "service_trip";
export type RefundBulkMode = "preset" | "set_percent" | "delta";

export const REFUND_PRESETS: Record<
  RefundPresetKey,
  { label: string; description: string; percents: Record<string, number> }
> = {
  standard: {
    label: "Standard",
    description: "100% / 50% / 0% graduated ladder",
    percents: {
      room_high: 100,
      room_mid: 50,
      room_low: 0,
      service_high: 100,
      service_mid: 50,
      service_low: 0,
      trip_high: 100,
      trip_mid: 50,
      trip_low: 0,
      ondemand_pending: 100,
    },
  },
  flexible: {
    label: "Flexible",
    description: "100% / 75% / 25% guest-friendly",
    percents: {
      room_high: 100,
      room_mid: 75,
      room_low: 25,
      service_high: 100,
      service_mid: 75,
      service_low: 25,
      trip_high: 100,
      trip_mid: 75,
      trip_low: 25,
      ondemand_pending: 100,
    },
  },
  strict: {
    label: "Strict",
    description: "50% / 25% / 0% peak-season protection",
    percents: {
      room_high: 50,
      room_mid: 25,
      room_low: 0,
      service_high: 50,
      service_mid: 25,
      service_low: 0,
      trip_high: 50,
      trip_mid: 25,
      trip_low: 0,
      ondemand_pending: 50,
    },
  },
  non_refundable: {
    label: "Non-Refundable",
    description: "0% across all selected tiers",
    percents: {
      room_high: 0,
      room_mid: 0,
      room_low: 0,
      service_high: 0,
      service_mid: 0,
      service_low: 0,
      trip_high: 0,
      trip_mid: 0,
      trip_low: 0,
      ondemand_pending: 0,
    },
  },
};

function matchesScope(category: RefundPolicyCategory, scope: RefundBulkScope): boolean {
  if (scope === "all") return true;
  if (scope === "room") return category === "room";
  return (
    category === "scheduled_service" ||
    category === "trip" ||
    category === "on_demand_service"
  );
}

/**
 * Applies a bulk preset, flat percentage, or +/- percentage adjustment to matching tiers.
 * Clamps all resulting percentages cleanly to [0, 100].
 */
export function applyBulkRefundAdjustment(
  rules: RefundPolicyRule[],
  options: {
    scope: RefundBulkScope;
    mode: RefundBulkMode;
    preset?: RefundPresetKey;
    flatPercent?: number;
    deltaPercent?: number;
  }
): RefundPolicyRule[] {
  const { scope, mode, preset = "standard", flatPercent = 0, deltaPercent = 0 } = options;

  return rules.map((rule) => {
    if (!matchesScope(rule.item_category, scope)) {
      return rule;
    }

    let nextPercent = rule.refund_percent;
    if (mode === "preset") {
      const presetMap = REFUND_PRESETS[preset]?.percents;
      if (presetMap && typeof presetMap[rule.tier_key] === "number") {
        nextPercent = presetMap[rule.tier_key];
      }
    } else if (mode === "set_percent") {
      nextPercent = Math.round(flatPercent);
    } else if (mode === "delta") {
      nextPercent = Math.round(rule.refund_percent + deltaPercent);
    }

    return {
      ...rule,
      refund_percent: Math.min(100, Math.max(0, nextPercent)),
    };
  });
}

/**
 * Validates refund policy rules before saving to the database.
 */
export function validateRefundPolicyRules(
  rules: RefundPolicyRule[]
): { valid: boolean; error?: string } {
  if (!Array.isArray(rules) || rules.length === 0) {
    return { valid: false, error: "At least one refund policy tier is required." };
  }

  for (const rule of rules) {
    if (!rule.tier_key || typeof rule.tier_key !== "string") {
      return { valid: false, error: "Every refund tier must have a valid tier_key." };
    }
    if (!VALID_POLICY_CATEGORIES.includes(rule.item_category)) {
      return { valid: false, error: `Invalid category "${rule.item_category}" for tier "${rule.tier_key}".` };
    }
    if (
      typeof rule.refund_percent !== "number" ||
      Number.isNaN(rule.refund_percent) ||
      !Number.isInteger(rule.refund_percent) ||
      rule.refund_percent < 0 ||
      rule.refund_percent > 100
    ) {
      return {
        valid: false,
        error: `Refund percentage for "${rule.tier_label || rule.tier_key}" must be an integer between 0 and 100.`,
      };
    }
    if (
      typeof rule.min_threshold !== "number" ||
      Number.isNaN(rule.min_threshold) ||
      !Number.isInteger(rule.min_threshold) ||
      rule.min_threshold < 0
    ) {
      return {
        valid: false,
        error: `Minimum threshold for "${rule.tier_label || rule.tier_key}" must be a non-negative integer.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Matches the highest qualifying refund tier for a given category and metric value (days or hours).
 */
export function resolveTierRefund(
  policies: RefundPolicyRule[],
  category: RefundPolicyCategory,
  metricValue: number
): RefundPolicyRule | null {
  const candidates = policies
    .filter((p) => p.item_category === category)
    .sort((a, b) => b.min_threshold - a.min_threshold);

  if (candidates.length === 0) return null;

  return candidates.find((p) => metricValue >= p.min_threshold) || candidates[candidates.length - 1];
}

/**
 * Loads refund_policy rows from Supabase; falls back gracefully to DEFAULT_REFUND_POLICIES
 * if the table has not been created yet or contains no rows.
 */
export async function fetchRefundPolicies(
  supabase: SupabaseClient
): Promise<{ policies: RefundPolicyRule[]; usingDefaults: boolean }> {
  try {
    const { data, error } = await supabase
      .from("refund_policy")
      .select("*")
      .order("item_category", { ascending: true })
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return { policies: DEFAULT_REFUND_POLICIES, usingDefaults: true };
    }

    return { policies: data as RefundPolicyRule[], usingDefaults: false };
  } catch {
    return { policies: DEFAULT_REFUND_POLICIES, usingDefaults: true };
  }
}
