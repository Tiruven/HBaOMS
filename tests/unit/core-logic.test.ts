// tests/unit/core-logic.test.ts
// 10 Unit Test Cases covering BVA, Decision Tables, and White-Box branch logic in lib/ & app/api/.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createMockSupabase } from "../helpers/mockSupabase";

// Mutable holders for dynamic module mocks (hoisted for vi.mock factories)
const mockState = vi.hoisted(() => ({
  supabase: null as any,
  authUserId: "user_rec_1" as string | null,
  currentEmail: "receptionist1+clerk_test@hotel.com",
}));

vi.mock("@/lib/supabaseClient", () => ({
  get supabase() {
    return mockState.supabase;
  },
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () =>
    new Proxy(
      {},
      {
        get(_target, prop) {
          return mockState.supabase?.[prop as any];
        },
      }
    ),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => ({ userId: mockState.authUserId }),
  currentUser: async () =>
    mockState.authUserId
      ? {
          id: mockState.authUserId,
          primaryEmailAddress: { emailAddress: mockState.currentEmail },
        }
      : null,
  clerkClient: () => ({
    users: {
      getUser: async () => null,
      getUserList: async () => ({ data: [] }),
    },
  }),
}));

import {
  computeRoomRefund,
  computeOnDemandServiceRefund,
  calculateVat,
  calculateTotalWithVat,
  calculateTourPrice,
  extractVatPortion,
} from "@/lib/pricing";
import { escapeCsvCell, buildCsvString } from "@/lib/csvExport";
import { searchParamsSchema } from "@/lib/searchValidation";
import { sanitizeSearchInput } from "@/lib/staffValidation";
import { normalizeStaffRole } from "@/lib/types";
import { checkServiceSlotCapacity, getTripsRemainingSeatsBatch } from "@/lib/capacity";
import { getRoomReadiness } from "@/lib/roomReadiness";
import { runAutoCheckout } from "@/lib/autoCheckout";
import { requireStaffRole } from "@/lib/staffAuth";
import { GET as receptionGet } from "@/app/api/operations/reception/route";

