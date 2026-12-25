// tests/unit/v8-features-and-fixes.test.ts
// Targeted Unit & Integration Tests for v8 Minor Features & Bug Fixes:
// - BUG-002: Service/Trip add-on eligibility after Check-Out / Auto Check-Out (client + server)
// - BUG-004: Auto-close past scheduled trips & same-tour time-overlap validation
// Covers EP, BVA-2, BVA-3, Decision Table, State Transition, and White-Box branches.

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  isTripPastEnd,
  isTripBookable,
  isTripAutoClosed,
  getTripDisplayStatus,
  SYSTEM_AUTO_CLOSE_ACTOR,
  runAutoCloseTrips,
  findOverlappingTripForTour,
  canBookAddonsForStay,
  type TripLifecycleRecord,
} from "@/lib/tripLifecycle";
import { getStatusStyle } from "@/lib/statusStyles";
import { getEffectiveRoomPrice, normalizePricingRuleDate } from "@/lib/searchUtils";
import { startOfMauritiusDay, endOfMauritiusDay } from "@/lib/time";
import { createMockSupabase } from "../helpers/mockSupabase";

const hoisted = vi.hoisted(() => ({
  supabase: null as any,
}));

vi.mock("@/lib/supabaseClient", () => ({
  get supabase() {
    return hoisted.supabase;
  },
}));

vi.mock("@/lib/staffAuth", () => ({
  getServiceSupabase: () => hoisted.supabase,
  requireStaffRole: async () => ({
    authorized: true,
    supabase: hoisted.supabase,
    staff: { email: "activities@hbaoms.com", role: "Activities Supervisor" },
  }),
}));

vi.mock("stripe", () => ({
  default: class MockStripe {
    checkout = {
      sessions: {
        create: async () => ({ id: "cs_v8_addon", url: "https://checkout.stripe.com/v8" }),
      },
    };
  },
}));

import { POST as createCheckoutPost } from "@/app/api/create-checkout-session/route";
import { GET as autoCloseGet, POST as autoClosePost } from "@/app/api/auto-close-trips/route";
import { GET as activitiesGet } from "@/app/api/operations/activities/route";

