// tests/unit/v9-features.test.ts
// Unit & API integration tests for HBaOMS v9 Additional Features:
// - Room gallery image helpers (lib/imageUtils.ts)
// - Paired Country / Nationality lookup helpers (lib/countries.ts)
// - Configurable Refund Policy rules, validation, bulk change & fallback (lib/refundPolicy.ts)
// - Custom policy overrides in lib/pricing.ts
// - GET/PUT /api/refund-policies RBAC, validation, save & missing-table handling

import { describe, it, expect, vi, beforeEach } from "vitest";
import { parseGalleryImages, getRoomGalleryImages, FALLBACK_IMAGES } from "@/lib/imageUtils";
import {
  COUNTRY_NATIONALITY_LIST,
  ALL_COUNTRIES,
  ALL_NATIONALITIES,
  getNationalityForCountry,
  isPassportRequired,
  validateGuestPassport,
} from "@/lib/countries";
import {
  DEFAULT_REFUND_POLICIES,
  validateRefundPolicyRules,
  applyBulkRefundAdjustment,
  resolveTierRefund,
  fetchRefundPolicies,
  getCanonicalTierLabel,
  formatTierWindowHint,
} from "@/lib/refundPolicy";
import {
  computeRoomRefund,
  computeScheduledServiceRefund,
  computeOnDemandServiceRefund,
  computeTripRefund,
  computeBookingCancellationPreview,
} from "@/lib/pricing";
import { createMockSupabase } from "../helpers/mockSupabase";

const hoisted = vi.hoisted(() => ({
  supabase: null as any,
  authResult: {
    authorized: true,
    staff: { email: "admin@hbaoms.com", role: "Admin" },
    status: 200,
    error: "",
  },
}));

vi.mock("@/lib/staffAuth", () => ({
  getServiceSupabase: () => hoisted.supabase,
  requireStaffRole: async () =>
    hoisted.authResult.authorized
      ? { authorized: true, supabase: hoisted.supabase, staff: hoisted.authResult.staff }
      : { authorized: false, status: hoisted.authResult.status, error: hoisted.authResult.error },
}));

import { GET as getRefundPolicies, PUT as putRefundPolicies } from "@/app/api/refund-policies/route";

