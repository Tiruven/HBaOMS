// tests/integration/api-routes.test.ts
// 27 Integration Test Cases invoking real Next.js App Router handlers, security headers,
// RBAC guards, Stripe verification/refund branches, and cron/upload/validation endpoints.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createMockSupabase } from "../helpers/mockSupabase";

const hoisted = vi.hoisted(() => ({
  supabase: null as any,
  authUserId: "user_admin_1" as string | null,
  currentEmail: "admin1+clerk_test@hotel.com",
  clerkUsers: {} as Record<string, any>,
  stripeSessions: {} as Record<string, any>,
  stripeRefundShouldFail: false,
  emailSuccess: true,
}));

let mockSendEmailSpy = vi.fn(async () =>
  hoisted.emailSuccess ? { success: true } : { success: false, error: "SMTP connection refused" }
);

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
        get(_target, prop) {
          return hoisted.supabase?.[prop as any];
        },
      }
    ),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => ({ userId: hoisted.authUserId }),
  currentUser: async () =>
    hoisted.authUserId
      ? {
          id: hoisted.authUserId,
          primaryEmailAddress: { emailAddress: hoisted.currentEmail },
        }
      : null,
  clerkClient: () => ({
    users: {
      getUser: async (id: string) => hoisted.clerkUsers[id] || null,
      getUserList: async ({ emailAddress }: { emailAddress: string[] }) => {
        const needle = (emailAddress?.[0] || "").toLowerCase();
        const found = Object.values(hoisted.clerkUsers).filter((u: any) =>
          (u.emailAddresses || []).some((e: any) => e.emailAddress.toLowerCase() === needle)
        );
        return { data: found };
      },
    },
  }),
}));

vi.mock("stripe", () => {
  return {
    default: class MockStripe {
      checkout = {
        sessions: {
          retrieve: async (id: string) =>
            hoisted.stripeSessions[id] || { id, payment_status: "paid", amount_total: 0, metadata: {} },
          create: async (params: any) => ({
            id: "cs_test_created_123",
            url: "https://checkout.stripe.com/c/pay/cs_test_created_123",
            params,
          }),
        },
      };
      refunds = {
        create: async (params: any) => {
          if (hoisted.stripeRefundShouldFail) throw new Error("Stripe refund mock error");
          return { id: `re_mock_${Date.now()}`, ...params };
        },
      };
    },
  };
});

vi.mock("@/lib/email", () => ({
  sendEmail: (...args: any[]) => mockSendEmailSpy(...args),
  buildBookingConfirmationHtml: () => ({ subject: "Confirmed", html: "<p>Confirmed</p>" }),
  buildCancellationHtml: () => ({ subject: "Cancelled", html: "<p>Cancelled</p>" }),
  buildCheckInReminderHtml: () => ({ subject: "Reminder", html: "<p>Reminder</p>" }),
}));

import { calculateVat, calculateTotalWithVat } from "@/lib/pricing";
import { validateStayDates } from "@/lib/searchValidation";
import { fetchAllRoomsReadiness } from "@/lib/roomReadiness";
import { POST as createCheckoutPost } from "@/app/api/create-checkout-session/route";
import { POST as verifyPaymentPost } from "@/app/api/verify-payment/route";
import { POST as cancelBookingPost } from "@/app/api/cancel-booking/route";
import { POST as cancelAddonPost } from "@/app/api/cancel-addon/route";
import { POST as cancelTripPost } from "@/app/api/admin/cancel-trip/route";
import { GET as sendRemindersGet } from "@/app/api/send-reminders/route";
import { POST as autoCheckoutPost } from "@/app/api/auto-checkout/route";
import { GET as staffGet, POST as staffPost, PATCH as staffPatch } from "@/app/api/staff/route";
import { POST as receptionPost } from "@/app/api/operations/reception/route";
import { GET as maintGet, POST as maintPost } from "@/app/api/operations/maintenance/route";
import { POST as hkPost } from "@/app/api/operations/housekeeping/route";
import { GET as servicesGet } from "@/app/api/operations/services/route";
import { GET as reportsGet } from "@/app/api/reports/route";
import { POST as uploadPost, DELETE as uploadDelete } from "@/app/api/upload/route";
import { ROLE_PERMISSIONS } from "@/lib/roleContext";
import nextConfig from "@/next.config.mjs";

const STAFF_SEED = [
  {
    staff_id: 1,
    staff_fname: "Admin",
    staff_lname: "User",
    role: "Admin",
    email: "admin1+clerk_test@hotel.com",
    clerk_user_id: "user_admin_1",
    is_active: "Y",
  },
  {
    staff_id: 2,
    staff_fname: "Rec",
    staff_lname: "User",
    role: "Receptionist",
    email: "receptionist1+clerk_test@hotel.com",
    clerk_user_id: "user_rec_1",
    is_active: "Y",
  },
  {
    staff_id: 3,
    staff_fname: "Maint",
    staff_lname: "Sup",
    role: "Maintenance Supervisor",
    email: "maintenance1+clerk_test@hotel.com",
    clerk_user_id: "user_maint_1",
    is_active: "Y",
  },
  {
    staff_id: 4,
    staff_fname: "HK",
    staff_lname: "Sup",
    role: "Housekeeping Supervisor",
    email: "housekeeping1+clerk_test@hotel.com",
    clerk_user_id: "user_hk_1",
    is_active: "Y",
  },
  {
    staff_id: 5,
    staff_fname: "Srv",
    staff_lname: "Sup",
    role: "Service Supervisor",
    email: "services1+clerk_test@hotel.com",
    clerk_user_id: "user_srv_1",
    is_active: "Y",
  },
  {
    staff_id: 6,
    staff_fname: "Act",
    staff_lname: "Sup",
    role: "Activities Supervisor",
    email: "activities1+clerk_test@hotel.com",
    clerk_user_id: "user_act_1",
    is_active: "Y",
  },
];