describe("v8 Features & Bug Fixes — Trip Lifecycle, Overlap Guard & Add-On Stay Validation", () => {
  const FIXED_NOW = new Date("2026-12-25T12:00:00.000Z");

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_v8_unit_key";
  });

  // --- BVA-3 + ST: isTripPastEnd & isTripBookable ---
  it("isTripPastEnd & isTripBookable enforce 3-value BVA around return_time and terminal statuses", () => {
    const base: TripLifecycleRecord = {
      trip_id: 1,
      tour_tour_id: 10,
      trip_date: "2026-12-25T00:00:00+04:00",
      start_time: "2026-12-25T09:00:00.000Z",
      return_time: "2026-12-25T12:00:00.000Z",
      trip_status: "Scheduled",
    };

    // 3-value BVA on return_time vs FIXED_NOW (12:00:00.000Z)
    expect(isTripPastEnd({ ...base, return_time: "2026-12-25T11:59:59.999Z" }, FIXED_NOW)).toBe(true);
    expect(isTripPastEnd({ ...base, return_time: "2026-12-25T12:00:00.000Z" }, FIXED_NOW)).toBe(true);
    expect(isTripPastEnd({ ...base, return_time: "2026-12-25T12:00:00.001Z" }, FIXED_NOW)).toBe(false);

    // Terminal statuses are never overdue for auto-closing and never bookable
    expect(isTripPastEnd({ ...base, trip_status: "Completed" }, FIXED_NOW)).toBe(false);
    expect(isTripPastEnd({ ...base, trip_status: "Cancelled" }, FIXED_NOW)).toBe(false);
    expect(isTripBookable({ ...base, start_time: "2026-12-26T09:00:00Z", return_time: "2026-12-26T12:00:00Z", trip_status: "Completed" }, FIXED_NOW)).toBe(false);
    expect(isTripBookable({ ...base, start_time: "2026-12-26T09:00:00Z", return_time: "2026-12-26T12:00:00Z", trip_status: "Cancelled" }, FIXED_NOW)).toBe(false);

    // Future open trip is bookable; started trip is not bookable
    expect(isTripBookable({ ...base, start_time: "2026-12-25T12:00:00.001Z", return_time: "2026-12-25T16:00:00.000Z" }, FIXED_NOW)).toBe(true);
    expect(isTripBookable({ ...base, start_time: "2026-12-25T12:00:00.000Z", return_time: "2026-12-25T16:00:00.000Z" }, FIXED_NOW)).toBe(false);

    // Missing return_time falls back to end of trip_date in Mauritius
    expect(isTripPastEnd({ ...base, trip_date: "2026-12-24", return_time: null }, FIXED_NOW)).toBe(true);
    expect(isTripPastEnd({ ...base, trip_date: "2026-12-26", return_time: null }, FIXED_NOW)).toBe(false);
    expect(isTripPastEnd({ ...base, trip_date: "", return_time: null }, FIXED_NOW)).toBe(false);
  });

  // --- WB + ST: runAutoCloseTrips & /api/auto-close-trips ---
  it("runAutoCloseTrips closes only overdue open trips and exposes GET/POST /api/auto-close-trips", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        trip: [
          { trip_id: 101, tour_tour_id: 1, trip_date: "2026-12-20", start_time: "2026-12-20T05:00:00Z", return_time: "2026-12-20T12:00:00Z", trip_status: "Scheduled" },
          { trip_id: 102, tour_tour_id: 1, trip_date: "2026-12-21", start_time: "2026-12-21T05:00:00Z", return_time: "2026-12-21T12:00:00Z", trip_status: "Pending" },
          { trip_id: 103, tour_tour_id: 1, trip_date: "2026-12-22", start_time: "2026-12-22T05:00:00Z", return_time: "2026-12-22T12:00:00Z", trip_status: "In Progress" },
          { trip_id: 104, tour_tour_id: 1, trip_date: "2026-12-30", start_time: "2026-12-30T05:00:00Z", return_time: "2026-12-30T12:00:00Z", trip_status: "Pending" },
          { trip_id: 105, tour_tour_id: 1, trip_date: "2026-12-19", start_time: "2026-12-19T05:00:00Z", return_time: "2026-12-19T12:00:00Z", trip_status: "Cancelled" },
        ],
      },
    });

    const result = await runAutoCloseTrips(hoisted.supabase, FIXED_NOW);
    expect(result.success).toBe(true);
    expect(result.count).toBe(3);
    expect(result.closedTripIds).toEqual([101, 102, 103]);

    // Calling again is idempotent (0 remaining overdue trips)
    const second = await runAutoCloseTrips(hoisted.supabase, FIXED_NOW);
    expect(second.count).toBe(0);

    // API endpoints return 200
    expect((await autoCloseGet()).status).toBe(200);
    expect((await autoClosePost()).status).toBe(200);
  });

  // --- EP + BVA-2 + DT: findOverlappingTripForTour ---
  it("findOverlappingTripForTour enforces 1 active departure per tour at overlapping times", () => {
    const existing: TripLifecycleRecord[] = [
      {
        trip_id: 10,
        tour_tour_id: 1,
        trip_date: "2026-12-26",
        start_time: "2026-12-26T09:00:00+04:00",
        return_time: "2026-12-26T13:00:00+04:00",
        trip_status: "Pending",
      },
      {
        trip_id: 11,
        tour_tour_id: 1,
        trip_date: "2026-12-26",
        start_time: "2026-12-26T14:00:00+04:00",
        return_time: "2026-12-26T17:00:00+04:00",
        trip_status: "Cancelled",
      },
    ];

    // Exact same tour & time -> conflict
    expect(
      findOverlappingTripForTour(
        { tour_tour_id: 1, start_time: "2026-12-26T09:00:00+04:00", return_time: "2026-12-26T13:00:00+04:00" },
        existing
      )?.trip_id
    ).toBe(10);

    // Partial overlap -> conflict
    expect(
      findOverlappingTripForTour(
        { tour_tour_id: 1, start_time: "2026-12-26T12:00:00+04:00", return_time: "2026-12-26T15:00:00+04:00" },
        existing
      )?.trip_id
    ).toBe(10);

    // Back-to-back touching boundary (13:00 start when #10 returns at 13:00) -> allowed
    expect(
      findOverlappingTripForTour(
        { tour_tour_id: 1, start_time: "2026-12-26T13:00:00+04:00", return_time: "2026-12-26T16:00:00+04:00" },
        existing
      )
    ).toBeNull();

    // Same time slot for DIFFERENT tour (tour_tour_id = 2) -> allowed
    expect(
      findOverlappingTripForTour(
        { tour_tour_id: 2, start_time: "2026-12-26T09:00:00+04:00", return_time: "2026-12-26T13:00:00+04:00" },
        existing
      )
    ).toBeNull();

    // Cancelled trip #11 is ignored
    expect(
      findOverlappingTripForTour(
        { tour_tour_id: 1, start_time: "2026-12-26T14:00:00+04:00", return_time: "2026-12-26T17:00:00+04:00" },
        existing
      )
    ).toBeNull();

    // Editing trip #10 itself (excludeTripId: 10) -> allowed
    expect(
      findOverlappingTripForTour(
        { tour_tour_id: 1, start_time: "2026-12-26T09:00:00+04:00", return_time: "2026-12-26T13:00:00+04:00", excludeTripId: 10 },
        existing
      )
    ).toBeNull();
  });

  // --- DT: canBookAddonsForStay (Client & Server guard for BUG-002) ---
  it("canBookAddonsForStay blocks Checked Out, Auto Checked Out, Cancelled & past check_out_date stays", () => {
    expect(
      canBookAddonsForStay({ bookingStatus: "Confirmed", stayStatus: "Scheduled", checkOutDate: "2026-12-28T12:00:00Z", now: FIXED_NOW }).eligible
    ).toBe(true);
    expect(
      canBookAddonsForStay({ bookingStatus: "Checked In", stayStatus: "Checked In", checkOutDate: "2026-12-28T12:00:00Z", now: FIXED_NOW }).eligible
    ).toBe(true);

    // Crucial BUG-002 regression: booking.booking_status is still "Confirmed" after Auto Checked Out
    expect(
      canBookAddonsForStay({ bookingStatus: "Confirmed", stayStatus: "Auto Checked Out", checkOutDate: "2026-12-28T12:00:00Z", now: FIXED_NOW }).eligible
    ).toBe(false);
    expect(
      canBookAddonsForStay({ bookingStatus: "Checked In", stayStatus: "Checked Out", checkOutDate: "2026-12-28T12:00:00Z", now: FIXED_NOW }).eligible
    ).toBe(false);
    expect(
      canBookAddonsForStay({ bookingStatus: "Confirmed", stayStatus: "Scheduled", checkOutDate: "2026-12-25T11:59:59Z", now: FIXED_NOW }).eligible
    ).toBe(false);
    expect(
      canBookAddonsForStay({ bookingStatus: "Cancelled", stayStatus: "Cancelled", checkOutDate: "2026-12-28T12:00:00Z", now: FIXED_NOW }).eligible
    ).toBe(false);
    expect(
      canBookAddonsForStay({ bookingStatus: "No Show", stayStatus: "Scheduled", checkOutDate: "2026-12-28T12:00:00Z", now: FIXED_NOW }).eligible
    ).toBe(false);
  });

  // --- Integration: Server-side addon block in POST /api/create-checkout-session ---
  it("POST /api/create-checkout-session rejects add-ons with HTTP 400 when stay is Checked Out or Auto Checked Out", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        booking: [
          { booking_id: 1, booking_status: "Confirmed" },
          { booking_id: 2, booking_status: "Checked Out" },
          { booking_id: 3, booking_status: "Confirmed" },
        ],
        check_in_out: [
          { booking_booking_id: 1, status: "Auto Checked Out", check_out_date: "2026-12-30T12:00:00Z" },
          { booking_booking_id: 2, status: "Checked Out", check_out_date: "2026-12-30T12:00:00Z" },
          { booking_booking_id: 3, status: "Scheduled", check_out_date: "2027-01-10T12:00:00Z" },
        ],
      },
    });

    const req = (bookingId: number) =>
      new Request("http://localhost/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutType: "addon", bookingId, totalAmount: 1500 }),
      });

    expect((await createCheckoutPost(req(1))).status).toBe(400);
    expect((await createCheckoutPost(req(2))).status).toBe(400);
    expect((await createCheckoutPost(req(3))).status).toBe(200);
  });

  // --- v8.1: Auto Closed display parity (helper + statusStyles + /api/operations/activities) ---
  it("v8.1: isTripAutoClosed, getTripDisplayStatus, getStatusStyle & GET /api/operations/activities distinguish Auto Closed trips", async () => {
    const autoClosed = { trip_status: "Completed", updated_by_: SYSTEM_AUTO_CLOSE_ACTOR };
    const manuallyCompleted = { trip_status: "Completed", updated_by_: "activities@hbaoms.com" };
    const pendingTrip = { trip_status: "Pending", updated_by_: SYSTEM_AUTO_CLOSE_ACTOR };

    expect(isTripAutoClosed(autoClosed)).toBe(true);
    expect(isTripAutoClosed(manuallyCompleted)).toBe(false);
    expect(isTripAutoClosed(pendingTrip)).toBe(false);
    expect(isTripAutoClosed(null)).toBe(false);

    expect(getTripDisplayStatus(autoClosed)).toBe("Auto Closed");
    expect(getTripDisplayStatus(manuallyCompleted)).toBe("Completed");
    expect(getTripDisplayStatus(null)).toBe("Pending");

    const style = getStatusStyle("Auto Closed");
    expect(style.label).toBe("Auto Closed");
    expect(style.icon).toBe("Bot");
    expect(style.badgeClass).toContain("purple");

    hoisted.supabase = createMockSupabase({
      tables: {
        trip: [
          {
            trip_id: 201,
            tour_tour_id: 1,
            trip_date: "2026-12-20T00:00:00+04:00",
            start_time: "2026-12-20T05:00:00Z",
            return_time: "2026-12-20T12:00:00Z",
            trip_status: "Completed",
            updated_by_: SYSTEM_AUTO_CLOSE_ACTOR,
          },
          {
            trip_id: 202,
            tour_tour_id: 1,
            trip_date: "2026-12-21T00:00:00+04:00",
            start_time: "2026-12-21T05:00:00Z",
            return_time: "2026-12-21T12:00:00Z",
            trip_status: "Completed",
            updated_by_: "admin@hbaoms.com",
          },
          {
            trip_id: 203,
            tour_tour_id: 1,
            trip_date: "2027-01-10T00:00:00+04:00",
            start_time: "2027-01-10T05:00:00Z",
            return_time: "2027-01-10T12:00:00Z",
            trip_status: "Pending",
            updated_by_: "admin@hbaoms.com",
          },
        ],
        trip_booking: [],
      },
    });

    const res = await activitiesGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    const byId = Object.fromEntries(json.manifests.map((m: any) => [m.trip_id, m]));
    expect(byId[201].isAutoClosed).toBe(true);
    expect(byId[202].isAutoClosed).toBe(false);
    expect(byId[203].isAutoClosed).toBe(false);
  });

  // --- v8.1 (BUG-005): Pricing rules display with empty dates & Mauritius UTC+4 TIMESTAMPTZ ---
  it("v8.1: normalizePricingRuleDate & getEffectiveRoomPrice apply active rules when browsing without dates", () => {
    // Mauritius midnight 2026-12-25 saved as 2026-12-24T20:00:00.000Z must normalize to 2026-12-25
    const startUtc = startOfMauritiusDay("2026-12-25");
    const endUtc = endOfMauritiusDay("2026-12-30");
    expect(normalizePricingRuleDate(startUtc)).toBe("2026-12-25");
    expect(normalizePricingRuleDate(endUtc)).toBe("2026-12-30");
    expect(normalizePricingRuleDate("2026-12-25")).toBe("2026-12-25");

    const room: any = { room_id: 101, room_type_room_type_id: 5, room_type: { price: 5000 } };
    const rules: any[] = [
      {
        pr_id: 1,
        room_type_room_type_id: 5,
        start_date: startUtc,
        end_date: endUtc,
        rate_override: 20,
        reason: "Peak Season",
      },
    ];

    // Browse without dates on referenceDate 2026-12-25 -> matches rule (+20%)
    const activeToday = getEffectiveRoomPrice(room, "", "", rules, "2026-12-25");
    expect(activeToday.effectivePrice).toBe(6000);
    expect(activeToday.activeRule?.pr_id).toBe(1);

    // Day before rule start in MUT (2026-12-24) -> MUST NOT falsely match 2026-12-24T20:00:00.000Z
    const dayBefore = getEffectiveRoomPrice(room, "", "", rules, "2026-12-24");
    expect(dayBefore.effectivePrice).toBe(5000);
    expect(dayBefore.activeRule).toBeUndefined();

    // Single check-in date without check-out date
    const singleDate = getEffectiveRoomPrice(room, "2026-12-28", "", rules, "2026-12-24");
    expect(singleDate.effectivePrice).toBe(6000);

    // Discount override (-15%) with explicit stay range overlapping rule
    const discountRules: any[] = [
      {
        pr_id: 2,
        room_type_room_type_id: 5,
        start_date: "2026-12-25",
        end_date: "2026-12-30",
        rate_override: -15,
        reason: "Early Bird",
      },
    ];
    const discounted = getEffectiveRoomPrice(room, "2026-12-26", "2026-12-29", discountRules);
    expect(discounted.effectivePrice).toBe(4250);
    expect(discounted.activeRule?.reason).toBe("Early Bird");

    // Room with missing room_type_room_type_id returns base price safely
    expect(getEffectiveRoomPrice({ room_id: 999 } as any, "", "", rules, "2026-12-25").effectivePrice).toBe(5000);
  });
});
