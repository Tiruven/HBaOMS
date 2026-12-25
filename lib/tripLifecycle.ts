// lib/tripLifecycle.ts
// Shared trip lifecycle helpers: auto-closing past departures, same-tour overlap validation,
// and stay eligibility checks for booking service/excursion add-ons (v8).

import type { SupabaseClient } from "@supabase/supabase-js";
import { nowInstant, parseToInstant, endOfMauritiusDay, instantToMauritiusParts } from "@/lib/time";

export const OPEN_TRIP_STATUSES = ["Scheduled", "Pending", "In Progress", "Ongoing"] as const;
export const SYSTEM_AUTO_CLOSE_ACTOR = "SYSTEM_AUTO_CLOSE";

export interface TripLifecycleRecord {
  trip_id: number;
  tour_tour_id: number;
  trip_date: string;
  start_time: string;
  return_time?: string | null;
  trip_status: string;
  updated_by_?: string | null;
}

// Returns true when a trip was automatically closed by the system (DB stores Completed + SYSTEM_AUTO_CLOSE).
export function isTripAutoClosed(
  trip?: { trip_status?: string | null; updated_by_?: string | null } | null
): boolean {
  return Boolean(
    trip &&
      trip.trip_status === "Completed" &&
      trip.updated_by_ === SYSTEM_AUTO_CLOSE_ACTOR
  );
}

// Returns "Auto Closed" for system-closed departures, otherwise the raw trip status.
export function getTripDisplayStatus(
  trip?: { trip_status?: string | null; updated_by_?: string | null } | null
): string {
  if (isTripAutoClosed(trip)) return "Auto Closed";
  return trip?.trip_status || "Pending";
}

export interface AutoCloseTripsResult {
  success: boolean;
  count: number;
  closedTripIds: number[];
  error?: string;
}

export interface AddonEligibilityResult {
  eligible: boolean;
  reason?: string;
}

// Returns true when an open trip's return_time (or end of trip_date in MUT) has passed.
export function isTripPastEnd(trip: TripLifecycleRecord, now: Date = new Date()): boolean {
  if (!OPEN_TRIP_STATUSES.includes(trip.trip_status as (typeof OPEN_TRIP_STATUSES)[number])) {
    return false;
  }

  const cutoffIso = trip.return_time
    ? trip.return_time
    : trip.trip_date
    ? endOfMauritiusDay(instantToMauritiusParts(trip.trip_date).dateStr)
    : "";

  if (!cutoffIso) return false;
  const cutoffMs = parseToInstant(cutoffIso).getTime();
  if (Number.isNaN(cutoffMs)) return false;

  return cutoffMs <= now.getTime();
}

// Returns false when a trip is Completed, Cancelled, already started, or past end time.
export function isTripBookable(trip: TripLifecycleRecord, now: Date = new Date()): boolean {
  if (trip.trip_status === "Completed" || trip.trip_status === "Cancelled") {
    return false;
  }
  if (isTripPastEnd(trip, now)) {
    return false;
  }
  if (trip.start_time) {
    const startMs = parseToInstant(trip.start_time).getTime();
    if (!Number.isNaN(startMs) && startMs <= now.getTime()) {
      return false;
    }
  }
  return true;
}