describe("v9 Unit & Integration Tests", () => {
  beforeEach(() => {
    hoisted.authResult = {
      authorized: true,
      staff: { email: "admin@hbaoms.com", role: "Admin" },
      status: 200,
      error: "",
    };
  });

  it("lib/imageUtils.ts: parseGalleryImages & getRoomGalleryImages deduplicate and fall back cleanly", () => {
    expect(parseGalleryImages(null)).toEqual([]);
    expect(parseGalleryImages(["https://img/a.jpg", "", "  ", "https://img/b.jpg"])).toEqual([
      "https://img/a.jpg",
      "https://img/b.jpg",
    ]);
    expect(parseGalleryImages(JSON.stringify(["https://img/c.jpg"]))).toEqual(["https://img/c.jpg"]);
    expect(parseGalleryImages("not-json")).toEqual([]);
    expect(parseGalleryImages(123)).toEqual([]);

    const gallery = getRoomGalleryImages({
      image_path: "https://img/main.jpg",
      gallery_images: ["https://img/main.jpg", "https://img/slide2.jpg", "https://img/slide3.jpg"],
      room_type: { image_path: "https://img/type.jpg" },
    });
    expect(gallery).toEqual([
      "https://img/main.jpg",
      "https://img/slide2.jpg",
      "https://img/slide3.jpg",
    ]);

    expect(getRoomGalleryImages({ image_path: null, gallery_images: [], room_type: null })).toEqual([
      FALLBACK_IMAGES.room,
    ]);
  });

  it("lib/countries.ts: full 249 ISO 3166-1 list, Mauritius/Mauritian pinned first, one-way lookup & passport validation", () => {
    expect(COUNTRY_NATIONALITY_LIST.length).toBe(249);
    expect(ALL_COUNTRIES.length).toBe(249);
    expect(ALL_COUNTRIES[0]).toBe("Mauritius");
    expect(ALL_NATIONALITIES[0]).toBe("Mauritian");

    // Zero duplicate ISO codes, countries, or nationalities
    expect(new Set(COUNTRY_NATIONALITY_LIST.map((c) => c.code)).size).toBe(249);
    expect(new Set(ALL_COUNTRIES).size).toBe(249);
    expect(new Set(ALL_NATIONALITIES).size).toBe(ALL_NATIONALITIES.length);

    // One-way Country -> Nationality lookup
    expect(getNationalityForCountry("Mauritius")).toBe("Mauritian");
    expect(getNationalityForCountry("  france ")).toBe("French");
    expect(getNationalityForCountry("Atlantis")).toBeNull();
    expect(getNationalityForCountry("")).toBeNull();

    // Passport validation: Mauritian exempt, non-Mauritian required (5..30 chars)
    expect(isPassportRequired("Mauritian")).toBe(false);
    expect(isPassportRequired("  mauritian ")).toBe(false);
    expect(isPassportRequired("French")).toBe(true);
    expect(isPassportRequired("")).toBe(true);

    expect(validateGuestPassport("Mauritian", "").valid).toBe(true);
    expect(validateGuestPassport("French", "").valid).toBe(false);
    expect(validateGuestPassport("French", "AB12").valid).toBe(false);
    expect(validateGuestPassport("French", "AB123").valid).toBe(true);
    expect(validateGuestPassport("French", "A".repeat(31)).valid).toBe(false);
  });

  it("lib/refundPolicy.ts: validates BVA-3 bounds, cross-tier monotonic ordering, tier labels & bulk adjustments", () => {
    expect(validateRefundPolicyRules(DEFAULT_REFUND_POLICIES).valid).toBe(true);
    expect(validateRefundPolicyRules([]).valid).toBe(false);
    expect(validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], tier_key: "" }]).valid).toBe(false);
    expect(
      validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], item_category: "bad" as any }]).valid
    ).toBe(false);

    // BVA-3 on refund_percent: -1 (invalid), 0 (valid), 100 (valid), 101 (invalid)
    expect(validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], refund_percent: -1 }]).valid).toBe(false);
    expect(validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], refund_percent: 0 }]).valid).toBe(true);
    expect(validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], refund_percent: 100 }]).valid).toBe(true);
    expect(validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], refund_percent: 101 }]).valid).toBe(false);

    // Negative threshold invalid
    expect(validateRefundPolicyRules([{ ...DEFAULT_REFUND_POLICIES[0], min_threshold: -1 }]).valid).toBe(false);

    // Cross-tier threshold inversion (Tier 1 min_threshold <= Tier 2 min_threshold)
    const invertedThreshold = DEFAULT_REFUND_POLICIES.map((p) =>
      p.tier_key === "room_high" ? { ...p, min_threshold: 3 } : p
    );
    expect(validateRefundPolicyRules(invertedThreshold).valid).toBe(false);

    const invertedThresholdLow = DEFAULT_REFUND_POLICIES.map((p) =>
      p.tier_key === "trip_mid" ? { ...p, min_threshold: 0 } : p
    );
    expect(validateRefundPolicyRules(invertedThresholdLow).valid).toBe(false);

    // Cross-tier refund rate inversion (Tier 1 refund_percent < Tier 2 refund_percent)
    const invertedRate = DEFAULT_REFUND_POLICIES.map((p) =>
      p.tier_key === "room_high" ? { ...p, refund_percent: 40 } : p
    );
    expect(validateRefundPolicyRules(invertedRate).valid).toBe(false);

    // Valid equal refund rates (Non-Refundable preset: 0/0/0) with valid thresholds
    const nonRef = applyBulkRefundAdjustment(DEFAULT_REFUND_POLICIES, {
      scope: "all",
      mode: "preset",
      preset: "non_refundable",
    });
    expect(validateRefundPolicyRules(nonRef).valid).toBe(true);

    // Clean tier labels & dynamic live window hints
    expect(getCanonicalTierLabel("room_mid", "3 to 6 days before check-in")).toBe("Standard Notice (Tier 2)");
    expect(getCanonicalTierLabel("custom_key", "Custom Label")).toBe("Custom Label");

    const roomTiers = DEFAULT_REFUND_POLICIES.filter((p) => p.item_category === "room");
    expect(formatTierWindowHint(roomTiers[0], roomTiers)).toBe("≥ 7 days");
    expect(formatTierWindowHint(roomTiers[1], roomTiers)).toBe("3–6 days");
    expect(formatTierWindowHint(roomTiers[2], roomTiers)).toBe("0–2 days");
    expect(
      formatTierWindowHint(
        DEFAULT_REFUND_POLICIES.find((p) => p.tier_key === "ondemand_pending")!,
        []
      )
    ).toBe("While Pending");

    // Bulk preset on rooms only leaves services untouched
    const roomsStrict = applyBulkRefundAdjustment(DEFAULT_REFUND_POLICIES, {
      scope: "room",
      mode: "preset",
      preset: "strict",
    });
    expect(roomsStrict.find((r) => r.tier_key === "room_high")?.refund_percent).toBe(50);
    expect(roomsStrict.find((r) => r.tier_key === "service_high")?.refund_percent).toBe(100);

    // Bulk set_percent on service_trip clamps >100 to 100
    const serviceFlat = applyBulkRefundAdjustment(DEFAULT_REFUND_POLICIES, {
      scope: "service_trip",
      mode: "set_percent",
      flatPercent: 120,
    });
    expect(serviceFlat.find((r) => r.tier_key === "trip_low")?.refund_percent).toBe(100);
    expect(serviceFlat.find((r) => r.tier_key === "room_low")?.refund_percent).toBe(0);

    // Bulk delta clamps negative values to 0
    const deltaDown = applyBulkRefundAdjustment(DEFAULT_REFUND_POLICIES, {
      scope: "all",
      mode: "delta",
      deltaPercent: -60,
    });
    expect(deltaDown.find((r) => r.tier_key === "room_high")?.refund_percent).toBe(40);
    expect(deltaDown.find((r) => r.tier_key === "room_mid")?.refund_percent).toBe(0);

    expect(resolveTierRefund(DEFAULT_REFUND_POLICIES, "room", 7)?.tier_key).toBe("room_high");
    expect(resolveTierRefund(DEFAULT_REFUND_POLICIES, "room", 4)?.tier_key).toBe("room_mid");
    expect(resolveTierRefund(DEFAULT_REFUND_POLICIES, "room", 1)?.tier_key).toBe("room_low");
    expect(resolveTierRefund([], "room", 5)).toBeNull();
  });

  it("lib/pricing.ts: applies custom refund policies to room, service, trip & preview calculations", () => {
    const strictPolicies = applyBulkRefundAdjustment(DEFAULT_REFUND_POLICIES, {
      scope: "all",
      mode: "preset",
      preset: "strict",
    });

    const farFutureDate = "2099-12-30";
    const farFutureIso = "2099-12-30T10:00:00.000Z";

    expect(computeRoomRefund(10000, farFutureDate, false, strictPolicies).refundPercent).toBe(50);
    expect(computeScheduledServiceRefund(1, 2000, farFutureIso, "Pending", false, strictPolicies).refundPercent).toBe(50);
    expect(computeOnDemandServiceRefund(2, 1000, "Pending", false, strictPolicies).refundPercent).toBe(50);
    expect(computeTripRefund(3, 4000, farFutureIso, "Pending", false, strictPolicies).refundPercent).toBe(50);

    const preview = computeBookingCancellationPreview({
      roomAmountPaid: 10000,
      checkInDate: farFutureDate,
      serviceBookings: [{ sb_id: 1, total_amount: 2000, service_type: "on_demand", sb_status: "Pending" }],
      tripBookings: [{ trip_trip_id: 3, total_amount: 4000, start_time: farFutureIso, tb_status: "Pending" }],
      customPolicies: strictPolicies,
    });
    expect(preview.totalRefundAmount).toBe(8000);
  });

  it("GET/PUT /api/refund-policies: handles default fallback, RBAC 403, 400 validation, 200 save & 503 missing table", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {},
      tableErrors: { refund_policy: { message: 'relation "refund_policy" does not exist', code: "42P01" } },
    });

    // GET falls back gracefully to defaults
    const getRes = await getRefundPolicies();
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.usingDefaults).toBe(true);
    expect(getJson.policies.length).toBe(DEFAULT_REFUND_POLICIES.length);

    // PUT unauthorized -> 403
    hoisted.authResult = { authorized: false, staff: null as any, status: 403, error: "Forbidden" };
    const unauthRes = await putRefundPolicies(
      new Request("http://localhost/api/refund-policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: DEFAULT_REFUND_POLICIES }),
      })
    );
    expect(unauthRes.status).toBe(403);

    // PUT invalid percent -> 400
    hoisted.authResult = {
      authorized: true,
      staff: { email: "admin@hbaoms.com", role: "Admin" },
      status: 200,
      error: "",
    };
    const badRes = await putRefundPolicies(
      new Request("http://localhost/api/refund-policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: [{ ...DEFAULT_REFUND_POLICIES[0], refund_percent: 150 }] }),
      })
    );
    expect(badRes.status).toBe(400);

    // PUT inverted tier ordering -> 400
    const invertedRes = await putRefundPolicies(
      new Request("http://localhost/api/refund-policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rules: DEFAULT_REFUND_POLICIES.map((r) =>
            r.tier_key === "room_high" ? { ...r, refund_percent: 20 } : r
          ),
        }),
      })
    );
    expect(invertedRes.status).toBe(400);

    // PUT missing table -> 503
    const missingRes = await putRefundPolicies(
      new Request("http://localhost/api/refund-policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: DEFAULT_REFUND_POLICIES }),
      })
    );
    expect(missingRes.status).toBe(503);

    // PUT with valid table -> 200 + fetchRefundPolicies returns usingDefaults: false
    hoisted.supabase = createMockSupabase({
      tables: {
        refund_policy: [],
      },
    });
    const okRes = await putRefundPolicies(
      new Request("http://localhost/api/refund-policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: DEFAULT_REFUND_POLICIES }),
      })
    );
    expect(okRes.status).toBe(200);

    const loaded = await fetchRefundPolicies(hoisted.supabase);
    expect(loaded.usingDefaults).toBe(false);
    expect(loaded.policies.length).toBe(DEFAULT_REFUND_POLICIES.length);
  });
});