function makeJsonReq(url: string, method: string, body?: any, headers: Record<string, string> = {}) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Integration Tests - API Routes, RBAC & Security (27 Cases)", () => {
  beforeEach(() => {
    vi.useRealTimers();
    hoisted.authUserId = "user_admin_1";
    hoisted.currentEmail = "admin1+clerk_test@hotel.com";
    hoisted.clerkUsers = {};
    hoisted.stripeSessions = {};
    hoisted.stripeRefundShouldFail = false;
    hoisted.emailSuccess = true;
    mockSendEmailSpy.mockClear();
    process.env.STRIPE_SECRET_KEY = "sk_test_51_unit_integration_key";
    process.env.CRON_SECRET = "test-cron-secret";
    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [],
        room_type: [{ room_type_id: 1, type: "Deluxe", price: 5000, cleaning_minutes: 45 }],
        room: [{ room_id: 101, room_desc: "Deluxe 101", room_status: "Available", room_type_room_type_id: 1 }],
        booking: [],
        check_in_out: [],
        payment: [],
        refund: [],
        service: [],
        service_booking: [],
        tour: [],
        trip: [],
        trip_booking: [],
        maintenance_request: [],
        housekeeping_request: [],
        notification: [],
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("[TC-003] Dynamic pricing Decision Table C R2 + create-checkout-session", async () => {
    const baseRate = 5000;
    const effectiveRate = Math.round(baseRate * 1.2); // +20% peak = 6000
    const hbSurcharge = 1500;
    const nights = 2;
    const honeymoonDiscount = -1500;
    const subtotal = (effectiveRate + hbSurcharge) * nights + honeymoonDiscount; // 13500
    const vat = calculateVat(subtotal); // 2025
    const grandTotal = calculateTotalWithVat(subtotal); // 15525

    expect(subtotal).toBe(13500);
    expect(vat).toBe(2025);
    expect(grandTotal).toBe(15525);

    const res = await createCheckoutPost(
      makeJsonReq("http://localhost:3000/api/create-checkout-session", "POST", {
        checkoutType: "booking",
        roomId: 101,
        roomTypeName: "Deluxe",
        totalAmount: grandTotal,
        checkInDate: "2026-12-20",
        checkOutDate: "2026-12-22",
        boardType: "HB",
        guestInfo: { email: "customertest1+clerk_test@hotel.com" },
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.sessionId).toBe("cs_test_created_123");
  });

  it("[TC-017] POST /api/admin/cancel-trip issues 100% passenger refunds (<24h override) + legacy auth note", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T06:00:00.000Z"));

    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [{ cust_id: 1, cust_fname: "A", cust_lname: "Guest", email: "g@test.com" }],
        booking: [{ booking_id: 10, customer_cust_id: 1, booking_status: "Confirmed", stripe_session_id: "cs_1" }],
        payment: [{ payment_id: 1, booking_booking_id: 10, payment_amount: 4600, stripe_session_id: "cs_1" }],
        tour: [{ tour_id: 1, tour_name: "Catamaran Cruise" }],
        trip: [
          {
            trip_id: 20,
            tour_tour_id: 1,
            trip_date: "2026-12-07",
            start_time: "2026-12-07T12:00:00.000Z", // 6h away (< 24h)
            trip_status: "Pending",
          },
        ],
        trip_booking: [
          {
            tb_id: 1,
            trip_trip_id: 20,
            booking_booking_id: 10,
            num_adult: 2,
            num_child: 0,
            total_amount: 4600,
            payment_id: 1,
            tb_status: "Pending",
          },
        ],
        refund: [],
      },
    });

    const res = await cancelTripPost(
      makeJsonReq("http://localhost:3000/api/admin/cancel-trip", "POST", {
        tripId: 20,
        reason: "Cyclone warning",
        adminEmail: "admin1+clerk_test@hotel.com",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.refundedCount).toBe(1);
    expect(json.totalRefunded).toBe(4600);
    expect(hoisted.supabase.tables.trip[0].trip_status).toBe("Cancelled");
    expect(hoisted.supabase.tables.trip_booking[0].tb_status).toBe("Cancelled");
    expect(hoisted.supabase.tables.refund[0].refund_percentage).toBe(100);
    expect(hoisted.supabase.tables.refund[0].vat_amount).toBe(600);
  });

  it("[TC-020] GET /api/send-reminders with valid Bearer CRON_SECRET dispatches tomorrow MUT reminders", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T06:00:00.000Z")); // today MUT = 2026-12-07, tomorrow = 2026-12-08

    hoisted.supabase = createMockSupabase({
      tables: {
        customer: [{ cust_id: 1, cust_fname: "John", cust_lname: "Guest", email: "john@test.com" }],
        room_type: [{ room_type_id: 1, type: "Ocean Suite" }],
        room: [{ room_id: 101, room_type_room_type_id: 1 }],
        booking: [{ booking_id: 88, booking_status: "Confirmed", customer_cust_id: 1 }],
        check_in_out: [
          {
            room_room_id: 101,
            booking_booking_id: 88,
            check_in_date: "2026-12-08T10:00:00",
            check_out_date: "2026-12-10T12:00:00",
          },
        ],
        notification: [],
      },
    });

    const res = await sendRemindersGet(
      makeJsonReq("http://localhost:3000/api/send-reminders", "GET", undefined, {
        authorization: "Bearer test-cron-secret",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.targetDate).toBe("2026-12-08");
    expect(json.processedCount).toBe(1);
    expect(json.details[0].status).toBe("Sent");
    expect(mockSendEmailSpy).toHaveBeenCalledTimes(1);
    expect(hoisted.supabase.tables.notification[0].notif_status).toBe("Sent");
  });

  it("[TC-021] POST /api/auto-checkout transitions overdue stay without PGRST204", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T10:00:00.000Z")); // 14:00 MUT

    hoisted.supabase = createMockSupabase({
      tables: {
        customer: [{ cust_id: 1, cust_fname: "Late", cust_lname: "Guest", email: "late@test.com" }],
        booking: [{ booking_id: 90, customer_cust_id: 1, booking_status: "Checked In" }],
        check_in_out: [
          {
            room_room_id: 101,
            booking_booking_id: 90,
            check_in_date: "2026-12-04T10:00:00.000Z",
            check_out_date: "2026-12-06T08:00:00.000Z",
            actual_check_in: "2026-12-04T11:00:00.000Z",
            actual_check_out: null,
            status: "Checked In",
          },
        ],
        notification: [],
      },
    });

    const res = await autoCheckoutPost();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.count).toBe(1);
    expect(hoisted.supabase.tables.check_in_out[0].status).toBe("Auto Checked Out");
  });

  it("[TC-023] fetchAllRoomsReadiness marks Cleaning room unavailable for check-in but bookable in wizard", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-12-07T08:05:00.000Z");
    vi.setSystemTime(now);

    hoisted.supabase = createMockSupabase({
      tables: {
        room_type: [{ room_type_id: 1, type: "Deluxe", cleaning_minutes: 45 }],
        room: [{ room_id: 105, room_desc: "Room 105", room_status: "Available", room_type_room_type_id: 1 }],
        booking: [{ booking_id: 1, booking_status: "Checked Out", customer_cust_id: 1 }],
        customer: [{ cust_id: 1, cust_fname: "Prev", cust_lname: "Guest" }],
        check_in_out: [
          {
            room_room_id: 105,
            booking_booking_id: 1,
            status: "Checked Out",
            check_in_date: "2026-12-05T08:00:00.000Z",
            check_out_date: "2026-12-07T08:00:00.000Z",
            actual_check_out: "2026-12-07T08:00:00.000Z",
          },
        ],
        maintenance_request: [],
        housekeeping_request: [],
      },
    });

    const payload = await fetchAllRoomsReadiness(hoisted.supabase as any, now);
    const r105 = payload.readinessByRoomId[105];
    expect(r105.derivedStatus).toBe("Cleaning");
    expect(r105.isReadyForCheckIn).toBe(false);
    expect(r105.isBlockedForWizard).toBe(false);
  });

  it("[TC-025] POST /api/cancel-addon BVA across 48.0h, 47.9h, 24.0h, and 23.9h notice windows", async () => {
    vi.useFakeTimers();
    const baseNow = new Date("2026-12-07T08:00:00.000Z");
    vi.setSystemTime(baseNow);

    const hoursAheadIso = (h: number) => new Date(baseNow.getTime() + h * 3600000).toISOString();

    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [{ cust_id: 1, email: "guest@test.com" }],
        booking: [{ booking_id: 1, customer_cust_id: 1 }],
        payment: [{ payment_id: 1, booking_booking_id: 1, stripe_session_id: "cs_addon" }],
        service: [{ service_id: 1, service_name: "Spa", service_type: "scheduled" }],
        service_booking: [
          { sb_id: 1, booking_booking_id: 1, service_service_id: 1, payment_id: 1, total_amount: 2300, time_in: hoursAheadIso(48.0), sb_status: "Pending" },
          { sb_id: 2, booking_booking_id: 1, service_service_id: 1, payment_id: 1, total_amount: 2300, time_in: hoursAheadIso(47.9), sb_status: "Pending" },
          { sb_id: 3, booking_booking_id: 1, service_service_id: 1, payment_id: 1, total_amount: 2300, time_in: hoursAheadIso(24.0), sb_status: "Pending" },
          { sb_id: 4, booking_booking_id: 1, service_service_id: 1, payment_id: 1, total_amount: 2300, time_in: hoursAheadIso(23.9), sb_status: "Pending" },
        ],
      },
    });

    const expected = [
      { id: 1, pct: 100, amt: 2300 },
      { id: 2, pct: 50, amt: 1150 },
      { id: 3, pct: 50, amt: 1150 },
      { id: 4, pct: 0, amt: 0 },
    ];

    for (const c of expected) {
      const res = await cancelAddonPost(
        makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", {
          bookingId: 1,
          itemType: "service",
          itemId: c.id,
          previewOnly: true,
        })
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.refundPercent).toBe(c.pct);
      expect(json.refundAmount).toBe(c.amt);
    }
  });

  it("[TC-027] POST /api/verify-payment auto-refunds 100% when excursion capacity fills concurrently", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        booking: [{ booking_id: 1, booking_status: "Confirmed" }],
        trip: [{ trip_id: 2, capacity: 10 }],
        trip_booking: [
          { tb_id: 1, trip_trip_id: 2, booking_booking_id: 1, num_adult: 10, num_child: 0, tb_status: "Pending" },
        ],
        payment: [],
        refund: [],
      },
    });

    hoisted.stripeSessions["cs_overflow_1"] = {
      id: "cs_overflow_1",
      payment_status: "paid",
      amount_total: 400000, // 4000 MUR
      metadata: {
        type: "addon",
        bookingId: "1",
        guestEmail: "guest@test.com",
        serviceBookings: "[]",
        tripBookings: JSON.stringify([{ tripId: 2, numAdult: 2, numChild: 0, amount: 4000 }]),
      },
    };

    const res = await verifyPaymentPost(
      makeJsonReq("http://localhost:3000/api/verify-payment", "POST", { sessionId: "cs_overflow_1" })
    );
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.capacityExceeded).toBe(true);
    expect(hoisted.supabase.tables.refund.length).toBe(1);
    expect(hoisted.supabase.tables.refund[0].refund_amount).toBe(4000);
    // Original 10-seat booking untouched, no second trip_booking created
    expect(hoisted.supabase.tables.trip_booking.length).toBe(1);
  });

  it("[TC-028] POST /api/verify-payment duplicate stripe_session_id returns alreadyProcessed idempotently", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        payment: [{ payment_id: 5, booking_booking_id: 1, stripe_session_id: "cs_test_idem_01" }],
      },
    });

    hoisted.stripeSessions["cs_test_idem_01"] = {
      id: "cs_test_idem_01",
      payment_status: "paid",
      amount_total: 100000,
      metadata: { type: "addon", bookingId: "1" },
    };

    const res = await verifyPaymentPost(
      makeJsonReq("http://localhost:3000/api/verify-payment", "POST", { sessionId: "cs_test_idem_01" })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.alreadyProcessed).toBe(true);
    expect(hoisted.supabase.tables.payment.length).toBe(1);
  });

  it("[TC-030] Receptionist guest-requested cancellation clamps spoofed isHotelInitiated=true to false", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T06:00:00.000Z"));

    hoisted.authUserId = "user_rec_1";
    hoisted.currentEmail = "receptionist1+clerk_test@hotel.com";

    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [{ cust_id: 1, cust_fname: "Guest", cust_lname: "One", email: "g1@test.com" }],
        booking: [
          {
            booking_id: 70,
            customer_cust_id: 1,
            booking_status: "Confirmed",
            booking_date: "2026-12-01T08:00:00.000Z",
            stripe_session_id: "cs_70",
          },
        ],
        check_in_out: [
          {
            room_room_id: 101,
            booking_booking_id: 70,
            check_in_date: "2026-12-14", // 4 days ahead -> 50% guest ladder
            check_out_date: "2026-12-16",
            status: "Scheduled",
          },
        ],
        payment: [{ payment_id: 70, booking_booking_id: 70, payment_amount: 11500, stripe_session_id: "cs_70" }],
        service_booking: [],
        trip_booking: [],
        refund: [],
        notification: [],
      },
    });

    const res = await cancelBookingPost(
      makeJsonReq("http://localhost:3000/api/cancel-booking", "POST", {
        bookingId: 70,
        isHotelInitiated: true, // Attempted override by Receptionist
        reason: "Guest phoned front desk",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.totalRefundAmount).toBe(5750);
    expect(hoisted.supabase.tables.booking[0].updated_by_).toBe("receptionist1+clerk_test@hotel.com");
  });

  it("[TC-031] Maintenance Low & Medium tickets do not block room_status Available", async () => {
    hoisted.authUserId = "user_maint_1";
    hoisted.currentEmail = "maintenance1+clerk_test@hotel.com";

    for (const priority of ["Low", "Medium"]) {
      const res = await maintPost(
        makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
          roomId: 101,
          priority,
          description: `${priority} maintenance check`,
        })
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.roomStatus).toBe("Available");
    }
    expect(hoisted.supabase.tables.room[0].room_status).toBe("Available");
  });

  it("[TC-034] POST /api/staff reactivates deactivated staff row without duplicate insertion", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        staff: [
          ...STAFF_SEED,
          {
            staff_id: 55,
            staff_fname: "Former",
            staff_lname: "Staff",
            email: "former@hotel.com",
            clerk_user_id: "user_former_55",
            role: "Receptionist",
            is_active: "N",
          },
        ],
        customer: [
          {
            cust_id: 5,
            cust_fname: "Former",
            cust_lname: "Staff",
            email: "former@hotel.com",
            clerk_user_id: "user_former_55",
          },
        ],
      },
    });

    hoisted.clerkUsers["user_former_55"] = {
      id: "user_former_55",
      primaryEmailAddressId: "em_55",
      emailAddresses: [{ id: "em_55", emailAddress: "former@hotel.com", verification: { status: "verified" } }],
    };

    const res = await staffPost(
      makeJsonReq("http://localhost:3000/api/staff", "POST", {
        custId: 5,
        role: "Activities Supervisor",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.staff.staff_id).toBe(55);
    expect(json.staff.is_active).toBe("Y");
    expect(json.staff.role).toBe("Activities Supervisor");
    expect(hoisted.supabase.tables.staff.filter((s) => s.staff_id === 55).length).toBe(1);
  });

  it("[TC-035] GET /api/send-reminders deduplicates already Sent reminder as Skipped", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T06:00:00.000Z"));

    hoisted.supabase = createMockSupabase({
      tables: {
        customer: [{ cust_id: 1, cust_fname: "John", cust_lname: "Guest", email: "john@test.com" }],
        room_type: [{ room_type_id: 1, type: "Suite" }],
        room: [{ room_id: 101, room_type_room_type_id: 1 }],
        booking: [{ booking_id: 12, booking_status: "Confirmed", customer_cust_id: 1 }],
        check_in_out: [
          {
            room_room_id: 101,
            booking_booking_id: 12,
            check_in_date: "2026-12-08T10:00:00",
            check_out_date: "2026-12-10T12:00:00",
          },
        ],
        notification: [
          { notif_id: 1, booking_booking_id: 12, notif_type: "Check-in Reminder", notif_status: "Sent" },
        ],
      },
    });

    const res = await sendRemindersGet(
      makeJsonReq("http://localhost:3000/api/send-reminders", "GET", undefined, {
        authorization: "Bearer test-cron-secret",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.details[0].status).toBe("Skipped");
    expect(mockSendEmailSpy).not.toHaveBeenCalled();
  });

  it("[TC-042] Receptionist RBAC Decision Table D: read-only GET maintenance allowed, POST writes return 403", async () => {
    hoisted.authUserId = "user_rec_1";
    hoisted.currentEmail = "receptionist1+clerk_test@hotel.com";

    const getRes = await maintGet();
    expect(getRes.status).toBe(200);

    const postMaintRes = await maintPost(
      makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
        roomId: 101,
        priority: "Low",
        description: "Test write",
      })
    );
    expect(postMaintRes.status).toBe(403);

    const postHkRes = await hkPost(
      makeJsonReq("http://localhost:3000/api/operations/housekeeping", "POST", {
        roomId: 101,
        requestType: "Extra cleaning",
      })
    );
    expect(postHkRes.status).toBe(403);
  });

  it("[TC-043] Deactivated staff (is_active='N') with active Clerk session receives null on me=1 & 403 on API", async () => {
    hoisted.supabase.tables.staff = STAFF_SEED.map((s) =>
      s.staff_id === 5 ? { ...s, is_active: "N" } : s
    );
    hoisted.authUserId = "user_srv_1";
    hoisted.currentEmail = "services1+clerk_test@hotel.com";

    const meRes = await staffGet(new Request("http://localhost:3000/api/staff?me=1"));
    const meJson = await meRes.json();
    expect(meJson.staff).toBeNull();

    const srvRes = await servicesGet();
    expect(srvRes.status).toBe(403);
  });

  it("[TC-044] PATCH /api/staff blocks Admin self-deactivation and self-demotion", async () => {
    const deactRes = await staffPatch(
      makeJsonReq("http://localhost:3000/api/staff", "PATCH", { staffId: 1, is_active: "N" })
    );
    expect(deactRes.status).toBe(400);

    const demoteRes = await staffPatch(
      makeJsonReq("http://localhost:3000/api/staff", "PATCH", { staffId: 1, role: "Receptionist" })
    );
    expect(demoteRes.status).toBe(400);
  });

  it("[TC-045] PATCH /api/staff prevents removing the last remaining active Admin", async () => {
    hoisted.supabase.tables.staff = [
      ...STAFF_SEED,
      {
        staff_id: 99,
        staff_fname: "Other",
        staff_lname: "Admin",
        role: "Admin",
        email: "other.admin@hotel.com",
        clerk_user_id: "user_other_adm",
        is_active: "Y",
      },
    ];
    // Simulate count = 0 active other Admins by having only staff_id 99 as Admin while logged in as staff_id 1
    // Better: make staff_id 1 match by email while target is staff_id 99 and count of other active Admins is 0
    hoisted.supabase.tables.staff = [
      {
        staff_id: 2,
        staff_fname: "Target",
        staff_lname: "Admin",
        role: "Admin",
        email: "target.admin@hotel.com",
        clerk_user_id: "user_target_adm",
        is_active: "Y",
      },
      {
        staff_id: 1,
        staff_fname: "Caller",
        staff_lname: "Super",
        role: "Admin",
        email: "admin1+clerk_test@hotel.com",
        clerk_user_id: "user_admin_1",
        is_active: "Y",
      },
    ];
    // Remove caller's active flag right after auth? Instead verify the exact last-admin branch by having 1 Admin row and bypassing isSelf via second-admin deletion:
    // Actually if caller is staff_id 1 (role='Admin'), count(.neq('staff_id', 99)) would be 1 unless caller is normalized from legacy or 1 Admin exists.
    // Let's test exact branch: caller is staff_id 1 (is_active='Y', role='Admin') -> cannot deactivate self (TC-044); if staff_id 1 has role='Admin' and we deactivate staff_id 2 when staff_id 1's stored role !== 'Admin' (or 0 others), count is 0:
    hoisted.supabase.tables.staff[1].role = "Admin";
    // Make staff_id 1 inactive? No, requireStaffRole requires is_active='Y'. To hit count < 1 on non-self target, mock count query returning 0:
    const origFrom = hoisted.supabase.from.bind(hoisted.supabase);
    vi.spyOn(hoisted.supabase, "from").mockImplementation((table: string) => {
      const b = origFrom(table);
      if (table === "staff") {
        const origSelect = b.select.bind(b);
        b.select = (cols?: string, opts?: any) => {
          const resBuilder = origSelect(cols, opts);
          if (opts?.head && opts?.count === "exact") {
            return {
              ...resBuilder,
              eq: () => ({ eq: () => ({ neq: async () => ({ count: 0, error: null }) }) }),
            };
          }
          return resBuilder;
        };
      }
      return b;
    });

    const res = await staffPatch(
      makeJsonReq("http://localhost:3000/api/staff", "PATCH", { staffId: 2, is_active: "N" })
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("last active Admin");
  });

  it("[TC-046] POST /api/staff invalid input classes (409 active dup, 404 missing, 400 invalid role, 400 no Clerk)", async () => {
    hoisted.supabase.tables.customer = [
      { cust_id: 10, cust_fname: "Rec", cust_lname: "User", email: "receptionist1+clerk_test@hotel.com", clerk_user_id: "user_rec_1" },
      { cust_id: 11, cust_fname: "No", cust_lname: "Clerk", email: "noclerk@hotel.com", clerk_user_id: null },
    ];
    hoisted.clerkUsers["user_rec_1"] = {
      id: "user_rec_1",
      primaryEmailAddressId: "e1",
      emailAddresses: [{ id: "e1", emailAddress: "receptionist1+clerk_test@hotel.com", verification: { status: "verified" } }],
    };

    const dupRes = await staffPost(
      makeJsonReq("http://localhost:3000/api/staff", "POST", { custId: 10, role: "Receptionist" })
    );
    expect(dupRes.status).toBe(409);

    const missingRes = await staffPost(
      makeJsonReq("http://localhost:3000/api/staff", "POST", { custId: 999999, role: "Receptionist" })
    );
    expect(missingRes.status).toBe(404);

    const badRoleRes = await staffPost(
      makeJsonReq("http://localhost:3000/api/staff", "POST", { custId: 10, role: "SuperAdmin" })
    );
    expect(badRoleRes.status).toBe(400);

    const noClerkRes = await staffPost(
      makeJsonReq("http://localhost:3000/api/staff", "POST", { custId: 11, role: "Receptionist" })
    );
    expect(noClerkRes.status).toBe(400);
  });

  it("[TC-047] POST /api/cancel-booking blocks cross-customer cancellation (403) & duplicate cancel (400)", async () => {
    hoisted.authUserId = "user_cust_A";
    hoisted.currentEmail = "custA@hotel.com";

    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [
          { cust_id: 1, email: "custA@hotel.com", clerk_user_id: "user_cust_A" },
          { cust_id: 2, email: "custB@hotel.com", clerk_user_id: "user_cust_B" },
        ],
        booking: [
          { booking_id: 201, customer_cust_id: 2, booking_status: "Confirmed" },
          { booking_id: 202, customer_cust_id: 1, booking_status: "Cancelled" },
        ],
      },
    });

    const crossRes = await cancelBookingPost(
      makeJsonReq("http://localhost:3000/api/cancel-booking", "POST", { bookingId: 201 })
    );
    expect(crossRes.status).toBe(403);

    const dupRes = await cancelBookingPost(
      makeJsonReq("http://localhost:3000/api/cancel-booking", "POST", { bookingId: 202 })
    );
    expect(dupRes.status).toBe(400);
  });

  it("[TC-048] Invalid operational state transitions: No Show on Checked In (400) & HK request on occupied room (400)", async () => {
    hoisted.supabase.tables.booking = [{ booking_id: 301, booking_status: "Checked In" }];
    hoisted.supabase.tables.check_in_out = [
      { room_room_id: 101, booking_booking_id: 301, status: "Checked In" },
    ];

    hoisted.authUserId = "user_rec_1";
    hoisted.currentEmail = "receptionist1+clerk_test@hotel.com";
    const noShowRes = await receptionPost(
      makeJsonReq("http://localhost:3000/api/operations/reception", "POST", {
        action: "no_show",
        bookingId: 301,
      })
    );
    expect(noShowRes.status).toBe(400);

    hoisted.authUserId = "user_hk_1";
    hoisted.currentEmail = "housekeeping1+clerk_test@hotel.com";
    const hkRes = await hkPost(
      makeJsonReq("http://localhost:3000/api/operations/housekeeping", "POST", {
        roomId: 101,
        requestType: "Extra cleaning",
      })
    );
    expect(hkRes.status).toBe(400);
  });

  it("[TC-049] validateStayDates & GET /api/reports reject past dates, 0-night stays, 2026-02-30, and from > to", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T06:00:00.000Z"));

    expect(validateStayDates("2026-12-06", "2026-12-08").isValid).toBe(false);
    expect(validateStayDates("2026-12-08", "2026-12-08").isValid).toBe(false);
    expect(validateStayDates("2026-12-08", "2026-12-09").isValid).toBe(true);

    const invalidFeb = await reportsGet(
      new Request("http://localhost:3000/api/reports?from=2026-02-30&to=2026-03-05")
    );
    expect(invalidFeb.status).toBe(400);

    const inverted = await reportsGet(
      new Request("http://localhost:3000/api/reports?from=2026-12-10&to=2026-12-01")
    );
    expect(inverted.status).toBe(400);
  });

  it("[TC-051] POST /api/upload PNG 3 MB byte boundary (3,145,728 OK vs 3,145,729 rejected)", async () => {
    const makePngFile = (size: number) => {
      const buf = new Uint8Array(size);
      buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d], 0);
      return new File([buf], "boundary.png", { type: "image/png" });
    };

    const fdValid = new FormData();
    fdValid.append("file", makePngFile(3 * 1024 * 1024));
    fdValid.append("folder", "rooms");
    const okRes = await uploadPost(new Request("http://localhost:3000/api/upload", { method: "POST", body: fdValid }));
    expect(okRes.status).toBe(200);

    const fdTooBig = new FormData();
    fdTooBig.append("file", makePngFile(3 * 1024 * 1024 + 1));
    fdTooBig.append("folder", "rooms");
    const failRes = await uploadPost(new Request("http://localhost:3000/api/upload", { method: "POST", body: fdTooBig }));
    expect(failRes.status).toBe(400);
  });

  it("[TC-052] POST/DELETE /api/upload blocks SVG, spoofed magic bytes, <12B file, and path traversal", async () => {
    const postFile = async (bytes: Uint8Array, name: string, type: string) => {
      const fd = new FormData();
      fd.append("file", new File([bytes], name, { type }));
      fd.append("folder", "rooms");
      return uploadPost(new Request("http://localhost:3000/api/upload", { method: "POST", body: fd }));
    };

    const svgRes = await postFile(new TextEncoder().encode("<svg></svg>"), "evil.svg", "image/svg+xml");
    expect(svgRes.status).toBe(400);

    const spoofRes = await postFile(new TextEncoder().encode("<html><script>alert(1)</script></html>"), "spoof.jpg", "image/jpeg");
    expect(spoofRes.status).toBe(400);

    const tinyRes = await postFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]), "tiny.jpg", "image/jpeg");
    expect(tinyRes.status).toBe(400);

    const delRes = await uploadDelete(
      makeJsonReq("http://localhost:3000/api/upload", "DELETE", { image_path: "../secrets/key.png" })
    );
    expect(delRes.status).toBe(400);
  });

  it("[TC-055] Maintenance (3..500) & Housekeeping (<=500) description BVA", async () => {
    const maint2 = await maintPost(
      makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
        roomId: 101,
        priority: "Low",
        description: "ab",
      })
    );
    expect(maint2.status).toBe(400);

    const maint3 = await maintPost(
      makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
        roomId: 101,
        priority: "Low",
        description: "abc",
      })
    );
    expect(maint3.status).toBe(200);

    const maint500 = await maintPost(
      makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
        roomId: 101,
        priority: "Low",
        description: "x".repeat(500),
      })
    );
    expect(maint500.status).toBe(200);

    const maint501 = await maintPost(
      makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
        roomId: 101,
        priority: "Low",
        description: "x".repeat(501),
      })
    );
    expect(maint501.status).toBe(400);

    const hk500 = await hkPost(
      makeJsonReq("http://localhost:3000/api/operations/housekeeping", "POST", {
        roomId: 101,
        requestType: "Extra cleaning",
        description: "y".repeat(500),
      })
    );
    expect(hk500.status).toBe(200);

    const hk501 = await hkPost(
      makeJsonReq("http://localhost:3000/api/operations/housekeeping", "POST", {
        roomId: 101,
        requestType: "Extra cleaning",
        description: "y".repeat(501),
      })
    );
    expect(hk501.status).toBe(400);
  });

  it("[TC-056] GET /api/send-reminders rejects invalid CRON_SECRET (401) & records Failed on SMTP error", async () => {
    const noAuth = await sendRemindersGet(new Request("http://localhost:3000/api/send-reminders"));
    expect(noAuth.status).toBe(401);

    const badAuth = await sendRemindersGet(
      makeJsonReq("http://localhost:3000/api/send-reminders", "GET", undefined, {
        authorization: "Bearer wrong-secret",
      })
    );
    expect(badAuth.status).toBe(401);

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T06:00:00.000Z"));
    hoisted.emailSuccess = false;
    hoisted.supabase = createMockSupabase({
      tables: {
        customer: [{ cust_id: 1, cust_fname: "Fail", cust_lname: "Mail", email: "fail@test.com" }],
        room_type: [{ room_type_id: 1, type: "Suite" }],
        room: [{ room_id: 101, room_type_room_type_id: 1 }],
        booking: [{ booking_id: 404, booking_status: "Confirmed", customer_cust_id: 1 }],
        check_in_out: [
          { room_room_id: 101, booking_booking_id: 404, check_in_date: "2026-12-08T10:00:00", check_out_date: "2026-12-09T12:00:00" },
        ],
        notification: [],
      },
    });

    const smtpErrRes = await sendRemindersGet(
      makeJsonReq("http://localhost:3000/api/send-reminders", "GET", undefined, {
        authorization: "Bearer test-cron-secret",
      })
    );
    expect(smtpErrRes.status).toBe(200);
    const json = await smtpErrRes.json();
    expect(json.details[0].status).toBe("Failed");
    expect(hoisted.supabase.tables.notification[0].notif_status).toBe("Failed");
  });

  it("[TC-057] next.config.mjs enforces CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy & HSTS", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers();
    const globalRule = rules.find((r: any) => r.source === "/:path*");
    expect(globalRule).toBeDefined();
    const headerMap = Object.fromEntries(globalRule!.headers.map((h: any) => [h.key, h.value]));

    expect(headerMap["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headerMap["X-Content-Type-Options"]).toBe("nosniff");
    expect(headerMap["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headerMap["Permissions-Policy"]).toBe("camera=(), microphone=(), geolocation=()");
    expect(headerMap["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(headerMap["Content-Security-Policy"]).toContain("frame-ancestors 'self'");
    expect(headerMap["Content-Security-Policy"]).toContain("https://*.clerk.accounts.dev");
    expect(headerMap["Content-Security-Policy"]).toContain("https://js.stripe.com");
    expect(headerMap["Content-Security-Policy"]).toContain("wss://*.supabase.co");
  });

  it("[TC-058] next.config.mjs locks /api/:path* CORS to single allowedOrigin (never *)", async () => {
    const rules = await nextConfig.headers();
    const apiRule = rules.find((r: any) => r.source === "/api/:path*");
    expect(apiRule).toBeDefined();
    const headerMap = Object.fromEntries(apiRule!.headers.map((h: any) => [h.key, h.value]));

    expect(headerMap["Access-Control-Allow-Origin"]).not.toBe("*");
    expect(headerMap["Access-Control-Allow-Origin"]).toMatch(/^https?:\/\//);
    expect(headerMap["Vary"]).toBe("Origin");
    expect(headerMap["Access-Control-Allow-Credentials"]).toBe("true");
  });

  it("[TC-059] POST /api/verify-payment rejects unpaid Stripe session with 402", async () => {
    hoisted.stripeSessions["cs_test_unpaid_1"] = {
      id: "cs_test_unpaid_1",
      payment_status: "unpaid",
      amount_total: 100000,
    };

    const res = await verifyPaymentPost(
      makeJsonReq("http://localhost:3000/api/verify-payment", "POST", { sessionId: "cs_test_unpaid_1" })
    );
    expect(res.status).toBe(402);
    const json = await res.json();
    expect(json.error).toBe("Payment not completed");
    expect(hoisted.supabase.tables.payment.length).toBe(0);
  });

  it("[DEF-03] POST /api/admin/cancel-trip enforces staff RBAC (401/403/200) and ignores spoofed adminEmail", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [{ cust_id: 1, cust_fname: "A", cust_lname: "Guest", email: "g@test.com" }],
        booking: [{ booking_id: 10, customer_cust_id: 1, booking_status: "Confirmed", stripe_session_id: "cs_1" }],
        payment: [{ payment_id: 1, booking_booking_id: 10, payment_amount: 2000, stripe_session_id: "cs_1" }],
        tour: [{ tour_id: 1, tour_name: "Lagoon Cruise" }],
        trip: [
          {
            trip_id: 30,
            tour_tour_id: 1,
            trip_date: "2026-12-20",
            start_time: "2026-12-20T08:00:00.000Z",
            trip_status: "Pending",
          },
        ],
        trip_booking: [
          {
            trip_trip_id: 30,
            booking_booking_id: 10,
            num_adult: 1,
            num_child: 0,
            total_amount: 2000,
            payment_id: 1,
            tb_status: "Pending",
          },
        ],
        refund: [],
      },
    });

    // Unauthenticated -> 401
    hoisted.authUserId = null;
    expect(
      (await cancelTripPost(makeJsonReq("http://localhost:3000/api/admin/cancel-trip", "POST", { tripId: 30 }))).status
    ).toBe(401);

    // Non-authorized roles -> 403
    const forbiddenUsers = [
      { id: "user_guest_1", email: "g@test.com" },
      { id: "user_rec_1", email: "receptionist1+clerk_test@hotel.com" },
      { id: "user_hk_1", email: "housekeeping1+clerk_test@hotel.com" },
      { id: "user_maint_1", email: "maintenance1+clerk_test@hotel.com" },
      { id: "user_srv_1", email: "services1+clerk_test@hotel.com" },
    ];
    for (const u of forbiddenUsers) {
      hoisted.authUserId = u.id;
      hoisted.currentEmail = u.email;
      expect(
        (await cancelTripPost(makeJsonReq("http://localhost:3000/api/admin/cancel-trip", "POST", { tripId: 30 }))).status
      ).toBe(403);
    }

    // Activities Supervisor -> 200 and audit uses verified staff email (not spoofed body adminEmail)
    hoisted.authUserId = "user_act_1";
    hoisted.currentEmail = "activities1+clerk_test@hotel.com";
    const okRes = await cancelTripPost(
      makeJsonReq("http://localhost:3000/api/admin/cancel-trip", "POST", {
        tripId: 30,
        reason: "High swell",
        adminEmail: "spoofed@attacker.com",
      })
    );
    expect(okRes.status).toBe(200);
    expect(hoisted.supabase.tables.trip[0].updated_by_).toBe("activities1+clerk_test@hotel.com");
    expect(hoisted.supabase.tables.trip_booking[0].updated_by_).toBe("activities1+clerk_test@hotel.com");
  });

  it("[DEF-03] POST /api/cancel-addon enforces session, ownership, supervisor scope & Receptionist clamp", async () => {
    vi.useFakeTimers();
    const soonIso = new Date("2026-12-07T20:00:00.000Z").toISOString();
    vi.setSystemTime(new Date("2026-12-07T08:00:00.000Z")); // 12h away -> 0% if guest-initiated, 100% if hotel-initiated

    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [
          { cust_id: 1, email: "owner@test.com", clerk_user_id: "user_owner" },
          { cust_id: 2, email: "other@test.com", clerk_user_id: "user_other" },
        ],
        booking: [{ booking_id: 1, customer_cust_id: 1, stripe_session_id: "cs_own" }],
        payment: [{ payment_id: 1, booking_booking_id: 1, stripe_session_id: "cs_own" }],
        service: [{ service_id: 1, service_name: "Spa", service_type: "scheduled" }],
        service_booking: [
          { sb_id: 1, booking_booking_id: 1, service_service_id: 1, payment_id: 1, total_amount: 2000, time_in: soonIso, sb_status: "Pending" },
        ],
        tour: [{ tour_id: 1, tour_name: "Snorkel" }],
        trip: [{ trip_id: 1, tour_tour_id: 1, trip_date: "2026-12-07", start_time: soonIso, trip_status: "Pending" }],
        trip_booking: [
          { trip_trip_id: 1, booking_booking_id: 1, payment_id: 1, num_adult: 2, num_child: 0, total_amount: 3000, tb_status: "Pending" },
        ],
        refund: [],
      },
    });

    // Unauthenticated -> 401
    hoisted.authUserId = null;
    expect(
      (await cancelAddonPost(makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", { bookingId: 1, itemType: "service", itemId: 1, previewOnly: true }))).status
    ).toBe(401);

    // Different customer -> 403
    hoisted.authUserId = "user_other";
    hoisted.currentEmail = "other@test.com";
    expect(
      (await cancelAddonPost(makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", { bookingId: 1, itemType: "service", itemId: 1, previewOnly: true }))).status
    ).toBe(403);

    // Service Supervisor attempting to cancel a trip -> 403
    hoisted.authUserId = "user_srv_1";
    hoisted.currentEmail = "services1+clerk_test@hotel.com";
    expect(
      (await cancelAddonPost(makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", { bookingId: 1, itemType: "trip", itemId: 1, previewOnly: true }))).status
    ).toBe(403);

    // Owning customer attempting isHotelInitiated=true -> clamped to 0% (12h notice)
    hoisted.authUserId = "user_owner";
    hoisted.currentEmail = "owner@test.com";
    const ownerPreview = await cancelAddonPost(
      makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", { bookingId: 1, itemType: "service", itemId: 1, isHotelInitiated: true, previewOnly: true })
    );
    expect(ownerPreview.status).toBe(200);
    expect((await ownerPreview.json()).refundPercent).toBe(0);

    // Receptionist attempting isHotelInitiated=true -> clamped to 0%
    hoisted.authUserId = "user_rec_1";
    hoisted.currentEmail = "receptionist1+clerk_test@hotel.com";
    const recPreview = await cancelAddonPost(
      makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", { bookingId: 1, itemType: "service", itemId: 1, isHotelInitiated: true, previewOnly: true })
    );
    expect(recPreview.status).toBe(200);
    expect((await recPreview.json()).refundPercent).toBe(0);

    // Service Supervisor cancelling a service with isHotelInitiated=true -> honored 100%
    hoisted.authUserId = "user_srv_1";
    hoisted.currentEmail = "services1+clerk_test@hotel.com";
    const srvPreview = await cancelAddonPost(
      makeJsonReq("http://localhost:3000/api/cancel-addon", "POST", { bookingId: 1, itemType: "service", itemId: 1, isHotelInitiated: true, previewOnly: true })
    );
    expect(srvPreview.status).toBe(200);
    expect((await srvPreview.json()).refundPercent).toBe(100);
  });

  it("[DEF-02] GET /api/reports returns composite-PK tripBookings without tb_id column", async () => {
    hoisted.supabase = createMockSupabase({
      tables: {
        staff: STAFF_SEED,
        customer: [{ cust_id: 1, cust_fname: "Jane", cust_lname: "Doe", email: "jane@test.com" }],
        booking: [{ booking_id: 1, customer_cust_id: 1, booking_date: "2026-12-07", booking_status: "Confirmed" }],
        payment: [],
        refund: [],
        check_in_out: [],
        service_booking: [],
        tour: [{ tour_id: 1, tour_name: "Catamaran Cruise" }],
        trip: [{ trip_id: 5, tour_tour_id: 1, trip_date: "2026-12-07", start_time: "2026-12-07T08:00:00Z", return_time: "2026-12-07T12:00:00Z", trip_status: "Scheduled" }],
        trip_booking: [
          {
            trip_trip_id: 5,
            booking_booking_id: 1,
            num_adult: 2,
            num_child: 1,
            total_amount: 3500,
            tb_status: "Confirmed",
          },
        ],
        maintenance_request: [],
        housekeeping_request: [],
      },
    });

    const res = await reportsGet(new Request("http://localhost:3000/api/reports?from=2026-12-01&to=2026-12-31"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.datasets.tripBookings).toHaveLength(1);
    expect(json.summary.tripAddOnRevenue).toBe(3500);
  });

  it("[RBAC] Receptionist has read-only access to /admin/maintenance (GET 200, POST 403)", async () => {
    expect(ROLE_PERMISSIONS.Receptionist).toContain("/admin/maintenance");

    hoisted.authUserId = "user_rec_1";
    hoisted.currentEmail = "receptionist1+clerk_test@hotel.com";

    const getRes = await maintGet();
    expect(getRes.status).toBe(200);

    const postRes = await maintPost(
      makeJsonReq("http://localhost:3000/api/operations/maintenance", "POST", {
        roomId: 101,
        priority: "High",
        description: "Receptionist should not create tickets",
      })
    );
    expect(postRes.status).toBe(403);
  });
});