// Automatically marks overdue Scheduled/Pending/In Progress trips as Completed.
export async function runAutoCloseTrips(
  supabase: SupabaseClient,
  now: Date = new Date()
): Promise<AutoCloseTripsResult> {
  try {
    const { data: openTrips, error: fetchError } = await supabase
      .from("trip")
      .select("trip_id, tour_tour_id, trip_date, start_time, return_time, trip_status")
      .in("trip_status", [...OPEN_TRIP_STATUSES]);

    if (fetchError) {
      console.error("[Auto-Close Trips] Error querying open trips:", fetchError);
      return { success: false, count: 0, closedTripIds: [], error: fetchError.message };
    }

    const overdueTrips = (openTrips || []).filter((trip) =>
      isTripPastEnd(trip as TripLifecycleRecord, now)
    );

    if (overdueTrips.length === 0) {
      return { success: true, count: 0, closedTripIds: [] };
    }

    const closedTripIds: number[] = [];
    const nowIso = nowInstant();

    for (const trip of overdueTrips) {
      const { error: updateError } = await supabase
        .from("trip")
        .update({
          trip_status: "Completed",
          updated_by_: SYSTEM_AUTO_CLOSE_ACTOR,
          date_updated: nowIso,
        })
        .eq("trip_id", trip.trip_id);

      if (updateError) {
        console.error(`[Auto-Close Trips] Failed closing Trip #${trip.trip_id}:`, updateError);
        continue;
      }
      closedTripIds.push(trip.trip_id);
    }

    return {
      success: true,
      count: closedTripIds.length,
      closedTripIds,
    };
  } catch (err: any) {
    console.error("[Auto-Close Trips] Unexpected error:", err);
    return {
      success: false,
      count: 0,
      closedTripIds: [],
      error: err?.message || "Unexpected error auto-closing trips.",
    };
  }
}

// Enforces at most one active departure per tour at the same time (half-open interval overlap).
export function findOverlappingTripForTour(
  candidate: {
    tour_tour_id: number;
    start_time: string;
    return_time: string;
    excludeTripId?: number;
  },
  existingTrips: TripLifecycleRecord[]
): TripLifecycleRecord | null {
  const candidateStartMs = parseToInstant(candidate.start_time).getTime();
  const candidateEndMs = parseToInstant(candidate.return_time).getTime();

  if (Number.isNaN(candidateStartMs) || Number.isNaN(candidateEndMs)) {
    return null;
  }

  for (const existing of existingTrips) {
    if (existing.trip_status === "Cancelled") continue;
    if (existing.tour_tour_id !== candidate.tour_tour_id) continue;
    if (candidate.excludeTripId && existing.trip_id === candidate.excludeTripId) continue;

    const existingStartMs = parseToInstant(existing.start_time).getTime();
    const existingEndMs = existing.return_time
      ? parseToInstant(existing.return_time).getTime()
      : existingStartMs;

    if (Number.isNaN(existingStartMs) || Number.isNaN(existingEndMs)) continue;

    // Half-open overlap: back-to-back trips (e.g. 09:00-12:00 then 12:00-15:00) are permitted
    if (candidateStartMs < existingEndMs && candidateEndMs > existingStartMs) {
      return existing;
    }
  }

  return null;
}

// Determines whether a guest can purchase service/trip add-ons for a reservation.
export function canBookAddonsForStay(params: {
  bookingStatus?: string | null;
  stayStatus?: string | null;
  checkOutDate?: string | null;
  now?: Date;
}): AddonEligibilityResult {
  const now = params.now || new Date();
  const bookingStatus = (params.bookingStatus || "").trim();
  const stayStatus = (params.stayStatus || "").trim();

  if (bookingStatus !== "Confirmed" && bookingStatus !== "Checked In") {
    return {
      eligible: false,
      reason: `Services and excursions can only be added to Confirmed or Checked In bookings (current status: ${bookingStatus || "Unknown"}).`,
    };
  }

  // Block even when booking.booking_status is still "Confirmed" (e.g., Auto Checked Out)
  if (stayStatus === "Checked Out" || stayStatus === "Auto Checked Out" || stayStatus === "Cancelled") {
    return {
      eligible: false,
      reason: `Add-ons cannot be booked after your stay is ${stayStatus}.`,
    };
  }

  if (params.checkOutDate) {
    const checkOutMs = parseToInstant(params.checkOutDate).getTime();
    if (!Number.isNaN(checkOutMs) && checkOutMs <= now.getTime()) {
      return {
        eligible: false,
        reason: "Add-ons cannot be booked because your stay check-out date has already passed.",
      };
    }
  }

  return { eligible: true };
}
