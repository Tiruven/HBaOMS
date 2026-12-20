// lib/capacity.ts
// Shared service slot and excursion trip seat capacity validation.

import { SupabaseClient } from "@supabase/supabase-js";
import { parseToInstant } from "@/lib/time";

export interface SlotCapacityResult {
  available: boolean;
  bookedCount: number;
  capacity: number;
  remaining: number;
}

export async function checkServiceSlotCapacity(
  supabase: SupabaseClient,
  serviceId: number,
  serviceDate: string,
  timeIn: string,
  timeOut: string
): Promise<SlotCapacityResult> {
  const { data: serviceRecord } = await supabase
    .from("service")
    .select("capacity, service_type")
    .eq("service_id", serviceId)
    .single();

  const capacity = serviceRecord?.capacity || 5;

  // On-demand services have no fixed time slot collisions to check
  if (serviceRecord?.service_type === "on_demand") {
    return { available: true, bookedCount: 0, capacity, remaining: capacity };
  }

  // Find non-cancelled overlapping service bookings
  const { data: activeServiceBookings } = await supabase
    .from("service_booking")
    .select("sb_id, time_in, time_out, sb_status")
    .eq("service_service_id", serviceId)
    .eq("service_date", serviceDate)
    .neq("sb_status", "Cancelled");

  const targetInMs = parseToInstant(timeIn).getTime();
  const targetOutMs = parseToInstant(timeOut).getTime();

  // Half-open interval overlap: touching slots (e.g. 10:00-11:00 and 11:00-12:00) do not collide
  const overlapping = (activeServiceBookings || []).filter((existingBooking) => {
    const bookingStartMs = parseToInstant(existingBooking.time_in).getTime();
    const bookingEndMs = parseToInstant(existingBooking.time_out).getTime();
    return bookingStartMs < targetOutMs && bookingEndMs > targetInMs;
  });

  const bookedCount = overlapping.length;
  const remaining = Math.max(0, capacity - bookedCount);

  return {
    available: bookedCount < capacity,
    bookedCount,
    capacity,
    remaining,
  };
}

export interface TripCapacityResult {
  available: boolean;
  capacity: number;
  bookedSeats: number;
  remainingSeats: number;
}

export async function checkTripCapacity(
  supabase: SupabaseClient,
  tripId: number
): Promise<TripCapacityResult> {
  const { data: trip } = await supabase
    .from("trip")
    .select("trip_id, capacity")
    .eq("trip_id", tripId)
    .single();

  const capacity = trip?.capacity || 20;

  const { data: tripBookings } = await supabase
    .from("trip_booking")
    .select("num_adult, num_child, tb_status, booking!inner(booking_status)")
    .eq("trip_trip_id", tripId)
    .neq("booking.booking_status", "Cancelled");

  // Exclude individually cancelled passenger bookings in addition to cancelled parent bookings
  const bookedSeats = (tripBookings || [])
    .filter((tripBookingRow: any) => tripBookingRow.tb_status !== "Cancelled")
    .reduce((seatSum, tripBookingRow) => {
      return seatSum + (Number(tripBookingRow.num_adult) || 0) + (Number(tripBookingRow.num_child) || 0);
    }, 0);

  const remainingSeats = Math.max(0, capacity - bookedSeats);

  return {
    available: remainingSeats > 0,
    capacity,
    bookedSeats,
    remainingSeats,
  };
}

/**
 * High-performance batch calculator for trip seat availability.
 * Replaces N individual database queries with a single aggregation.
 */
export async function getTripsRemainingSeatsBatch(
  supabase: SupabaseClient,
  tripList: { trip_id: number; capacity?: number }[]
): Promise<Record<number, number>> {
  if (!tripList || tripList.length === 0) return {};

  const tripIds = tripList.map((tripItem) => tripItem.trip_id);

  // Batch fetch all non-cancelled trip bookings in one query to avoid N+1 database calls
  const { data: tripBookings } = await supabase
    .from("trip_booking")
    .select("trip_trip_id, num_adult, num_child, tb_status, booking!inner(booking_status)")
    .in("trip_trip_id", tripIds)
    .neq("booking.booking_status", "Cancelled");

  const bookedSeatsMap: Record<number, number> = {};
  (tripBookings || []).forEach((tripBookingRow: any) => {
    if (tripBookingRow.tb_status !== "Cancelled") {
      const passengerCount = (Number(tripBookingRow.num_adult) || 0) + (Number(tripBookingRow.num_child) || 0);
      bookedSeatsMap[tripBookingRow.trip_trip_id] = (bookedSeatsMap[tripBookingRow.trip_trip_id] || 0) + passengerCount;
    }
  });

  const seatMap: Record<number, number> = {};
  tripList.forEach((tripItem) => {
    const booked = bookedSeatsMap[tripItem.trip_id] || 0;
    const tripCapacity = tripItem.capacity || 20;
    seatMap[tripItem.trip_id] = Math.max(0, tripCapacity - booked);
  });

  return seatMap;
}
