// app/api/reports/route.ts
// Admin-only Executive Reports & CSV Export API.
// Aggregates payments, refunds, bookings, stays, service/trip add-ons, maintenance, and housekeeping.

import { NextResponse } from "next/server";
import { requireStaffRole } from "@/lib/staffAuth";
import { instantToMauritiusParts } from "@/lib/time";
import { validateDateRange } from "@/lib/staffValidation";

export const dynamic = "force-dynamic";

function toMauritiusDateStr(isoValue?: string | null): string | null {
  if (!isoValue) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoValue)) return isoValue;
  const parts = instantToMauritiusParts(isoValue);
  return parts.dateStr || isoValue.slice(0, 10);
}

function inRange(isoValue: string | null | undefined, from: string, to: string): boolean {
  if (!from && !to) return true;
  const dateStr = toMauritiusDateStr(isoValue);
  if (!dateStr) return false;
  if (from && dateStr < from) return false;
  if (to && dateStr > to) return false;
  return true;
}

export async function GET(req: Request) {
  try {
    const authCheck = await requireStaffRole(["Admin"]);
    if (!authCheck.authorized) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { searchParams } = new URL(req.url);
    const from = (searchParams.get("from") || "").trim();
    const to = (searchParams.get("to") || "").trim();

    const rangeCheck = validateDateRange(from, to);
    if (!rangeCheck.valid) {
      return NextResponse.json(
        { error: rangeCheck.error || "Invalid date range." },
        { status: 400 }
      );
    }

    const { supabase } = authCheck;

    const [
      paymentsRes,
      refundsRes,
      bookingsRes,
      staysRes,
      sbRes,
      tbRes,
      maintRes,
      hkRes,
    ] = await Promise.all([
      supabase
        .from("payment")
        .select(
          "payment_id, payment_date, payment_amount, payment_method, payment_type, booking_booking_id, stripe_session_id, created_by, booking(booking_id, booking_type, booking_status, customer(cust_id, cust_fname, cust_lname, email))"
        )
        .order("payment_id", { ascending: false }),
      supabase
        .from("refund")
        .select(
          "refund_id, payment_payment_id, booking_booking_id, stripe_refund_id, refund_amount, refund_reason, refund_status, refund_date, item_type, refund_percentage, vat_amount, service_booking_id, trip_trip_id, created_by"
        )
        .order("refund_id", { ascending: false }),
      supabase
        .from("booking")
        .select(
          "booking_id, booking_date, booking_status, booking_type, customer_cust_id, num_adults, num_children, cancellation_reason, cancelled_at, created_by, customer(cust_id, cust_fname, cust_lname, email, nationality, country)"
        )
        .order("booking_id", { ascending: false }),
      supabase
        .from("check_in_out")
        .select(
          "room_room_id, booking_booking_id, check_in_date, check_out_date, actual_check_in, actual_check_out, status, room(room_id, room_desc, room_status, room_type(type, price)), booking(booking_id, booking_type, booking_status, customer(cust_fname, cust_lname))"
        )
        .order("check_in_date", { ascending: false }),
      supabase
        .from("service_booking")
        .select(
          "sb_id, service_date, time_in, time_out, num_person, total_amount, sb_status, booking_booking_id, service_service_id, cancellation_reason, created_by, service(service_id, service_name), booking(booking_id, customer(cust_fname, cust_lname))"
        )
        .order("service_date", { ascending: false }),
      supabase
        .from("trip_booking")
        .select(
          "tb_id, num_adult, num_child, total_amount, trip_trip_id, booking_booking_id, tb_status, cancellation_reason, created_by, trip(trip_id, trip_date, start_time, return_time, trip_status, tour(tour_id, tour_name)), booking(booking_id, customer(cust_fname, cust_lname))"
        )
        .order("tb_id", { ascending: false }),
      supabase
        .from("maintenance_request")
        .select(
          "maintenance_id, request_date, mr_desc, priority, request_status, room_room_id, created_by, room(room_id, room_desc)"
        )
        .order("maintenance_id", { ascending: false }),
      supabase
        .from("housekeeping_request")
        .select(
          "hk_req_id, room_room_id, request_type, description, request_status, created_at, completed_at, created_by, room(room_id, room_desc)"
        )
        .order("created_at", { ascending: false }),
    ]);

    if (paymentsRes.error) console.warn("Reports payment query warning:", paymentsRes.error.message);
    if (refundsRes.error) console.warn("Reports refund query warning:", refundsRes.error.message);
    if (bookingsRes.error) console.warn("Reports booking query warning:", bookingsRes.error.message);
    if (staysRes.error) console.warn("Reports stays query warning:", staysRes.error.message);
    if (sbRes.error) console.warn("Reports service_booking query warning:", sbRes.error.message);
    if (tbRes.error) console.warn("Reports trip_booking query warning:", tbRes.error.message);
    if (maintRes.error) console.warn("Reports maintenance_request query warning:", maintRes.error.message);
    if (hkRes.error) console.warn("Reports housekeeping_request query warning:", hkRes.error.message);

    const payments = ((paymentsRes.data || []) as any[]).filter((p) =>
      inRange(p.payment_date, from, to)
    );
    const refunds = ((refundsRes.data || []) as any[]).filter((r) =>
      inRange(r.refund_date, from, to)
    );
    const bookings = ((bookingsRes.data || []) as any[]).filter((b) =>
      inRange(b.booking_date, from, to)
    );
    const stays = ((staysRes.data || []) as any[]).filter((s) =>
      inRange(s.check_in_date, from, to)
    );
    const serviceBookings = ((sbRes.data || []) as any[]).filter((sb) =>
      inRange(sb.service_date, from, to)
    );
    const tripBookings = ((tbRes.data || []) as any[]).filter((tb) =>
      inRange(tb.trip?.trip_date, from, to)
    );
    const maintenance = ((maintRes.data || []) as any[]).filter((m) =>
      inRange(m.request_date, from, to)
    );
    const housekeeping = ((hkRes.data || []) as any[]).filter((h) =>
      inRange(h.created_at, from, to)
    );

    const grossRevenue = payments.reduce(
      (sum, p) => sum + Number(p.payment_amount || 0),
      0
    );
    const totalRefunds = refunds
      .filter((r) => r.refund_status !== "Failed")
      .reduce((sum, r) => sum + Number(r.refund_amount || 0), 0);
    const netRevenue = grossRevenue - totalRefunds;
    const activeStays = stays.filter((s) => s.status === "Checked In").length;
    const serviceAddOnRevenue = serviceBookings
      .filter((sb) => sb.sb_status !== "Cancelled")
      .reduce((sum, sb) => sum + Number(sb.total_amount || 0), 0);
    const tripAddOnRevenue = tripBookings
      .filter((tb) => tb.tb_status !== "Cancelled")
      .reduce((sum, tb) => sum + Number(tb.total_amount || 0), 0);
    const openMaintenance = maintenance.filter(
      (m) => m.request_status === "Pending" || m.request_status === "In Progress"
    ).length;
    const openHousekeeping = housekeeping.filter(
      (h) => h.request_status === "Pending" || h.request_status === "In Progress"
    ).length;

    return NextResponse.json({
      range: { from: from || null, to: to || null },
      summary: {
        grossRevenue,
        totalRefunds,
        netRevenue,
        totalBookings: bookings.length,
        activeStays,
        serviceAddOnRevenue,
        tripAddOnRevenue,
        openMaintenance,
        openHousekeeping,
      },
      datasets: {
        payments,
        refunds,
        bookings,
        stays,
        serviceBookings,
        tripBookings,
        maintenance,
        housekeeping,
      },
    });
  } catch (err: any) {
    console.error("GET /api/reports error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to generate reports" },
      { status: 500 }
    );
  }
}
