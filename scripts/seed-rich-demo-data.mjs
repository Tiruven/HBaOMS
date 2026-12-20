// scripts/seed-rich-demo-data.mjs
// Idempotent rich demo data seeder for HBaOMS v7.3.
// All seeded rows are tagged with created_by = 'SEED_V7_DEMO' (or linked to SEED_V7_DEMO bookings/trips)
// so re-running cleans up prior SEED_V7_DEMO rows without touching real user data.

import path from "path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const TAG = "SEED_V7_DEMO";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

if (!url || !key) {
  console.error("Missing Supabase URL or Key in .env.local");
  process.exit(1);
}

const sb = createClient(url, key);

function mutDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  // Format YYYY-MM-DD in Indian/Mauritius (UTC+4)
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Indian/Mauritius",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function isoAt(offsetDays = 0, hourUtc = 10, min = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  d.setUTCHours(hourUtc, min, 0, 0);
  return d.toISOString();
}

async function must(promise, label) {
  const res = await promise;
  if (res.error) {
    throw new Error(`${label} failed: ${res.error.message} (code=${res.error.code || ""})`);
  }
  return res.data;
}

async function cleanupPreviousSeed() {
  console.log("[1/6] Cleaning up previous SEED_V7_DEMO rows...");

  // Find tagged bookings & trips first
  const { data: seedBookings } = await sb.from("booking").select("booking_id").eq("created_by", TAG);
  const bIds = (seedBookings || []).map((b) => b.booking_id);

  const { data: seedTrips } = await sb.from("trip").select("trip_id").eq("created_by", TAG);
  const tIds = (seedTrips || []).map((t) => t.trip_id);

  const { data: seedRooms } = await sb.from("room").select("room_id").eq("created_by", TAG);
  const rIds = (seedRooms || []).map((r) => r.room_id);

  // Reverse FK cleanup
  await sb.from("housekeeping_request").delete().eq("created_by", TAG);
  await sb.from("maintenance_request").delete().eq("created_by", TAG);

  if (bIds.length > 0) {
    await sb.from("refund").delete().in("booking_booking_id", bIds);
    await sb.from("notification").delete().in("booking_booking_id", bIds);
    await sb.from("service_booking").delete().in("booking_booking_id", bIds);
    await sb.from("trip_booking").delete().in("booking_booking_id", bIds);
    await sb.from("check_in_out").delete().in("booking_booking_id", bIds);
    await sb.from("payment").delete().in("booking_booking_id", bIds);
    await sb.from("booking").delete().in("booking_id", bIds);
  }

  if (tIds.length > 0) {
    await sb.from("trip_booking").delete().in("trip_trip_id", tIds);
    await sb.from("trip").delete().in("trip_id", tIds);
  }

  await sb.from("pricing_rule").delete().eq("created_by", TAG);
  if (rIds.length > 0) {
    await sb.from("room_feature").delete().in("room_room_id", rIds);
    await sb.from("room").delete().in("room_id", rIds);
  }
  await sb.from("tour").delete().eq("created_by", TAG);
  await sb.from("service").delete().eq("created_by", TAG);
  await sb.from("room_type").delete().eq("created_by", TAG);
  await sb.from("feature").delete().eq("created_by", TAG);
  await sb.from("customer").delete().eq("created_by", TAG);
}

