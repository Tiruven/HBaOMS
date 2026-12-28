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
  getNationalityForCountry,
  getCountryForNationality,
} from "@/lib/countries";
import {
  DEFAULT_REFUND_POLICIES,
  validateRefundPolicyRules,
  applyBulkRefundAdjustment,
  resolveTierRefund,
  fetchRefundPolicies,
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

  it("lib/countries.ts: bidirectional Country <-> Nationality lookup handles case & unknown values", () => {
    expect(COUNTRY_NATIONALITY_LIST.length).toBeGreaterThanOrEqual(50);
    expect(getNationalityForCountry("Mauritius")).toBe("Mauritian");
    expect(getNationalityForCountry("  france ")).toBe("French");
    expect(getNationalityForCountry("Atlantis")).toBeNull();
    expect(getNationalityForCountry("")).toBeNull();

    expect(getCountryForNationality("Mauritian")).toBe("Mauritius");
    expect(getCountryForNationality("BRITISH")).toBe("United Kingdom");
    expect(getCountryForNationality("Unknown")).toBeNull();
    expect(getCountryForNationality(null)).toBeNull();
  });

  it("lib/refundPolicy.ts: validates BVA-3 bounds (0..100, non-negative threshold) and bulk adjustments", () => {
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