describe("Unit Tests - Core Business Logic (10 Cases)", () => {
  beforeEach(() => {
    vi.useRealTimers();
    mockState.supabase = createMockSupabase();
    mockState.authUserId = "user_rec_1";
    mockState.currentEmail = "receptionist1+clerk_test@hotel.com";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("[TC-024] computeRoomRefund BVA across 7d, 6d, 3d, and 2d notice boundaries", () => {
    // Fix "today" in Mauritius (UTC+4) to 2026-12-10
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T06:00:00.000Z")); // 10:00 MUT

    const totalPaid = 11500;
    const d7 = computeRoomRefund(totalPaid, "2026-12-17", false);
    const d6 = computeRoomRefund(totalPaid, "2026-12-16", false);
    const d3 = computeRoomRefund(totalPaid, "2026-12-13", false);
    const d2 = computeRoomRefund(totalPaid, "2026-12-12", false);

    expect(d7.refundPercent).toBe(100);
    expect(d7.refundAmount).toBe(11500);
    expect(d7.vatAmount).toBe(1500);

    expect(d6.refundPercent).toBe(50);
    expect(d6.refundAmount).toBe(5750);
    expect(d6.vatAmount).toBe(750);

    expect(d3.refundPercent).toBe(50);
    expect(d3.refundAmount).toBe(5750);
    expect(d3.vatAmount).toBe(750);

    expect(d2.refundPercent).toBe(0);
    expect(d2.refundAmount).toBe(0);
    expect(d2.vatAmount).toBe(0);
  });

  it("[TC-026] computeOnDemandServiceRefund Decision Table across Pending, In Progress, Completed", () => {
    const pending = computeOnDemandServiceRefund(11, 1150, "Pending", false);
    const inProgressOverride = computeOnDemandServiceRefund(12, 1150, "In Progress", true);
    const completed = computeOnDemandServiceRefund(13, 1150, "Completed", false);

    expect(pending.refundPercent).toBe(100);
    expect(pending.refundAmount).toBe(1150);
    expect(pending.vatAmount).toBe(150);

    expect(inProgressOverride.refundPercent).toBe(0);
    expect(inProgressOverride.refundAmount).toBe(0);

    expect(completed.refundPercent).toBe(0);
    expect(completed.refundAmount).toBe(0);
  });

  it("[TC-036] runAutoCheckout BVA at 11:59 MUT (excluded) vs 12:00 MUT (Auto Checked Out)", async () => {
    vi.useFakeTimers();

    const makeStaySupabase = () =>
      createMockSupabase({
        tables: {
          booking: [{ booking_id: 50, customer_cust_id: 1, booking_status: "Checked In" }],
          customer: [{ cust_id: 1, cust_fname: "Jane", cust_lname: "Doe", email: "jane@example.com" }],
          check_in_out: [
            {
              room_room_id: 101,
              booking_booking_id: 50,
              check_in_date: "2026-12-05T10:00:00.000Z",
              check_out_date: "2026-12-07T08:00:00.000Z", // 12:00 MUT on 2026-12-07
              actual_check_in: "2026-12-05T11:00:00.000Z",
              actual_check_out: null,
              status: "Checked In",
            },
          ],
          notification: [],
        },
      });

    // 11:59 MUT = 07:59Z
    mockState.supabase = makeStaySupabase();
    vi.setSystemTime(new Date("2026-12-07T07:59:00.000Z"));
    const beforeCutoff = await runAutoCheckout();
    expect(beforeCutoff.success).toBe(true);
    expect(beforeCutoff.count).toBe(0);
    expect(mockState.supabase.tables.check_in_out[0].status).toBe("Checked In");

    // 12:00 MUT = 08:00Z
    mockState.supabase = makeStaySupabase();
    vi.setSystemTime(new Date("2026-12-07T08:00:00.000Z"));
    const atCutoff = await runAutoCheckout();
    expect(atCutoff.success).toBe(true);
    expect(atCutoff.count).toBe(1);
    expect(mockState.supabase.tables.check_in_out[0].status).toBe("Auto Checked Out");
  });

  it("[TC-037] escapeCsvCell & buildCsvString formula-injection defense, RFC 4180 & UTF-8 BOM", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+44abc")).toBe("'+44abc");
    expect(escapeCsvCell("-SUM(A1:A2)")).toBe("'-SUM(A1:A2)");
    expect(escapeCsvCell("@IMPORTXML()")).toBe("'@IMPORTXML()");
    // Negative finite numbers remain numeric without quote prefix
    expect(escapeCsvCell(-1500.5)).toBe("-1500.5");
    expect(escapeCsvCell("-1500.50")).toBe("-1500.50");
    // Quotes, commas, newlines wrapped in RFC 4180 double quotes
    expect(escapeCsvCell('Suite "Royal", Sea View\nFloor 2')).toBe(
      '"Suite ""Royal"", Sea View\nFloor 2"'
    );

    const csv = buildCsvString(
      [{ name: "=1+1", amount: -1500.5 }],
      [
        { header: "Name", value: (r) => r.name },
        { header: "Amount", value: (r) => r.amount },
      ]
    );
    expect(csv.startsWith("\uFEFFName,Amount\r\n'=1+1,-1500.5")).toBe(true);
  });

  it("[TC-050] searchParamsSchema guest count BVA & sanitizeSearchInput 120-char / control-char strip", () => {
    expect(searchParamsSchema.safeParse({ adults: 0, children: 0 }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ adults: 1, children: 0 }).success).toBe(true);
    expect(searchParamsSchema.safeParse({ adults: 10, children: 10 }).success).toBe(true);
    expect(searchParamsSchema.safeParse({ adults: 11, children: 0 }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ adults: 1, children: -1 }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ adults: 1, children: 11 }).success).toBe(false);

    const dirty = "\u0000\u001F" + "A".repeat(121);
    const cleaned = sanitizeSearchInput(dirty);
    expect(cleaned.length).toBe(120);
    expect(cleaned).toBe("A".repeat(120));
  });

  it("[TC-061] maskPassport & sanitizeCustomerForRole boundary lengths + password_hash stripping", async () => {
    const customers = [
      { cust_id: 1, cust_fname: "A", cust_lname: "One", email: "a@x.com", passport_number: null, password_hash: "CLERK_AUTH" },
      { cust_id: 2, cust_fname: "B", cust_lname: "Two", email: "b@x.com", passport_number: "AB", password_hash: "CLERK_AUTH" },
      { cust_id: 3, cust_fname: "C", cust_lname: "Three", email: "c@x.com", passport_number: "ABC", password_hash: "CLERK_AUTH" },
      { cust_id: 4, cust_fname: "D", cust_lname: "Four", email: "d@x.com", passport_number: "ABCD", password_hash: "CLERK_AUTH" },
      { cust_id: 5, cust_fname: "E", cust_lname: "Five", email: "e@x.com", passport_number: "P12345678", password_hash: "CLERK_AUTH" },
    ];

    mockState.supabase = createMockSupabase({
      tables: {
        staff: [
          { staff_id: 1, email: "receptionist1+clerk_test@hotel.com", clerk_user_id: "user_rec_1", role: "Receptionist", is_active: "Y", staff_fname: "Rec", staff_lname: "Staff" },
          { staff_id: 2, email: "admin1+clerk_test@hotel.com", clerk_user_id: "user_adm_1", role: "Admin", is_active: "Y", staff_fname: "Adm", staff_lname: "Staff" },
        ],
        customer: customers,
        room: [],
        room_type: [],
        check_in_out: [],
        booking: [],
        maintenance_request: [],
        housekeeping_request: [],
      },
    });

    // Receptionist gets masked passports & no password_hash
    mockState.authUserId = "user_rec_1";
    mockState.currentEmail = "receptionist1+clerk_test@hotel.com";
    const recRes = await receptionGet(new Request("http://localhost:3000/api/operations/reception"));
    const recJson = await recRes.json();
    const recCusts = recJson.customers.sort((a: any, b: any) => a.cust_id - b.cust_id);
    expect(recCusts.map((c: any) => c.passport_number)).toEqual([
      null,
      "****",
      "****",
      "****BCD",
      "****678",
    ]);
    expect(recCusts.every((c: any) => c.password_hash === undefined)).toBe(true);

    // Admin gets unmasked passports & no password_hash
    mockState.authUserId = "user_adm_1";
    mockState.currentEmail = "admin1+clerk_test@hotel.com";
    const admRes = await receptionGet(new Request("http://localhost:3000/api/operations/reception"));
    const admJson = await admRes.json();
    const admCusts = admJson.customers.sort((a: any, b: any) => a.cust_id - b.cust_id);
    expect(admCusts.map((c: any) => c.passport_number)).toEqual([
      null,
      "AB",
      "ABC",
      "ABCD",
      "P12345678",
    ]);
    expect(admCusts.every((c: any) => c.password_hash === undefined)).toBe(true);
  });

  it("[TC-062] Dynamic pricing Decision Table C (R1, R3, discount floor) & tour pricing", () => {
    const computeWizardTotal = (
      baseRate: number,
      overridePct: number,
      board: "RO" | "HB" | "FB",
      nights: number,
      pkgDiscount: number
    ) => {
      const effectiveRate = overridePct !== 0 ? Math.round(baseRate * (1 + overridePct / 100)) : baseRate;
      const boardCost = board === "HB" ? 1500 : board === "FB" ? 3000 : 0;
      const subtotal = Math.max(0, (effectiveRate + boardCost) * nights + pkgDiscount);
      const vat = calculateVat(subtotal);
      return { subtotal, vat, grandTotal: calculateTotalWithVat(subtotal) };
    };

    // R1: 0%, RO, none, 2 nights
    const r1 = computeWizardTotal(5000, 0, "RO", 2, 0);
    expect(r1).toEqual({ subtotal: 10000, vat: 1500, grandTotal: 11500 });

    // R3: -10%, FB, family (-1000), 2 nights
    const r3 = computeWizardTotal(5000, -10, "FB", 2, -1000);
    expect(r3).toEqual({ subtotal: 14000, vat: 2100, grandTotal: 16100 });

    // Non-negative floor: 1 night 1000 MUR - 1500 honeymoon = 0
    const floorCase = computeWizardTotal(1000, 0, "RO", 1, -1500);
    expect(floorCase).toEqual({ subtotal: 0, vat: 0, grandTotal: 0 });

    expect(extractVatPortion(0)).toBe(0);
    expect(calculateTourPrice(2000, 1000, 2, 1)).toBe(5000);
  });

  it("[TC-063] normalizeStaffRole legacy Oracle roles & requireStaffRole clerk_user_id backfill", async () => {
    expect(normalizeStaffRole("Receptnst")).toBe("Receptionist");
    expect(normalizeStaffRole("Chef")).toBe("Service Supervisor");
    expect(normalizeStaffRole("Housekpr")).toBe("Housekeeping Supervisor");
    expect(normalizeStaffRole("Technician")).toBe("Maintenance Supervisor");
    expect(normalizeStaffRole("Plumber")).toBe("Maintenance Supervisor");
    expect(normalizeStaffRole("Electric")).toBe("Maintenance Supervisor");
    expect(normalizeStaffRole("Unknown")).toBe("Service Supervisor");

    // Staff row has null clerk_user_id -> requireStaffRole falls back to email and backfills clerk_user_id
    mockState.supabase = createMockSupabase({
      tables: {
        staff: [
          {
            staff_id: 9,
            email: "legacy.chef@hotel.com",
            clerk_user_id: null,
            role: "Chef",
            is_active: "Y",
            staff_fname: "Legacy",
            staff_lname: "Chef",
          },
        ],
      },
    });
    mockState.authUserId = "user_clerk_new_99";
    mockState.currentEmail = "legacy.chef@hotel.com";

    const res = await requireStaffRole(["Service Supervisor"]);
    expect(res.authorized).toBe(true);
    if (res.authorized) {
      expect(res.staff.role).toBe("Service Supervisor");
    }
    expect(mockState.supabase.tables.staff[0].clerk_user_id).toBe("user_clerk_new_99");
  });

  it("[TC-064] checkServiceSlotCapacity half-open boundaries & getTripsRemainingSeatsBatch", async () => {
    const sb = createMockSupabase({
      tables: {
        service: [
          { service_id: 1, capacity: 2, service_type: "scheduled" },
          { service_id: 2, capacity: 1, service_type: "on_demand" },
        ],
        service_booking: [
          {
            sb_id: 1,
            service_service_id: 1,
            service_date: "2026-12-20",
            time_in: "2026-12-20T06:00:00.000Z", // 10:00 MUT
            time_out: "2026-12-20T07:00:00.000Z", // 11:00 MUT
            sb_status: "Pending",
          },
          {
            sb_id: 2,
            service_service_id: 1,
            service_date: "2026-12-20",
            time_in: "2026-12-20T07:00:00.000Z", // 11:00 MUT
            time_out: "2026-12-20T08:00:00.000Z", // 12:00 MUT
            sb_status: "Pending",
          },
        ],
        booking: [
          { booking_id: 1, booking_status: "Confirmed" },
          { booking_id: 2, booking_status: "Cancelled" },
        ],
        trip_booking: [
          { tb_id: 1, trip_trip_id: 10, booking_booking_id: 1, num_adult: 3, num_child: 2, tb_status: "Pending" },
          { tb_id: 2, trip_trip_id: 10, booking_booking_id: 1, num_adult: 4, num_child: 0, tb_status: "Cancelled" },
          { tb_id: 3, trip_trip_id: 10, booking_booking_id: 2, num_adult: 5, num_child: 0, tb_status: "Pending" },
        ],
      },
    });

    // 10:30-11:30 overlaps both slots -> bookedCount = 2, capacity = 2 -> available = false
    const overlapBoth = await checkServiceSlotCapacity(
      sb as any,
      1,
      "2026-12-20",
      "2026-12-20T06:30:00.000Z",
      "2026-12-20T07:30:00.000Z"
    );
    expect(overlapBoth.available).toBe(false);
    expect(overlapBoth.bookedCount).toBe(2);

    // Adjacent 11:00-12:00 only overlaps 11:00-12:00 (not 10:00-11:00) -> remaining = 1
    const adjacent = await checkServiceSlotCapacity(
      sb as any,
      1,
      "2026-12-20",
      "2026-12-20T07:00:00.000Z",
      "2026-12-20T08:00:00.000Z"
    );
    expect(adjacent.available).toBe(true);
    expect(adjacent.remaining).toBe(1);

    // On-demand bypasses slot capacity
    const onDemand = await checkServiceSlotCapacity(
      sb as any,
      2,
      "2026-12-20",
      "2026-12-20T07:00:00.000Z",
      "2026-12-20T08:00:00.000Z"
    );
    expect(onDemand.available).toBe(true);

    const seatsMap = await getTripsRemainingSeatsBatch(sb as any, [{ trip_id: 10, capacity: 20 }]);
    expect(seatsMap[10]).toBe(15); // 20 - (3+2) = 15; cancelled tb and cancelled booking excluded
  });

  it("[TC-065] getRoomReadiness Auto Checked Out anchor & TIMER_AND_REQUEST combined hold", () => {
    const now = new Date("2026-12-07T08:20:00.000Z"); // 20 mins after 08:00Z

    const timerOnly = getRoomReadiness({
      roomId: 105,
      storedRoomStatus: "Available",
      cleaningMinutes: 45,
      now,
      activeOrLastStay: {
        bookingId: 77,
        status: "Auto Checked Out",
        checkInDate: "2026-12-05T08:00:00.000Z",
        checkOutDate: "2026-12-07T08:00:00.000Z",
        actualCheckOut: "2026-12-07T08:15:00.000Z", // Auto Checked Out must anchor to checkOutDate
      },
      openHousekeepingRequests: [],
      openMaintenanceTickets: [],
    });

    expect(timerOnly.derivedStatus).toBe("Cleaning");
    expect(timerOnly.cleaningReason).toBe("TIMER");
    expect(timerOnly.remainingMinutes).toBe(25);
    expect(timerOnly.housekeepingStatus).toBe("Cleaning");

    const combined = getRoomReadiness({
      roomId: 105,
      storedRoomStatus: "Available",
      cleaningMinutes: 45,
      now,
      activeOrLastStay: {
        bookingId: 77,
        status: "Auto Checked Out",
        checkInDate: "2026-12-05T08:00:00.000Z",
        checkOutDate: "2026-12-07T08:00:00.000Z",
      },
      openHousekeepingRequests: [
        { hkReqId: 1, requestType: "Excessive mess", status: "Pending" },
      ],
      openMaintenanceTickets: [],
    });

    expect(combined.derivedStatus).toBe("Cleaning");
    expect(combined.cleaningReason).toBe("TIMER_AND_REQUEST");
    expect(combined.housekeepingStatus).toBe("Held by Request");
  });
});