async function run() {
  const nowIso = new Date().toISOString();
  await cleanupPreviousSeed();

  console.log("[2/6] Seeding catalog: Features, Room Types, Rooms, Room Features, Pricing Rules...");

  // Ensure features
  const newFeatures = [
    { room_features: "Private Balcony", feature_desc: "Furnished ocean-breeze terrace" },
    { room_features: "Air Conditioning", feature_desc: "Dual-zone silent climate control" },
    { room_features: "Espresso Machine", feature_desc: "Nespresso machine with daily pods" },
    { room_features: "Smart TV 55\"", feature_desc: "4K HDR streaming television" },
    { room_features: "Rain Shower", feature_desc: "Walk-in tropical rainfall shower" },
  ];
  await must(
    sb.from("feature").insert(
      newFeatures.map((f) => ({
        ...f,
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      }))
    ),
    "Insert features"
  );

  const allFeatures = await must(sb.from("feature").select("*").order("feature_id"), "Select features");
  const featureIds = allFeatures.map((f) => f.feature_id);

  // Add 2 rich room types
  const insertedRoomTypes = await must(
    sb
      .from("room_type")
      .insert([
        {
          type: "Oceanfront Villa",
          price: 18500,
          size: 85,
          max_adults: 4,
          max_children: 2,
          cleaning_minutes: 60,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          type: "Family Garden Suite",
          price: 9800,
          size: 62,
          max_adults: 3,
          max_children: 3,
          cleaning_minutes: 45,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
      ])
      .select(),
    "Insert room_type"
  );

  const allRoomTypes = await must(sb.from("room_type").select("*").order("room_type_id"), "Select room_type");
  const rtVilla = insertedRoomTypes[0].room_type_id;
  const rtFamily = insertedRoomTypes[1].room_type_id;
  const rtDeluxe = allRoomTypes.find((r) => r.type.includes("Deluxe"))?.room_type_id || rtVilla;
  const rtExec = allRoomTypes.find((r) => r.type.includes("Executive"))?.room_type_id || rtFamily;
  const rtStd = allRoomTypes.find((r) => r.type.includes("Standard"))?.room_type_id || rtFamily;

  // Insert 8 realistic rooms
  const roomDefs = [
    { room_desc: "Villa 301 - Panorama Oceanfront", room_status: "Available", room_type_room_type_id: rtVilla },
    { room_desc: "Villa 302 - Sunset Lagoon Front", room_status: "Available", room_type_room_type_id: rtVilla },
    { room_desc: "Suite 201 - Family Garden Terrace", room_status: "Available", room_type_room_type_id: rtFamily },
    { room_desc: "Suite 202 - Family Pool Access", room_status: "Available", room_type_room_type_id: rtFamily },
    { room_desc: "Room 203 - Executive Coral Wing", room_status: "Available", room_type_room_type_id: rtExec },
    { room_desc: "Room 204 - Deluxe Ocean Balcony", room_status: "Available", room_type_room_type_id: rtDeluxe },
    { room_desc: "Room 205 - Tropical Standard", room_status: "Available", room_type_room_type_id: rtStd },
    { room_desc: "Room 206 - Garden Standard", room_status: "Available", room_type_room_type_id: rtStd },
  ];

  const insertedRooms = await must(
    sb
      .from("room")
      .insert(
        roomDefs.map((r) => ({
          ...r,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        }))
      )
      .select(),
    "Insert rooms"
  );

  // Link 4 features to each new room
  const rfPairs = [];
  for (let i = 0; i < insertedRooms.length; i++) {
    const rid = insertedRooms[i].room_id;
    const picked = new Set();
    for (let k = 0; k < 4; k++) {
      const fid = featureIds[(i * 2 + k) % featureIds.length];
      if (!picked.has(fid)) {
        picked.add(fid);
        rfPairs.push({ room_room_id: rid, feature_feature_id: fid });
      }
    }
  }
  await must(sb.from("room_feature").insert(rfPairs), "Insert room_feature");

  // Pricing rules (active Dec 2026 & Jan 2027)
  await must(
    sb.from("pricing_rule").insert([
      {
        room_type_room_type_id: rtVilla,
        start_date: `${mutDate(-2)}T00:00:00+04:00`,
        end_date: `${mutDate(10)}T23:59:59+04:00`,
        rate_override: 20,
        reason: "Festive Peak Season (+20%)",
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_type_room_type_id: rtFamily,
        start_date: `${mutDate(12)}T00:00:00+04:00`,
        end_date: `${mutDate(20)}T23:59:59+04:00`,
        rate_override: 25,
        reason: "New Year Holiday Surge (+25%)",
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_type_room_type_id: rtStd,
        start_date: `${mutDate(21)}T00:00:00+04:00`,
        end_date: `${mutDate(35)}T23:59:59+04:00`,
        rate_override: -10,
        reason: "January Early Escape (-10%)",
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
    ]),
    "Insert pricing_rule"
  );

  console.log("[3/6] Seeding Services, Tours & Trips (all statuses)...");

  const insertedServices = await must(
    sb
      .from("service")
      .insert([
        {
          service_name: "Couples Sunset Massage",
          service_desc: "90-minute beachside aromatherapy & hot stone massage",
          price: 4500,
          duration_min: 90,
          daily_open_time: "09:00:00",
          daily_close_time: "19:00:00",
          capacity: 4,
          service_type: "scheduled",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          service_name: "In-Room Fine Dining",
          service_desc: "3-course private chef dinner served on your terrace",
          price: 2800,
          duration_min: 60,
          daily_open_time: "18:00:00",
          daily_close_time: "22:30:00",
          capacity: 6,
          service_type: "on_demand",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          service_name: "Express Laundry & Pressing",
          service_desc: "Same-day garment wash, steam and press service",
          price: 950,
          duration_min: 120,
          daily_open_time: "08:00:00",
          daily_close_time: "18:00:00",
          capacity: 10,
          service_type: "on_demand",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
      ])
      .select(),
    "Insert services"
  );

  const insertedTours = await must(
    sb
      .from("tour")
      .insert([
        {
          tour_name: "Ile aux Cerfs Catamaran Cruise",
          tour_desc: "Full-day east-coast catamaran sailing with BBQ lunch & waterfall visit",
          adult_price: 3800,
          child_price: 2200,
          durations: 7,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          tour_name: "Le Morne Sunset Dolphin Watch",
          tour_desc: "Guided speedboat excursion along the southwest lagoon",
          adult_price: 2900,
          child_price: 1600,
          durations: 4,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
      ])
      .select(),
    "Insert tours"
  );

  const tripSpecs = [
    { tour: insertedTours[0].tour_id, dayOffset: -2, status: "Completed" },
    { tour: insertedTours[1].tour_id, dayOffset: -1, status: "Completed" },
    { tour: insertedTours[0].tour_id, dayOffset: 0, status: "In Progress" },
    { tour: insertedTours[1].tour_id, dayOffset: 0, status: "Pending" },
    { tour: insertedTours[0].tour_id, dayOffset: 1, status: "Scheduled" },
    { tour: insertedTours[1].tour_id, dayOffset: 1, status: "Pending" },
    { tour: insertedTours[0].tour_id, dayOffset: 2, status: "Scheduled" },
    { tour: insertedTours[1].tour_id, dayOffset: 3, status: "Cancelled" },
    { tour: insertedTours[0].tour_id, dayOffset: 4, status: "Scheduled" },
    { tour: insertedTours[1].tour_id, dayOffset: 5, status: "Pending" },
  ];

  const insertedTrips = await must(
    sb
      .from("trip")
      .insert(
        tripSpecs.map((t) => {
          const dStr = mutDate(t.dayOffset);
          return {
            tour_tour_id: t.tour,
            trip_date: `${dStr}T00:00:00+04:00`,
            start_time: `${dStr}T09:00:00+04:00`,
            return_time: `${dStr}T16:00:00+04:00`,
            trip_status: t.status,
            capacity: 20,
            created_by: TAG,
            date_created: nowIso,
            updated_by_: TAG,
            date_updated: nowIso,
          };
        })
      )
      .select(),
    "Insert trips"
  );

  console.log("[4/6] Seeding Customers, Bookings, Stays, Payments, Refunds, Notifications...");

  const demoCustomers = await must(
    sb
      .from("customer")
      .insert([
        {
          cust_fname: "Aarav",
          cust_lname: "Ramgoolam",
          email: "aarav.ramgoolam.demo@example.com",
          password_hash: "CLERK_AUTH",
          town: "Quatre Bornes",
          city: "Plaines Wilhems",
          gender: "M",
          contact_info: "+23057123456",
          nationality: "Mauritian",
          passport_number: "MU8492014",
          country: "Mauritius",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          cust_fname: "Claire",
          cust_lname: "Lefevre",
          email: "claire.lefevre.demo@example.com",
          password_hash: "CLERK_AUTH",
          town: "Lyon",
          city: "Lyon",
          gender: "F",
          contact_info: "+33612345678",
          nationality: "French",
          passport_number: "FR5510928",
          country: "France",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          cust_fname: "Oliver",
          cust_lname: "Bennett",
          email: "oliver.bennett.demo@example.com",
          password_hash: "CLERK_AUTH",
          town: "Kensington",
          city: "London",
          gender: "M",
          contact_info: "+447700900123",
          nationality: "British",
          passport_number: "GB7721349",
          country: "United Kingdom",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          cust_fname: "Hannah",
          cust_lname: "Weber",
          email: "hannah.weber.demo@example.com",
          password_hash: "CLERK_AUTH",
          town: "Schwabing",
          city: "Munich",
          gender: "F",
          contact_info: "+4915123456789",
          nationality: "German",
          passport_number: "DE3398120",
          country: "Germany",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
        {
          cust_fname: "Thabo",
          cust_lname: "Nkosi",
          email: "thabo.nkosi.demo@example.com",
          password_hash: "CLERK_AUTH",
          town: "Sandton",
          city: "Johannesburg",
          gender: "M",
          contact_info: "+27821234567",
          nationality: "South African",
          passport_number: "ZA6641827",
          country: "South Africa",
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
      ])
      .select(),
    "Insert demo customers"
  );

  // Locate primary test customer
  const { data: testCust } = await sb
    .from("customer")
    .select("*")
    .ilike("email", "customertest1+clerk_test@hotel.com")
    .maybeSingle();

  if (testCust && !testCust.passport_number) {
    await sb.from("customer").update({ passport_number: "MU1234567" }).eq("cust_id", testCust.cust_id);
  }

  const cTestId = testCust ? testCust.cust_id : demoCustomers[0].cust_id;
  const cIds = [cTestId, ...demoCustomers.map((c) => c.cust_id)];

  const r = insertedRooms.map((x) => x.room_id);
  const tenMinsAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  // Define 11 bookings covering every booking_status & stay status
  const bookingPlans = [
    // 0: Confirmed arrival today (HB) -> Scheduled
    { cust: cIds[0], bStatus: "Confirmed", bType: "HB", adults: 2, children: 0, room: r[0], inOff: 0, outOff: 3, stayStatus: "Scheduled", amount: 55500 },
    // 1: Confirmed arrival today (FB) -> Scheduled
    { cust: cIds[1], bStatus: "Confirmed", bType: "FB", adults: 2, children: 1, room: r[2], inOff: 0, outOff: 4, stayStatus: "Scheduled", amount: 48200 },
    // 2: Checked In in-house (HB) -> will also get Urgent Maintenance ticket (blockedRoomAlerts!)
    { cust: cIds[2], bStatus: "Checked In", bType: "HB", adults: 2, children: 0, room: r[1], inOff: -1, outOff: 2, stayStatus: "Checked In", actualIn: isoAt(-1, 10, 15), amount: 60000 },
    // 3: Checked In in-house (FB) -> active in Chef Meal Plans!
    { cust: cIds[3], bStatus: "Checked In", bType: "FB", adults: 2, children: 2, room: r[3], inOff: -2, outOff: 2, stayStatus: "Checked In", actualIn: isoAt(-2, 11, 0), amount: 51200 },
    // 4: Checked In in-house (RO)
    { cust: cIds[4], bStatus: "Checked In", bType: "RO", adults: 1, children: 0, room: r[4], inOff: -1, outOff: 1, stayStatus: "Checked In", actualIn: isoAt(-1, 12, 30), amount: 15000 },
    // 5: Checked Out JUST NOW (10 mins ago) -> Active Cleaning Timer in Housekeeping!
    { cust: cIds[1], bStatus: "Checked Out", bType: "HB", adults: 2, children: 0, room: r[5], inOff: -3, outOff: 0, stayStatus: "Checked Out", actualIn: isoAt(-3, 10, 0), actualOut: tenMinsAgoIso, amount: 36000 },
    // 6: Checked Out earlier
    { cust: cIds[2], bStatus: "Checked Out", bType: "RO", adults: 2, children: 0, room: r[6], inOff: -5, outOff: -2, stayStatus: "Checked Out", actualIn: isoAt(-5, 10, 0), actualOut: isoAt(-2, 7, 30), amount: 13500 },
    // 7: Auto Checked Out
    { cust: cIds[5], bStatus: "Checked Out", bType: "RO", adults: 1, children: 0, room: r[7], inOff: -4, outOff: -1, stayStatus: "Auto Checked Out", actualIn: isoAt(-4, 10, 0), actualOut: isoAt(-1, 8, 0), amount: 13500 },
    // 8: Cancelled (100% refund)
    { cust: cIds[0], bStatus: "Cancelled", bType: "HB", adults: 2, children: 0, room: r[0], inOff: 12, outOff: 15, stayStatus: "Cancelled", amount: 55500, refundPct: 100, cancelReason: "Guest travel rescheduled" },
    // 9: Cancelled (50% refund)
    { cust: cIds[3], bStatus: "Cancelled", bType: "FB", adults: 2, children: 0, room: r[2], inOff: 5, outOff: 7, stayStatus: "Cancelled", amount: 25600, refundPct: 50, cancelReason: "Flight delay notice 4 days prior" },
    // 10: No Show
    { cust: cIds[4], bStatus: "No Show", bType: "RO", adults: 1, children: 0, room: r[6], inOff: -1, outOff: 1, stayStatus: "Scheduled", amount: 9000 },
    // 11: Future Confirmed for customertest1 (HB)
    { cust: cIds[0], bStatus: "Confirmed", bType: "FB", adults: 2, children: 1, room: r[3], inOff: 8, outOff: 11, stayStatus: "Scheduled", amount: 38400 },
  ];

  const createdBookings = [];
  const createdPayments = [];

  for (let i = 0; i < bookingPlans.length; i++) {
    const bp = bookingPlans[i];
    const [b] = await must(
      sb
        .from("booking")
        .insert([
          {
            customer_cust_id: bp.cust,
            booking_date: isoAt(-2, 8, 0),
            booking_status: bp.bStatus,
            booking_type: bp.bType,
            num_adults: bp.adults,
            num_children: bp.children,
            cancellation_reason: bp.cancelReason || null,
            cancelled_at: bp.bStatus === "Cancelled" ? nowIso : null,
            stripe_session_id: `cs_seed_v7_${i}_${Date.now()}`,
            created_by: TAG,
            date_created: nowIso,
            updated_by_: TAG,
            date_updated: nowIso,
          },
        ])
        .select(),
      `Insert booking ${i}`
    );
    createdBookings.push(b);

    await must(
      sb.from("check_in_out").insert([
        {
          room_room_id: bp.room,
          booking_booking_id: b.booking_id,
          check_in_date: `${mutDate(bp.inOff)}T14:00:00+04:00`,
          check_out_date: `${mutDate(bp.outOff)}T12:00:00+04:00`,
          actual_check_in: bp.actualIn || null,
          actual_check_out: bp.actualOut || null,
          status: bp.stayStatus,
        },
      ]),
      `Insert check_in_out ${i}`
    );

    const [p] = await must(
      sb
        .from("payment")
        .insert([
          {
            booking_booking_id: b.booking_id,
            payment_date: isoAt(-2, 8, 5),
            payment_type: "Stripe",
            payment_method: "ON",
            payment_amount: bp.amount,
            stripe_session_id: b.stripe_session_id,
            created_by: TAG,
            date_created: nowIso,
            updated_by_: TAG,
            date_updated: nowIso,
          },
        ])
        .select(),
      `Insert payment ${i}`
    );
    createdPayments.push(p);

    if (bp.refundPct) {
      const refAmt = Number(((bp.amount * bp.refundPct) / 100).toFixed(2));
      const vatAmt = Number((refAmt - refAmt / 1.15).toFixed(2));
      await must(
        sb.from("refund").insert([
          {
            payment_payment_id: p.payment_id,
            booking_booking_id: b.booking_id,
            stripe_refund_id: `re_seed_v7_${i}`,
            refund_amount: refAmt,
            refund_reason: bp.cancelReason,
            refund_status: "Completed",
            refund_date: nowIso,
            item_type: "room",
            refund_percentage: bp.refundPct,
            vat_amount: vatAmt,
            created_by: TAG,
            date_created: nowIso,
            updated_by_: TAG,
            date_updated: nowIso,
          },
        ]),
        `Insert refund ${i}`
      );
    }

    // Notifications
    const notifType = bp.bStatus === "Cancelled" ? "Cancellation" : i === 0 ? "Check-in Reminder" : "Booking Confirmation";
    await must(
      sb.from("notification").insert([
        {
          customer_cust_id: bp.cust,
          booking_booking_id: b.booking_id,
          notif_type: notifType,
          notif_status: "Sent",
          sent_date: nowIso,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
      ]),
      `Insert notification ${i}`
    );
  }

  console.log("[5/6] Seeding Service Bookings (all 5 statuses) & Trip Bookings (all 5 statuses)...");

  const sbPlans = [
    { bIdx: 0, svcIdx: 0, dayOff: 0, status: "Pending", qty: 2, amt: 9000 },
    { bIdx: 2, svcIdx: 1, dayOff: 0, status: "In Progress", qty: 2, amt: 5600 },
    { bIdx: 3, svcIdx: 2, dayOff: 0, status: "Confirmed", qty: 1, amt: 950 },
    { bIdx: 4, svcIdx: 0, dayOff: 0, status: "Completed", qty: 1, amt: 4500 },
    { bIdx: 1, svcIdx: 1, dayOff: 1, status: "Pending", qty: 2, amt: 5600 },
    { bIdx: 5, svcIdx: 2, dayOff: -1, status: "Completed", qty: 2, amt: 1900 },
    { bIdx: 8, svcIdx: 0, dayOff: 13, status: "Cancelled", qty: 2, amt: 9000 },
    { bIdx: 11, svcIdx: 0, dayOff: 9, status: "Confirmed", qty: 2, amt: 9000 },
  ];

  const insertedSBs = await must(
    sb
      .from("service_booking")
      .insert(
        sbPlans.map((s) => {
          const dStr = mutDate(s.dayOff);
          return {
            booking_booking_id: createdBookings[s.bIdx].booking_id,
            service_service_id: insertedServices[s.svcIdx].service_id,
            service_date: `${dStr}T00:00:00+04:00`,
            time_in: `${dStr}T10:00:00+04:00`,
            time_out: `${dStr}T11:30:00+04:00`,
            num_person: s.qty,
            total_amount: s.amt,
            sb_status: s.status,
            payment_id: createdPayments[s.bIdx].payment_id,
            cancelled_at: s.status === "Cancelled" ? nowIso : null,
            cancellation_reason: s.status === "Cancelled" ? "Guest changed schedule" : null,
            created_by: TAG,
            date_created: nowIso,
            updated_by_: TAG,
            date_updated: nowIso,
          };
        })
      )
      .select(),
    "Insert service_booking"
  );

  // Refund for cancelled service_booking
  const cancelledSb = insertedSBs.find((s) => s.sb_status === "Cancelled");
  if (cancelledSb) {
    await must(
      sb.from("refund").insert([
        {
          payment_payment_id: cancelledSb.payment_id,
          booking_booking_id: cancelledSb.booking_booking_id,
          stripe_refund_id: `re_seed_sb_${cancelledSb.sb_id}`,
          refund_amount: 9000,
          refund_reason: "Service cancelled > 48h prior",
          refund_status: "Completed",
          refund_date: nowIso,
          item_type: "service",
          service_booking_id: cancelledSb.sb_id,
          refund_percentage: 100,
          vat_amount: 1173.91,
          created_by: TAG,
          date_created: nowIso,
          updated_by_: TAG,
          date_updated: nowIso,
        },
      ]),
      "Insert service refund"
    );
  }

  // Trip bookings across unique (trip_trip_id, booking_booking_id) pairs covering all 4 DB statuses
  const tbPlans = [
    { tIdx: 0, bIdx: 5, ad: 2, ch: 0, status: "Completed", amt: 7600 },
    { tIdx: 1, bIdx: 6, ad: 2, ch: 1, status: "Completed", amt: 7400 },
    { tIdx: 2, bIdx: 2, ad: 2, ch: 0, status: "In Progress", amt: 7600 },
    { tIdx: 2, bIdx: 3, ad: 2, ch: 2, status: "In Progress", amt: 12000 },
    { tIdx: 3, bIdx: 0, ad: 2, ch: 0, status: "Pending", amt: 5800 },
    { tIdx: 3, bIdx: 4, ad: 1, ch: 0, status: "Pending", amt: 2900 },
    { tIdx: 4, bIdx: 1, ad: 2, ch: 1, status: "Pending", amt: 9800 },
    { tIdx: 5, bIdx: 11, ad: 2, ch: 1, status: "Pending", amt: 7400 },
    { tIdx: 7, bIdx: 8, ad: 2, ch: 0, status: "Cancelled", amt: 5800 },
    { tIdx: 8, bIdx: 0, ad: 2, ch: 0, status: "Pending", amt: 7600 },
  ];

  await must(
    sb.from("trip_booking").insert(
      tbPlans.map((tb) => ({
        trip_trip_id: insertedTrips[tb.tIdx].trip_id,
        booking_booking_id: createdBookings[tb.bIdx].booking_id,
        num_adult: tb.ad,
        num_child: tb.ch,
        total_amount: tb.amt,
        payment_id: createdPayments[tb.bIdx].payment_id,
        tb_status: tb.status,
        cancelled_at: tb.status === "Cancelled" ? nowIso : null,
        cancellation_reason: tb.status === "Cancelled" ? "Weather advisory trip cancellation" : null,
        date_created: nowIso,
        date_updated: nowIso,
      }))
    ),
    "Insert trip_booking"
  );

  console.log("[6/6] Seeding Maintenance Requests (all statuses & priorities) & Housekeeping Requests (all statuses & types)...");

  // Find active Maintenance Supervisor or Admin staff_id
  const allStaff = await must(sb.from("staff").select("staff_id, role, is_active").eq("is_active", "Y"), "Select active staff");
  const maintStaff =
    allStaff.find((s) => s.role === "Maintenance Supervisor") ||
    allStaff.find((s) => s.role === "Admin") ||
    allStaff[0];

  // Maintenance tickets: all 4 statuses + all 4 priorities
  // Room r[1] is Checked In -> Urgent Pending ticket sets room_status = Maintenance -> triggers blockedRoomAlerts!
  // Room r[7] is Auto Checked Out -> High In Progress ticket sets room_status = Maintenance!
  await must(
    sb.from("maintenance_request").insert([
      {
        room_room_id: r[1],
        mr_desc: "Water pressure drop and bathroom pipe leak",
        priority: "Urgent",
        request_status: "Pending",
        request_date: nowIso,
        staff_staff_id: maintStaff.staff_id,
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[7],
        mr_desc: "Split AC compressor fault in bedroom",
        priority: "High",
        request_status: "In Progress",
        request_date: nowIso,
        staff_staff_id: maintStaff.staff_id,
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[4],
        mr_desc: "Loose balcony door handle latch",
        priority: "Medium",
        request_status: "Pending",
        request_date: nowIso,
        staff_staff_id: maintStaff.staff_id,
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[6],
        mr_desc: "Squeaky wardrobe hinge adjustment",
        priority: "Low",
        request_status: "In Progress",
        request_date: nowIso,
        staff_staff_id: maintStaff.staff_id,
        created_by: TAG,
        date_created: nowIso,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[0],
        mr_desc: "Replaced bedside reading lamp bulb",
        priority: "Low",
        request_status: "Completed",
        request_date: isoAt(-2, 9, 0),
        staff_staff_id: maintStaff.staff_id,
        created_by: TAG,
        date_created: isoAt(-2, 9, 0),
        updated_by_: TAG,
        date_updated: isoAt(-2, 11, 0),
      },
      {
        room_room_id: r[2],
        mr_desc: "Duplicate smart TV remote check (resolved by guest)",
        priority: "Medium",
        request_status: "Cancelled",
        request_date: isoAt(-1, 9, 0),
        staff_staff_id: maintStaff.staff_id,
        created_by: TAG,
        date_created: isoAt(-1, 9, 0),
        updated_by_: TAG,
        date_updated: isoAt(-1, 10, 0),
      },
    ]),
    "Insert maintenance_request"
  );

  // Reflect High/Urgent open tickets on room_status
  await must(
    sb.from("room").update({ room_status: "Maintenance", updated_by_: TAG, date_updated: nowIso }).in("room_id", [r[1], r[7]]),
    "Set Maintenance room_status"
  );

  // Housekeeping requests: all 4 statuses & all 3 types across >= 3 rooms
  // r[5] already has active 10-min-old check-out timer; r[2] and r[6] get open holds -> 3+ rooms active in Housekeeping!
  await must(
    sb.from("housekeeping_request").insert([
      {
        room_room_id: r[2],
        request_type: "Special cleaning",
        description: "Pre-arrival baby crib setup and hypoallergenic linen refresh",
        request_status: "Pending",
        created_at: nowIso,
        created_by: TAG,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[6],
        request_type: "Excessive mess",
        description: "Deep carpet steam clean and terrace sand removal",
        request_status: "In Progress",
        created_at: isoAt(0, 6, 0),
        created_by: TAG,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[5],
        request_type: "Extra cleaning",
        description: "Post-checkout minibar restock & glass polish",
        request_status: "Pending",
        created_at: nowIso,
        created_by: TAG,
        updated_by_: TAG,
        date_updated: nowIso,
      },
      {
        room_room_id: r[0],
        request_type: "Special cleaning",
        description: "VIP flower arrangement and welcome amenity prep",
        request_status: "Completed",
        created_at: isoAt(-1, 8, 0),
        completed_at: isoAt(-1, 9, 30),
        created_by: TAG,
        updated_by_: TAG,
        date_updated: isoAt(-1, 9, 30),
      },
      {
        room_room_id: r[4],
        request_type: "Extra cleaning",
        description: "Guest declined afternoon turndown service",
        request_status: "Cancelled",
        created_at: isoAt(-1, 12, 0),
        created_by: TAG,
        updated_by_: TAG,
        date_updated: isoAt(-1, 13, 0),
      },
    ]),
    "Insert housekeeping_request"
  );

  // Print final table counts
  const verifyTables = [
    "feature",
    "room_type",
    "room",
    "room_feature",
    "pricing_rule",
    "service",
    "tour",
    "trip",
    "customer",
    "booking",
    "check_in_out",
    "payment",
    "refund",
    "service_booking",
    "trip_booking",
    "maintenance_request",
    "housekeeping_request",
    "notification",
  ];

  console.log("\n=== Final Live Table Counts ===");
  for (const t of verifyTables) {
    const { count } = await sb.from(t).select("*", { count: "exact", head: true });
    console.log(`${t.padEnd(22)} ${count}`);
  }
  console.log("\nRich demo data seeded successfully!");
}

run().catch((err) => {
  console.error("SEED ERROR:", err);
  process.exit(1);
});
