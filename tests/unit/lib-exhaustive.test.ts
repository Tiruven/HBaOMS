// tests/unit/lib-exhaustive.test.ts
// Exhaustive unit tests across lib/ modules: pricing, roomReadiness, time/timeUtils,
// searchUtils/searchValidation, staffValidation, csvExport, statusStyles, utils, imageUtils,
// email, capacity, refundHelper, autoCheckout, and staffAuth.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createMockSupabase } from "../helpers/mockSupabase";

const hoisted = vi.hoisted(() => ({
  supabase: null as any,
  authUserId: "user_adm_1" as string | null,
  currentEmail: "admin@hbaoms.com",
  sendMailMock: vi.fn(async () => ({ messageId: "msg_123" })),
  stripeRetrieveMock: vi.fn(async () => ({ payment_intent: "pi_123" })),
  stripeRefundCreateMock: vi.fn(async () => ({ id: "re_123" })),
}));

vi.mock("@/lib/supabaseClient", () => ({
  get supabase() {
    return hoisted.supabase;
  },
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () =>
    new Proxy(
      {},
      {
        get(_t, prop) {
          return hoisted.supabase?.[prop as any];
        },
      }
    ),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => ({ userId: hoisted.authUserId }),
  currentUser: async () =>
    hoisted.authUserId
      ? { id: hoisted.authUserId, primaryEmailAddress: { emailAddress: hoisted.currentEmail } }
      : null,
}));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: (...args: any[]) => hoisted.sendMailMock(...args),
    }),
  },
}));

vi.mock("stripe", () => ({
  default: class MockStripe {
    checkout = {
      sessions: {
        retrieve: (...args: any[]) => hoisted.stripeRetrieveMock(...args),
      },
    };
    refunds = {
      create: (...args: any[]) => hoisted.stripeRefundCreateMock(...args),
    };
  },
}));

import {
  computeRoomRefund,
  computeScheduledServiceRefund,
  computeOnDemandServiceRefund,
  computeTripRefund,
  computeBookingCancellationPreview,
} from "@/lib/pricing";
import { getRoomReadiness, fetchAllRoomsReadiness } from "@/lib/roomReadiness";
import {
  parseToInstant,
  mauritiusToday,
  mauritiusToInstant,
  instantToMauritiusParts,
  startOfMauritiusDay,
  endOfMauritiusDay,
  addHours,
  addDaysToMauritiusDate,
  hoursUntil,
  isPast,
  isWithinStay,
  formatMauritius,
} from "@/lib/time";
import {
  parseDateOnly,
  isWithinStayWindow,
  computeSlotEndTime,
  isWithinOperatingHours,
  getDaysUntil,
  getHoursUntil,
} from "@/lib/timeUtils";
import { isRoomAvailableForDates, getEffectiveRoomPrice } from "@/lib/searchUtils";
import { searchParamsSchema } from "@/lib/searchValidation";
import {
  parsePageParam,
  parsePageSizeParam,
  validateDateRange,
  validateMaxLength,
} from "@/lib/staffValidation";
import { downloadCsv, escapeCsvCell } from "@/lib/csvExport";
import { getStatusStyle } from "@/lib/statusStyles";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { getImageUrl } from "@/lib/imageUtils";
import {
  sendEmail,
  buildBookingConfirmationHtml,
  buildCancellationHtml,
  buildCheckInReminderHtml,
} from "@/lib/email";
import { checkTripCapacity, getTripsRemainingSeatsBatch } from "@/lib/capacity";
import { executeStripeAndDbRefund } from "@/lib/refundHelper";
import { syncRoomMaintenanceStatus, requireStaffRole } from "@/lib/staffAuth";
import { runAutoCheckout } from "@/lib/autoCheckout";

