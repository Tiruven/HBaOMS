// tests/e2e/db-helper.ts
// Service-role Supabase fixture seeding and cleanup for Playwright System E2E tests.
// All seeded bookings are tagged with created_by = 'E2E_QA_AUTOMATION' so cleanup is surgical.

import path from "path";
import dotenv from "dotenv";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const E2E_TAG = "E2E_QA_AUTOMATION";

export function getAdminSupabase(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  return createClient(url, key);
}

export interface E2EFixtures {
  customerId: number;
  customerEmail: string;
  roomTypeId: number;
  roomId: number;
  secondaryRoomId: number;
  serviceId: number;
  tourId: number;
  tripId: number;
  bookingConfirmId: number;
  bookingArrivalTodayId: number;
  bookingCancelTargetId: number;
  bookingOverlapId: number;
  serviceBookingId: number;
  hkRoomId: number;
  createdRoomOriginalStatus: string;
}

function addDaysIsoDate(days: number): string {
  const dt = new Date(Date.now() + days * 86400000);
  return dt.toISOString().slice(0, 10);
}

export async function seedE2EFixtures(): Promise<E2EFixtures> {
  const supabase = getAdminSupabase();
  await cleanupE2EFixtures();

  const customerEmail = "customertest1+clerk_test@hotel.com";

  // 1. Ensure test customer exists
  let { data: cust } = await supabase
    .from("customer")
    .select("*")
    .ilike("email", customerEmail)
    .maybeSingle();

  if (!cust) {
    const { data: createdCust, error } = await supabase
      .from("customer")
      .insert([
        {
          cust_fname: "Customer",
          cust_lname: "Test",
          email: customerEmail,
          password_hash: "CLERK_AUTH",
          contact_info: "+23057000000",
          nationality: "Mauritian",
          country: "Mauritius",
          created_by: E2E_TAG,
          date_created: new Date().toISOString(),
        },
      ])
      .select()
      .single();
    if (error) throw new Error(`Seed customer failed: ${error.message}`);
    cust = createdCust;
  }

  // 2. Pick existing rooms, services, tours, trips
  const [{ data: rooms }, { data: services }, { data: tours }, { data: trips }] = await Promise.all([
    supabase.from("room").select("*, room_type(*)").order("room_id", { ascending: true }),
    supabase.from("service").select("*").order("service_id", { ascending: true }),
    supabase.from("tour").select("*").order("tour_id", { ascending: true }),
    supabase.from("trip").select("*").order("trip_id", { ascending: false }),
  ]);

  const availRooms = (rooms || []).filter((r: any) => r.room_status === "Available");
  const primaryRoom = availRooms[0] || rooms?.[0];
  const secondaryRoom = availRooms[1] || availRooms[0] || rooms?.[0];
  const hkRoom = availRooms[2] || secondaryRoom || primaryRoom;

  if (!primaryRoom) throw new Error("No rooms found in Supabase to run E2E suite.");

  const nowIso = new Date().toISOString();
  const todayStr = addDaysIsoDate(0);
  const plus2 = addDaysIsoDate(2);
  const plus5 = addDaysIsoDate(5);
  const plus10 = addDaysIsoDate(10);
  const plus12 = addDaysIsoDate(12);
  const plus20 = addDaysIsoDate(20);
  const plus23 = addDaysIsoDate(23);

  // 3. Seed Confirmed Booking for Add-ons / HB Meal Plan (TC-004, TC-005)
  const { data: bConfirm, error: bConfErr } = await supabase
    .from("booking")
    .insert([
      {
        customer_cust_id: cust.cust_id,
        booking_date: nowIso,
        booking_status: "Confirmed",
        booking_type: "HB",
        num_adults: 2,
        num_children: 0,
        created_by: E2E_TAG,
        date_created: nowIso,
      },
    ])
    .select()
    .single();
  if (bConfErr || !bConfirm) throw new Error(`Seed bConfirm failed: ${bConfErr?.message}`);

  const { error: cio1Err } = await supabase.from("check_in_out").insert([
    {
      room_room_id: primaryRoom.room_id,
      booking_booking_id: bConfirm.booking_id,
      check_in_date: `${plus20}T14:00:00+04:00`,
      check_out_date: `${plus23}T12:00:00+04:00`,
      status: "Scheduled",
    },
  ]);
  if (cio1Err) throw new Error(`Seed cio1 failed: ${cio1Err.message}`);

  // 4. Seed Arrival Today Booking for Check-in / Check-out (TC-008, TC-009)
  const { data: bArrival, error: bArrErr } = await supabase
    .from("booking")
    .insert([
      {
        customer_cust_id: cust.cust_id,
        booking_date: nowIso,
        booking_status: "Confirmed",
        booking_type: "RO",
        num_adults: 1,
        num_children: 0,
        created_by: E2E_TAG,
        date_created: nowIso,
      },
    ])
    .select()
    .single();
  if (bArrErr || !bArrival) throw new Error(`Seed bArrival failed: ${bArrErr?.message}`);

  const { error: cio2Err } = await supabase.from("check_in_out").insert([
    {
      room_room_id: secondaryRoom.room_id,
      booking_booking_id: bArrival.booking_id,
      check_in_date: `${todayStr}T14:00:00+04:00`,
      check_out_date: `${plus2}T12:00:00+04:00`,
      status: "Scheduled",
    },
  ]);
  if (cio2Err) throw new Error(`Seed cio2 failed: ${cio2Err.message}`);

  // 5. Seed Paid Booking 10 days ahead for Cancellation (TC-006)
  const { data: bCancel, error: bCanErr } = await supabase
    .from("booking")
    .insert([
      {
        customer_cust_id: cust.cust_id,
        booking_date: nowIso,
        booking_status: "Confirmed",
        booking_type: "RO",
        num_adults: 2,
        num_children: 0,
        created_by: E2E_TAG,
        date_created: nowIso,
      },
    ])
    .select()
    .single();
  if (bCanErr || !bCancel) throw new Error(`Seed bCancel failed: ${bCanErr?.message}`);

  const { error: cio3Err } = await supabase.from("check_in_out").insert([
    {
      room_room_id: primaryRoom.room_id,
      booking_booking_id: bCancel.booking_id,
      check_in_date: `${plus10}T14:00:00+04:00`,
      check_out_date: `${plus12}T12:00:00+04:00`,
      status: "Scheduled",
    },
  ]);
  if (cio3Err) throw new Error(`Seed cio3 failed: ${cio3Err.message}`);

  await supabase.from("payment").insert([
    {
      booking_booking_id: bCancel.booking_id,
      payment_date: nowIso,
      payment_type: "Credit Card",
      payment_method: "ON",
      payment_amount: 11500,
      created_by: E2E_TAG,
      date_created: nowIso,
    },
  ]);

  // 6. Seed Overlap Stay (plus2 to plus5) on primaryRoom (TC-022)
  const { data: bOverlap, error: bOvlErr } = await supabase
    .from("booking")
    .insert([
      {
        customer_cust_id: cust.cust_id,
        booking_date: nowIso,
        booking_status: "Confirmed",
        booking_type: "RO",
        num_adults: 2,
        num_children: 0,
        created_by: E2E_TAG,
        date_created: nowIso,
      },
    ])
    .select()
    .single();
  if (bOvlErr || !bOverlap) throw new Error(`Seed bOverlap failed: ${bOvlErr?.message}`);

  const { error: cio4Err } = await supabase.from("check_in_out").insert([
    {
      room_room_id: primaryRoom.room_id,
      booking_booking_id: bOverlap.booking_id,
      check_in_date: `${plus2}T14:00:00+04:00`,
      check_out_date: `${plus5}T12:00:00+04:00`,
      status: "Scheduled",
    },
  ]);
  if (cio4Err) throw new Error(`Seed cio4 failed: ${cio4Err.message}`);

  // 7. Seed a Pending service booking if a service exists (TC-012)
  let sbId = 0;
  if (services && services.length > 0) {
    const { data: sbRow } = await supabase
      .from("service_booking")
      .insert([
        {
          booking_booking_id: bConfirm.booking_id,
          service_service_id: services[0].service_id,
          service_date: `${plus2}T00:00:00+04:00`,
          time_in: `${plus2}T10:00:00+04:00`,
          time_out: `${plus2}T11:00:00+04:00`,
          num_person: 2,
          total_amount: Number(services[0].price || 1500),
          sb_status: "Pending",
          created_by: E2E_TAG,
          date_created: nowIso,
        },
      ])
      .select()
      .single();
    sbId = sbRow?.sb_id || 0;
  }

  return {
    customerId: cust.cust_id,
    customerEmail,
    roomTypeId: primaryRoom.room_type_room_type_id,
    roomId: primaryRoom.room_id,
    secondaryRoomId: secondaryRoom.room_id,
    serviceId: services?.[0]?.service_id || 0,
    tourId: tours?.[0]?.tour_id || 0,
    tripId: trips?.[0]?.trip_id || 0,
    bookingConfirmId: bConfirm.booking_id,
    bookingArrivalTodayId: bArrival.booking_id,
    bookingCancelTargetId: bCancel.booking_id,
    bookingOverlapId: bOverlap.booking_id,
    serviceBookingId: sbId,
    hkRoomId: hkRoom.room_id,
    createdRoomOriginalStatus: primaryRoom.room_status,
  };
}

