// app/api/cancel-addon/route.ts
// Cancellation and graduated refunds for individual add-on items (v5.1).

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth, currentUser } from "@clerk/nextjs/server";
import { requireStaffRole } from "@/lib/staffAuth";
import {
  computeScheduledServiceRefund,
  computeOnDemandServiceRefund,
  computeTripRefund,
  ItemRefundCalculation,
} from "@/lib/pricing";
import { executeStripeAndDbRefund } from "@/lib/refundHelper";
import { fetchRefundPolicies } from "@/lib/refundPolicy";
import { nowInstant } from "@/lib/time";

export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder_key";
const supabase = createClient(supabaseUrl, supabaseServiceKey);

export async function POST(req: Request) {
  try {
    // 1. Require authenticated Clerk session
    const { userId } = auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 });
    }

    const body = await req.json();
    const {
      bookingId,
      itemType, // "service" | "trip"
      itemId,   // sb_id or trip_trip_id
      reason,
      isHotelInitiated = false,
      previewOnly = false,
    } = body;

    if (!bookingId || !itemType || itemId === undefined) {
      return NextResponse.json({ error: "Missing required parameters (bookingId, itemType, itemId)" }, { status: 400 });
    }

    if (itemType !== "service" && itemType !== "trip") {
      return NextResponse.json({ error: "Invalid itemType. Must be 'service' or 'trip'." }, { status: 400 });
    }

    const bId = Number(bookingId);

    // 2. Server-side RBAC & ownership check (mirrors /api/cancel-booking)
    const staffCheck = await requireStaffRole([
      "Admin",
      "Receptionist",
      "Service Supervisor",
      "Activities Supervisor",
    ]);

    let effectiveHotelInitiated = false;
    let verifiedActorEmail = "";

    if (staffCheck.authorized) {
      const staffRole = staffCheck.staff.role;
      // Enforce supervisor domain boundaries
      if (staffRole === "Service Supervisor" && itemType !== "service") {
        return NextResponse.json(
          { error: "Forbidden. Service Supervisors can only cancel service add-ons." },
          { status: 403 }
        );
      }
      if (staffRole === "Activities Supervisor" && itemType !== "trip") {
        return NextResponse.json(
          { error: "Forbidden. Activities Supervisors can only cancel trip add-ons." },
          { status: 403 }
        );
      }

      verifiedActorEmail = staffCheck.staff.email;
      // Policy clamp: Receptionist can only trigger guest-requested cancellations (never hotel-initiated 100%)
      effectiveHotelInitiated = staffRole === "Receptionist" ? false : Boolean(isHotelInitiated);
    } else {
      const { data: bookingRow } = await supabase
        .from("booking")
        .select("booking_id, customer(*)")
        .eq("booking_id", bId)
        .maybeSingle();

      if (!bookingRow) {
        return NextResponse.json({ error: "Booking not found" }, { status: 404 });
      }

      const clerkUser = await currentUser();
      const clerkEmail = clerkUser?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() || "";
      const customerRecord = bookingRow.customer as { email?: string | null; clerk_user_id?: string | null } | null;
      const ownerEmail = (customerRecord?.email || "").trim().toLowerCase();
      const matchesClerkId = Boolean(
        customerRecord?.clerk_user_id && customerRecord.clerk_user_id === userId
      );
      const matchesEmail = Boolean(clerkEmail && ownerEmail && clerkEmail === ownerEmail);

      if (!matchesClerkId && !matchesEmail) {
        return NextResponse.json(
          { error: "Forbidden. You do not have permission to cancel this add-on." },
          { status: 403 }
        );
      }

      effectiveHotelInitiated = false;
      verifiedActorEmail = clerkEmail || ownerEmail;
    }

    const now = nowInstant();
    const { policies: customPolicies } = await fetchRefundPolicies(supabase);

    if (itemType === "service") {
      const { data: sb, error: sbErr } = await supabase
        .from("service_booking")
        .select("*, service(*), booking(*, customer(*)), payment(*)")
        .eq("sb_id", Number(itemId))
        .eq("booking_booking_id", bId)
        .single();

      if (sbErr || !sb) {
        return NextResponse.json({ error: "Service booking not found" }, { status: 404 });
      }

      if (sb.sb_status === "Cancelled") {
        return NextResponse.json({ error: "Service booking is already cancelled" }, { status: 400 });
      }

      const isScheduled = sb.service?.service_type === "scheduled";
      const totalPaid = Number(sb.total_amount) || 0;
      const refundCalc: ItemRefundCalculation = isScheduled
        ? computeScheduledServiceRefund(sb.sb_id, totalPaid, sb.time_in, sb.sb_status, effectiveHotelInitiated, customPolicies)
        : computeOnDemandServiceRefund(sb.sb_id, totalPaid, sb.sb_status, effectiveHotelInitiated, customPolicies);

      if (previewOnly) {
        return NextResponse.json({
          preview: true,
          name: sb.service?.service_name || "Hotel Service",
          ...refundCalc,
        });
      }

      // Execute refund
      const paymentId = sb.payment_id || sb.payment?.payment_id;
      const stripeSessionId = sb.payment?.stripe_session_id || sb.booking?.stripe_session_id;

      if (refundCalc.refundAmount > 0 && paymentId) {
        await executeStripeAndDbRefund({
          supabase,
          paymentId,
          bookingId: bId,
          stripeSessionId,
          refundAmountMur: refundCalc.refundAmount,
          reason: `Service cancellation: ${refundCalc.explanation}`,
          userEmail: verifiedActorEmail,
          itemType: "service",
          serviceBookingId: sb.sb_id,
          refundPercentage: refundCalc.refundPercent,
          vatAmount: refundCalc.vatAmount,
        });
      }

      // Update service booking status to Cancelled
      await supabase
        .from("service_booking")
        .update({
          sb_status: "Cancelled",
          cancelled_at: now,
          cancellation_reason: reason || (effectiveHotelInitiated ? "Hotel-initiated cancellation" : "Cancelled by guest"),
          updated_by_: verifiedActorEmail,
          date_updated: now,
        })
        .eq("sb_id", sb.sb_id);

      return NextResponse.json({
        success: true,
        ...refundCalc,
      });
    }

    const { data: tb, error: tbErr } = await supabase
      .from("trip_booking")
      .select("*, trip(*, tour(*)), booking(*, customer(*)), payment(*)")
      .eq("trip_trip_id", Number(itemId))
      .eq("booking_booking_id", bId)
      .single();

    if (tbErr || !tb) {
      return NextResponse.json({ error: "Trip reservation not found" }, { status: 404 });
    }

    if (tb.tb_status === "Cancelled") {
      return NextResponse.json({ error: "Trip reservation is already cancelled" }, { status: 400 });
    }

    const totalPaid = Number(tb.total_amount) || 0;
    const departureTime = tb.trip?.start_time || tb.trip?.trip_date;
    const refundCalc: ItemRefundCalculation = computeTripRefund(
      tb.trip_trip_id,
      totalPaid,
      departureTime,
      tb.tb_status || "Pending",
      effectiveHotelInitiated,
      customPolicies
    );

    if (previewOnly) {
      return NextResponse.json({
        preview: true,
        name: tb.trip?.tour?.tour_name || "Island Excursion",
        ...refundCalc,
      });
    }

    // Execute refund
    const paymentId = tb.payment_id || tb.payment?.payment_id;
    const stripeSessionId = tb.payment?.stripe_session_id || tb.booking?.stripe_session_id;

    if (refundCalc.refundAmount > 0 && paymentId) {
      await executeStripeAndDbRefund({
        supabase,
        paymentId,
        bookingId: bId,
        stripeSessionId,
        refundAmountMur: refundCalc.refundAmount,
        reason: `Excursion cancellation: ${refundCalc.explanation}`,
        userEmail: verifiedActorEmail,
        itemType: "trip",
        tripTripId: tb.trip_trip_id,
        refundPercentage: refundCalc.refundPercent,
        vatAmount: refundCalc.vatAmount,
      });
    }

    // Update trip booking status to Cancelled (frees seats in checkTripCapacity immediately)
    await supabase
      .from("trip_booking")
      .update({
        tb_status: "Cancelled",
        cancelled_at: now,
        cancellation_reason: reason || (effectiveHotelInitiated ? "Hotel-initiated cancellation" : "Cancelled by guest"),
        updated_by_: verifiedActorEmail,
        date_updated: now,
      })
      .eq("trip_trip_id", tb.trip_trip_id)
      .eq("booking_booking_id", bId);

    return NextResponse.json({
      success: true,
      ...refundCalc,
    });
  } catch (error: any) {
    console.error("Single add-on cancellation error:", error);
    return NextResponse.json({ error: error.message || "Failed to process add-on cancellation" }, { status: 500 });
  }
}