describe("Exhaustive Unit Tests - lib/ Core Logic & Validations", () => {
  beforeEach(() => {
    vi.useRealTimers();
    hoisted.supabase = createMockSupabase();
    hoisted.authUserId = "user_adm_1";
    hoisted.currentEmail = "admin@hbaoms.com";
    hoisted.sendMailMock.mockReset();
    hoisted.sendMailMock.mockResolvedValue({ messageId: "msg_123" });
    hoisted.stripeRetrieveMock.mockReset();
    hoisted.stripeRetrieveMock.mockResolvedValue({ payment_intent: "pi_123" });
    hoisted.stripeRefundCreateMock.mockReset();
    hoisted.stripeRefundCreateMock.mockResolvedValue({ id: "re_123" });
    delete process.env.EMAIL_HOST;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
    delete process.env.STRIPE_SECRET_KEY;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lib/pricing.ts: covers hotel-initiated, scheduled/on-demand, trip, and full preview bundles", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T06:00:00.000Z"));

    const hotelRoom = computeRoomRefund(5000, "2026-12-11", true);
    expect(hotelRoom.refundPercent).toBe(100);
    expect(hotelRoom.refundAmount).toBe(5000);

    expect(computeScheduledServiceRefund(1, 1000, "2026-12-15T10:00:00Z", "In Progress").refundAmount).toBe(0);
    expect(computeScheduledServiceRefund(1, 1000, "2026-12-10T10:00:00Z", "Pending", true).refundPercent).toBe(100);
    expect(computeScheduledServiceRefund(1, 1000, "2026-12-12T06:00:00Z", "Pending").refundPercent).toBe(100);
    expect(computeScheduledServiceRefund(1, 1000, "2026-12-11T06:00:00Z", "Pending").refundPercent).toBe(50);
    expect(computeScheduledServiceRefund(1, 1000, "2026-12-10T12:00:00Z", "Pending").refundPercent).toBe(0);

    expect(computeOnDemandServiceRefund(2, 500, "Cancelled", false).refundAmount).toBe(0);

    expect(computeTripRefund(3, 2000, "2026-12-15T10:00:00Z", "Completed").refundAmount).toBe(0);
    expect(computeTripRefund(3, 2000, "2026-12-10T08:00:00Z", "Pending", true).refundPercent).toBe(100);
    expect(computeTripRefund(3, 2000, "2026-12-12T06:00:00Z", "Pending").refundPercent).toBe(100);
    expect(computeTripRefund(3, 2000, "2026-12-11T06:00:00Z", "Pending").refundPercent).toBe(50);
    expect(computeTripRefund(3, 2000, "2026-12-10T12:00:00Z", "Pending").refundPercent).toBe(0);

    const preview = computeBookingCancellationPreview({
      roomAmountPaid: 10000,
      checkInDate: "2026-12-20",
      serviceBookings: [
        { sb_id: 1, total_amount: 1000, service_type: "on_demand", sb_status: "Pending" },
        { sb_id: 2, total_amount: 2000, time_in: "2026-12-20T10:00:00Z", service_type: "scheduled", sb_status: "Pending" },
        { sb_id: 3, total_amount: 999, service_type: "on_demand", sb_status: "Cancelled" },
      ],
      tripBookings: [
        { trip_trip_id: 10, total_amount: 3000, start_time: "2026-12-20T09:00:00Z", tb_status: "Pending" },
        { trip_trip_id: 11, total_amount: 999, start_time: "2026-12-20T09:00:00Z", tb_status: "Cancelled" },
      ],
      isHotelInitiated: false,
    });
    expect(preview.totalPaid).toBe(16000);
    expect(preview.totalRefundAmount).toBe(16000);
    expect(preview.items.length).toBe(4);
  });

  it("lib/roomReadiness.ts: covers all readiness precedence states, alerts, and HK fallback", async () => {
    const now = new Date("2026-12-07T08:10:00.000Z");

    const maint = getRoomReadiness({
      roomId: 1,
      storedRoomStatus: "Maintenance",
      cleaningMinutes: 45,
      now,
      openHousekeepingRequests: [],
      openMaintenanceTickets: [],
    });
    expect(maint.derivedStatus).toBe("Maintenance");
    expect(maint.housekeepingStatus).toBe("Unavailable");

    const occupied = getRoomReadiness({
      roomId: 2,
      storedRoomStatus: "Available",
      cleaningMinutes: 45,
      now,
      activeOrLastStay: { bookingId: 1, status: "Checked In", checkInDate: "2026-12-06", checkOutDate: "2026-12-09" },
      openHousekeepingRequests: [],
      openMaintenanceTickets: [{ maintenanceId: 1, priority: "Low", status: "Pending" }],
    });
    expect(occupied.derivedStatus).toBe("Occupied");
    expect(occupied.maintenanceStatus).toBe("Low/Medium Open");

    const reqOnly = getRoomReadiness({
      roomId: 3,
      storedRoomStatus: "Available",
      cleaningMinutes: 45,
      now,
      openHousekeepingRequests: [{ hkReqId: 2, requestType: "Special cleaning", status: "In Progress" }],
      openMaintenanceTickets: [],
    });
    expect(reqOnly.cleaningReason).toBe("REQUEST");

    hoisted.supabase = createMockSupabase({
      tables: {
        room_type: [{ room_type_id: 1, type: "Deluxe", cleaning_minutes: 45 }],
        room: [
          { room_id: 101, room_desc: "101", room_status: "Maintenance", room_type_room_type_id: 1 },
          { room_id: 102, room_desc: "102", room_status: "Available", room_type_room_type_id: 1 },
        ],
        customer: [{ cust_id: 1, cust_fname: "Jane", cust_lname: "Doe" }],
        booking: [
          { booking_id: 1, booking_status: "Checked In", customer_cust_id: 1 },
          { booking_id: 2, booking_status: "Checked Out", customer_cust_id: 1 },
        ],
        check_in_out: [
          { room_room_id: 101, booking_booking_id: 1, status: "Checked In", check_in_date: "2026-12-06T10:00:00Z", check_out_date: "2026-12-09T12:00:00Z" },
          { room_room_id: 102, booking_booking_id: 2, status: "Checked Out", check_in_date: "2026-12-05T10:00:00Z", check_out_date: "2026-12-07T08:00:00Z", actual_check_out: "2026-12-07T08:00:00Z" },
        ],
        maintenance_request: [
          { maintenance_id: 10, room_room_id: 101, priority: "Urgent", request_status: "Pending", mr_desc: "Leak" },
        ],
      },
      tableErrors: { housekeeping_request: { message: "Table missing" } },
    });

    vi.useFakeTimers();
    vi.setSystemTime(now);
    const payload = await fetchAllRoomsReadiness(hoisted.supabase as any, now);
    expect(payload.housekeepingTableReady).toBe(false);
    expect(payload.blockedRoomAlerts.length).toBe(1);
    expect(payload.blockedRoomAlerts[0].situation).toBe("Checked In");
    expect(payload.todaysCheckouts.length).toBe(1);
  });

  it("lib/time.ts & lib/timeUtils.ts: covers Mauritius timezone conversions, bounds, and formatting", () => {
    expect(parseToInstant(null)).toBeInstanceOf(Date);
    expect(parseToInstant("").getTime()).toBeGreaterThan(0);
    expect(parseToInstant(new Date("2026-12-07T00:00:00Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(parseToInstant("2026-12-07").toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(parseToInstant("2026-12-07 09:00:00").toISOString()).toBe("2026-12-07T05:00:00.000Z");

    expect(mauritiusToInstant("2026-10-15", "09:00")).toBe("2026-10-15T05:00:00.000Z");
    expect(startOfMauritiusDay("2026-10-15")).toBe("2026-10-14T20:00:00.000Z");
    expect(endOfMauritiusDay("2026-10-15")).toBe("2026-10-15T19:59:59.999Z");
    expect(addHours("2026-10-15T05:00:00.000Z", 3)).toBe("2026-10-15T08:00:00.000Z");
    expect(addDaysToMauritiusDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(hoursUntil("2026-10-15T08:00:00.000Z", "2026-10-15T05:00:00.000Z")).toBe(3);
    expect(isPast("2026-10-15T04:00:00.000Z", "2026-10-15T05:00:00.000Z")).toBe(true);

    expect(isWithinStay("2026-10-16", "2026-10-15", "2026-10-18")).toBe(true);
    expect(isWithinStay("2026-10-18T09:00:00.000Z", "2026-10-15", "2026-10-18")).toBe(false); // 13:00 MUT > 12:00 cutoff
    expect(isWithinStayWindow("2026-10-15", "2026-10-15", "2026-10-18")).toBe(true);

    expect(instantToMauritiusParts("invalid-date").timeStr).toBe("00:00");
    expect(formatMauritius(null)).toBe("N/A");
    expect(formatMauritius("invalid")).toBe("N/A");
    expect(formatMauritius("2026-10-15", "date")).toBe("15-Oct-2026");
    expect(formatMauritius("2026-10-15", "human")).toBe("15 Oct 2026");
    expect(formatMauritius("2026-10-15T05:00:00.000Z", "time")).toBe("09:00 AM");
    expect(formatMauritius("2026-10-15T05:00:00.000Z", "datetime")).toContain("15-Oct-2026");
    expect(formatMauritius("2026-10-15T05:00:00.000Z", "human")).toContain("15 Oct 2026");

    expect(parseDateOnly("2026-10-15T10:00:00Z").toISOString()).toBe("2026-10-15T00:00:00.000Z");
    expect(computeSlotEndTime("09:30", 90)).toBe("11:00");
    expect(computeSlotEndTime("2026-10-15T05:00:00.000Z", 60)).toBe("2026-10-15T06:00:00.000Z");
    expect(isWithinOperatingHours("09:30", "11:00", "09:00:00", "18:00:00")).toBe(true);
    expect(isWithinOperatingHours("2026-10-15T05:30:00Z", "2026-10-15T07:00:00Z")).toBe(true);
    expect(getDaysUntil("2026-12-12", new Date("2026-12-10T06:00:00Z"))).toBe(2);
    expect(getHoursUntil("2026-12-10T08:00:00Z", new Date("2026-12-10T06:00:00Z"))).toBe(2);
    expect(mauritiusToday(new Date("2026-12-10T21:00:00Z"))).toBe("2026-12-11");
  });

  it("lib/searchUtils.ts, lib/searchValidation.ts & lib/staffValidation.ts: covers search filters, pricing & pagination", () => {
    const stays = [{ room_id: 1, check_in_date: "2026-12-10", check_out_date: "2026-12-13" }];
    expect(isRoomAvailableForDates(1, "", "", stays)).toBe(true);
    expect(isRoomAvailableForDates(2, "2026-12-11", "2026-12-12", stays)).toBe(true);
    expect(isRoomAvailableForDates(1, "2026-12-11", "2026-12-12", stays)).toBe(false);
    expect(isRoomAvailableForDates(1, "2026-12-13", "2026-12-15", stays)).toBe(true);

    const room: any = { room_id: 1, room_type_room_type_id: 5, room_type: { price: 4000 } };
    const rules: any[] = [
      { pr_id: 1, room_type_room_type_id: 5, start_date: "2026-12-10", end_date: "2026-12-20", rate_override: 25 },
    ];
    expect(getEffectiveRoomPrice(room, "", "", rules).effectivePrice).toBe(4000);
    expect(getEffectiveRoomPrice(room, "2026-12-12", "2026-12-14", []).effectivePrice).toBe(4000);
    expect(getEffectiveRoomPrice(room, "2026-12-12", "2026-12-14", rules).effectivePrice).toBe(5000);

    const parsedSearch = searchParamsSchema.parse({ types: "Deluxe, Suite", features: "1,2,bad", adults: 2 });
    expect(parsedSearch.types).toEqual(["Deluxe", "Suite"]);
    expect(parsedSearch.features).toEqual([1, 2]);

    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("9", 4)).toBe(4);
    expect(parsePageSizeParam("20")).toBe(20);
    expect(parsePageSizeParam("99")).toBe(10);
    expect(validateDateRange("", "").valid).toBe(true);
    expect(validateDateRange("2026-02-28", "2026-03-02").valid).toBe(true);
    expect(validateDateRange("2026-03-01", "2026-02-28").valid).toBe(false);
    expect(validateMaxLength("hello", 5, "Title")).toBeNull();
    expect(validateMaxLength("hello!", 5, "Title")).toContain("5 characters");
  });

  it("lib/csvExport.ts, lib/statusStyles.ts, lib/utils.ts & lib/imageUtils.ts: covers formatting, styles & downloadCsv", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(new Date("2026-12-07T00:00:00.000Z"))).toBe("2026-12-07T00:00:00.000Z");

    const clickSpy = vi.fn();
    const createObjectURL = vi.fn(() => "blob:mock-url");
    const revokeObjectURL = vi.fn();
    (globalThis as any).document = {
      createElement: () => ({ setAttribute: vi.fn(), click: clickSpy, style: {} }),
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    };
    (globalThis as any).URL = { createObjectURL, revokeObjectURL };

    vi.useFakeTimers();
    const res = downloadCsv("My Report!", [{ a: 1 }], [{ header: "A", value: (r) => r.a }]);
    expect(res.exportedCount).toBe(1);
    expect(res.filename).toMatch(/^my-report-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");

    delete (globalThis as any).document;

    expect(getStatusStyle(null).label).toBe("Unknown");
    expect(getStatusStyle("Confirmed").icon).toBe("CheckCircle2");
    expect(getStatusStyle("Custom State").label).toBe("Custom State");

    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(formatCurrency(null)).toBe("MUR 0.00");
    expect(formatCurrency("bad")).toBe("MUR 0.00");
    expect(formatCurrency("1250")).toBe("MUR 1,250.00");
    expect(formatDate("2026-12-07")).toBe("07-Dec-2026");

    expect(getImageUrl(null, "tour")).toContain("unsplash.com");
    expect(getImageUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(getImageUrl("/rooms/1.jpg")).toContain("mock.supabase.co");
  });

  it("lib/email.ts: covers missing SMTP skip, invalid email, sendMail success/failure, and HTML templates", async () => {
    const skipped = await sendEmail({ to: "guest@test.com", subject: "Hi", html: "<p>Hi</p>" });
    expect(skipped.skipped).toBe(true);

    process.env.EMAIL_HOST = "smtp.test.local";
    process.env.EMAIL_USER = "user";
    process.env.EMAIL_PASS = "pass";

    const invalid = await sendEmail({ to: "not-an-email", subject: "Hi", html: "<p>Hi</p>" });
    expect(invalid.success).toBe(false);

    const sent = await sendEmail({ to: "guest@test.com", subject: "Hi", html: "<p>Hi</p>" });
    expect(sent).toEqual({ success: true, messageId: "msg_123" });

    hoisted.sendMailMock.mockRejectedValueOnce(new Error("SMTP down"));
    const err = await sendEmail({ to: "guest@test.com", subject: "Hi", html: "<p>Hi</p>" });
    expect(err.success).toBe(false);
    expect(err.error).toBe("SMTP down");

    const conf = buildBookingConfirmationHtml({
      guestName: "Alice",
      bookingId: 10,
      roomTypeName: "Deluxe",
      checkInDate: "2026-12-10",
      checkOutDate: "2026-12-12",
      boardType: "HB",
      totalAmount: 15000,
    });
    expect(conf.subject).toContain("#10");
    expect(conf.html).toContain("Half Board");

    const cancel = buildCancellationHtml({
      guestName: "Alice",
      bookingId: 10,
      roomTypeName: "Deluxe",
      refundAmount: 5000,
      reason: "Plans changed",
    });
    expect(cancel.html).toContain("MUR 5,000.00");

    const rem = buildCheckInReminderHtml({
      guestName: "Alice",
      bookingId: 10,
      roomTypeName: "Deluxe",
      checkInDate: "2026-12-10",
      checkOutDate: "2026-12-12",
    });
    expect(rem.html).toContain("Welcoming You");
  });

  it("lib/capacity.ts, lib/refundHelper.ts, lib/staffAuth.ts & lib/autoCheckout.ts: covers error & edge branches", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        trip: [{ trip_id: 5, capacity: 15 }],
        booking: [{ booking_id: 1, booking_status: "Confirmed" }],
        trip_booking: [{ tb_id: 1, trip_trip_id: 5, booking_booking_id: 1, num_adult: 4, num_child: 1, tb_status: "Pending" }],
        room: [{ room_id: 101, room_status: "Available" }],
        maintenance_request: [{ maintenance_id: 1, room_room_id: 101, priority: "Urgent", request_status: "Pending" }],
        refund: [],
        staff: [{ staff_id: 1, clerk_user_id: "user_adm_1", email: "admin@hbaoms.com", role: "Receptionist", is_active: "Y" }],
      },
    });

    const cap = await checkTripCapacity(hoisted.supabase as any, 5);
    expect(cap.remainingSeats).toBe(10);
    expect(await getTripsRemainingSeatsBatch(hoisted.supabase as any, [])).toEqual({});

    const nextRoomStatus = await syncRoomMaintenanceStatus(hoisted.supabase as any, 101, "admin@hbaoms.com");
    expect(nextRoomStatus).toBe("Maintenance");

    // requireStaffRole wrong role & unauthenticated
    const wrongRole = await requireStaffRole(["Admin"]);
    expect(wrongRole.authorized).toBe(false);
    hoisted.authUserId = null;
    const unauth = await requireStaffRole(["Admin"]);
    expect(unauth.authorized).toBe(false);

    // refundHelper zero amount & fallback
    const zeroRef = await executeStripeAndDbRefund({
      supabase: hoisted.supabase as any,
      paymentId: 1,
      bookingId: 1,
      refundAmountMur: 0,
      reason: "None",
    });
    expect(zeroRef.success).toBe(true);

    process.env.STRIPE_SECRET_KEY = "sk_test_live_key";
    hoisted.stripeRefundCreateMock.mockRejectedValueOnce(new Error("Stripe down"));
    const fallbackRef = await executeStripeAndDbRefund({
      supabase: hoisted.supabase as any,
      paymentId: 1,
      bookingId: 1,
      stripeSessionId: "cs_1",
      refundAmountMur: 500,
      reason: "Test",
      serviceBookingId: 9,
      tripTripId: 5,
    });
    expect(fallbackRef.success).toBe(true);
    expect(fallbackRef.stripeRefundId).toMatch(/^re_fallback_/);

    // autoCheckout DB error branch
    hoisted.supabase = createMockSupabase({
      tableErrors: { check_in_out: { message: "DB error" } },
    });
    const acErr = await runAutoCheckout();
    expect(acErr.success).toBe(false);
  });
});