export async function cleanupE2EFixtures(fixtures?: E2EFixtures | null) {
  const supabase = getAdminSupabase();
  try {
    const { data: taggedBookings } = await supabase
      .from("booking")
      .select("booking_id")
      .eq("created_by", E2E_TAG);

    const bookingIds = (taggedBookings || []).map((b: any) => b.booking_id);

    if (bookingIds.length > 0) {
      await supabase.from("refund").delete().in("booking_booking_id", bookingIds);
      await supabase.from("notification").delete().in("booking_booking_id", bookingIds);
      await supabase.from("service_booking").delete().in("booking_booking_id", bookingIds);
      await supabase.from("trip_booking").delete().in("booking_booking_id", bookingIds);
      await supabase.from("payment").delete().in("booking_booking_id", bookingIds);
      await supabase.from("check_in_out").delete().in("booking_booking_id", bookingIds);
      await supabase.from("booking").delete().in("booking_id", bookingIds);
    }

    await supabase.from("housekeeping_request").delete().eq("created_by", E2E_TAG);
    await supabase.from("maintenance_request").delete().eq("created_by", E2E_TAG);

    if (fixtures) {
      await supabase
        .from("room")
        .update({ room_status: "Available" })
        .in("room_id", [fixtures.roomId, fixtures.secondaryRoomId, fixtures.hkRoomId]);
    }
  } catch (err) {
    console.warn("E2E cleanup warning:", err);
  }
}
