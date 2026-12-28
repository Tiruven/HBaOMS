// app/api/refund-policies/route.ts
// GET/PUT endpoints for Admin-configurable cancellation refund rates (v9).

import { NextResponse } from "next/server";
import { getServiceSupabase, requireStaffRole } from "@/lib/staffAuth";
import {
  fetchRefundPolicies,
  getCanonicalTierLabel,
  validateRefundPolicyRules,
} from "@/lib/refundPolicy";
import { nowInstant } from "@/lib/time";
import type { RefundPolicyRule } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = getServiceSupabase();
    const { policies, usingDefaults } = await fetchRefundPolicies(supabase);
    return NextResponse.json({ policies, usingDefaults });
  } catch (err: any) {
    console.error("GET /api/refund-policies error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load refund policies." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    const authCheck = await requireStaffRole(["Admin"]);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { supabase, staff } = authCheck;
    const body = await req.json();
    const rules = body?.rules as RefundPolicyRule[];

    const validation = validateRefundPolicyRules(rules);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const now = nowInstant();
    const upsertRows = rules.map((r) => ({
      item_category: r.item_category,
      tier_key: r.tier_key,
      tier_label: getCanonicalTierLabel(r.tier_key, r.tier_label),
      min_threshold: r.min_threshold,
      threshold_unit: r.threshold_unit,
      refund_percent: r.refund_percent,
      sort_order: r.sort_order ?? 0,
      updated_by_: staff.email,
      date_updated: now,
    }));

    const { data, error } = await supabase
      .from("refund_policy")
      .upsert(upsertRows, { onConflict: "tier_key" })
      .select("*");

    if (error) {
      const msg = error.message || "";
      if (msg.includes("refund_policy") || error.code === "42P01" || error.code === "PGRST205") {
        return NextResponse.json(
          {
            error:
              "Table 'refund_policy' does not exist yet. Please run database/v9_additional_features.sql in Supabase first.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: msg || "Failed to save refund policies." }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      policies: data || upsertRows,
      updatedBy: staff.email,
      updatedAt: now,
    });
  } catch (err: any) {
    console.error("PUT /api/refund-policies error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update refund policies." },
      { status: 500 }
    );
  }
}
