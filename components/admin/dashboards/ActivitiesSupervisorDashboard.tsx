// components/admin/dashboards/ActivitiesSupervisorDashboard.tsx
"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  StaffPageHeader,
  StatCard,
  SectionCard,
  StatusBadge,
  ErrorBanner,
  MonthCalendar,
  Timeline,
  StaffBarChart,
  EmptyState,
  useToast,
  type CalendarDayMarker,
  type CalendarDotTone,
  type TimelineItem,
} from "@/components/staff";
import {
  mauritiusToday,
  addDaysToMauritiusDate,
  instantToMauritiusParts,
} from "@/lib/time";
import { Compass, Users, Clock, AlertCircle, Calendar as CalendarIcon } from "lucide-react";
import { isTripAutoClosed } from "@/lib/tripLifecycle";

function normalizeTripStatus(raw?: string | null): string {
  if (raw === "Scheduled") return "Pending";
  if (raw === "Ongoing") return "In Progress";
  return raw || "Pending";
}

function getDisplayTripStatus(trip: any): string {
  if (trip?.isAutoClosed || isTripAutoClosed(trip)) return "Auto Closed";
  return normalizeTripStatus(trip?.trip_status);
}

function statusToDotTone(status: string): CalendarDotTone {
  switch (status) {
    case "Pending":
      return "amber";
    case "In Progress":
      return "blue";
    case "Completed":
      return "emerald";
    case "Auto Closed":
      return "purple";
    case "Cancelled":
      return "slate";
    default:
      return "blue";
  }
}

export const ActivitiesSupervisorDashboard: React.FC = () => {
  const { toast } = useToast();
  const todayStr = mauritiusToday();

  const [manifests, setManifests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [updatingTripId, setUpdatingTripId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/operations/activities", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load activity manifests");
      setManifests(json.manifests || []);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpdateTripStatus = async (tripId: number, status: string) => {
    setUpdatingTripId(tripId);
    try {
      const res = await fetch("/api/operations/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "trip", tripId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update trip status");
      toast({ variant: "success", description: `Trip #${tripId} updated to ${status}.` });
      await loadData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Update failed" });
    } finally {
      setUpdatingTripId(null);
    }
  };

  // KPI calculations
  const todaysTrips = useMemo(
    () =>
      manifests.filter((m) => {
        const dStr = m.trip_date ? instantToMauritiusParts(m.trip_date).dateStr : "";
        return dStr === todayStr;
      }),
    [manifests, todayStr]
  );

  const todayAdults = todaysTrips.reduce((sum, t) => sum + (t.totalAdults || 0), 0);
  const todayChildren = todaysTrips.reduce((sum, t) => sum + (t.totalChildren || 0), 0);
  const todayPassengers = todayAdults + todayChildren;

  const tripsNeedingAction = useMemo(
    () =>
      manifests.filter((m) => {
        const dStr = m.trip_date ? instantToMauritiusParts(m.trip_date).dateStr : "";
        const st = normalizeTripStatus(m.trip_status);
        return dStr >= todayStr && st === "Pending";
      }).length,
    [manifests, todayStr]
  );

  const nextDeparture = useMemo(() => {
    const nowMs = Date.now();
    const upcoming = manifests
      .filter((m) => {
        const st = normalizeTripStatus(m.trip_status);
        if (st === "Cancelled" || st === "Completed") return false;
        const startMs = m.start_time ? new Date(m.start_time).getTime() : 0;
        return startMs >= nowMs;
      })
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

    return upcoming[0] || null;
  }, [manifests]);

  const tripsSparkline = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDaysToMauritiusDate(todayStr, i);
      const count = manifests.filter((m) => {
        const dStr = m.trip_date ? instantToMauritiusParts(m.trip_date).dateStr : "";
        return dStr === d && normalizeTripStatus(m.trip_status) !== "Cancelled";
      }).length;
      return { value: count };
    });
  }, [manifests, todayStr]);

  // MonthCalendar day markers
  const dayMarkers = useMemo(() => {
    const markers: Record<string, CalendarDayMarker> = {};
    for (const m of manifests) {
      if (!m.trip_date) continue;
      const dStr = instantToMauritiusParts(m.trip_date).dateStr;
      const tone = statusToDotTone(getDisplayTripStatus(m));
      if (!markers[dStr]) {
        markers[dStr] = { count: 1, dots: [tone] };
      } else {
        markers[dStr].count += 1;
        if ((markers[dStr].dots?.length || 0) < 3) {
          markers[dStr].dots?.push(tone);
        }
      }
    }
    return markers;
  }, [manifests]);

  const selectedDayTrips = useMemo(
    () =>
      manifests
        .filter((m) => {
          const dStr = m.trip_date ? instantToMauritiusParts(m.trip_date).dateStr : "";
          return dStr === selectedDate;
        })
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()),
    [manifests, selectedDate]
  );

  // Today's departures timeline
  const todayTimelineItems: TimelineItem[] = useMemo(
    () =>
      todaysTrips
        .slice()
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
        .map((t) => {
          const cap = Number(t.capacity) || 20;
          return {
            id: t.trip_id,
            timeLabel: instantToMauritiusParts(t.start_time).timeStr,
            title: `Trip #${t.trip_id}: ${t.tour?.tour_name || "Island Excursion"}`,
            subtitle: `Returns ${instantToMauritiusParts(t.return_time).timeStr} | ${t.totalPassengers || 0} / ${cap} seats (${t.totalAdults || 0}A, ${t.totalChildren || 0}C)`,
            status: getDisplayTripStatus(t),
          };
        }),
    [todaysTrips]
  );

  // Upcoming capacity chart
  const capacityChartData = useMemo(() => {
    return manifests
      .filter((m) => {
        const dStr = m.trip_date ? instantToMauritiusParts(m.trip_date).dateStr : "";
        return dStr >= todayStr && normalizeTripStatus(m.trip_status) !== "Cancelled";
      })
      .sort((a, b) => new Date(a.trip_date).getTime() - new Date(b.trip_date).getTime())
      .slice(0, 6)
      .map((t) => {
        const cap = Number(t.capacity) || 20;
        const booked = Number(t.totalPassengers || 0);
        return {
          label: `#${t.trip_id} ${(t.tour?.tour_name || "Tour").slice(0, 10)}`,
          value: booked,
          secondaryValue: Math.max(0, cap - booked),
        };
      });
  }, [manifests, todayStr]);

  return (
    <div className="space-y-6 pb-10">
      <StaffPageHeader
        eyebrow="Excursions & Tours"
        title="Activities Supervisor Dashboard"
        subtitle="Track scheduled excursion departures, passenger capacity, and trip manifests."
        onRefresh={loadData}
        autoRefreshSeconds={15}
        isRefreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <Button asChild variant="gold" size="sm" className="h-9">
            <Link href="/admin/trip-bookings">Open Trip Manifests</Link>
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} onDismiss={() => setError("")} />

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Trips Today"
          value={todaysTrips.length}
          delta="7-day trip schedule"
          icon={Compass}
          tone="navy"
          sparklineData={tripsSparkline}
          href="/admin/trip-bookings"
        />
        <StatCard
          label="Passengers Today"
          value={todayPassengers}
          delta={`${todayAdults} Adults, ${todayChildren} Children`}
          icon={Users}
          tone="blue"
          href="/admin/trip-bookings"
        />
        <StatCard
          label="Trips Needing Action"
          value={tripsNeedingAction}
          delta="Upcoming Pending departures"
          icon={AlertCircle}
          tone={tripsNeedingAction > 0 ? "amber" : "emerald"}
        />
        <StatCard
          label="Next Departure"
          value={
            nextDeparture
              ? instantToMauritiusParts(nextDeparture.start_time).timeStr
              : "None"
          }
          delta={
            nextDeparture
              ? `${nextDeparture.tour?.tour_name || "Excursion"} (${instantToMauritiusParts(nextDeparture.trip_date).dateStr})`
              : "No upcoming departures"
          }
          icon={Clock}
          tone="gold"
        />
      </div>

      {/* Month Calendar + Selected Day Manifests */}
      <SectionCard
        title="Excursion Calendar & Day Manifests"
        description="Select a date to view departures, seat capacity, and update trip status"
        icon={CalendarIcon}
        viewAllHref="/admin/trip-bookings"
        viewAllLabel="All Manifests"
        loading={loading && manifests.length === 0}
      >
        <MonthCalendar
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          dayMarkers={dayMarkers}
          detailTitle={`Departures on ${selectedDate}`}
          legendItems={[
            { label: "Pending", colorClass: "bg-amber-500" },
            { label: "In Progress", colorClass: "bg-blue-600" },
            { label: "Completed", colorClass: "bg-emerald-500" },
            { label: "Auto Closed", colorClass: "bg-purple-600" },
            { label: "Cancelled", colorClass: "bg-slate-400" },
          ]}
          detailContent={
            selectedDayTrips.length === 0 ? (
              <EmptyState
                icon={Compass}
                title="No excursions scheduled"
                description="Select a marked date on the calendar to inspect trip manifests."
              />
            ) : (
              <div className="space-y-3">
                {selectedDayTrips.map((trip) => {
                  const st = normalizeTripStatus(trip.trip_status);
                  const displaySt = getDisplayTripStatus(trip);
                  const cap = Number(trip.capacity) || 20;
                  const total = Number(trip.totalPassengers || 0);
                  const pct = cap > 0 ? Math.min(100, Math.round((total / cap) * 100)) : 0;

                  return (
                    <div
                      key={trip.trip_id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-navy-900">
                              Trip #{trip.trip_id} - {trip.tour?.tour_name || "Excursion"}
                            </span>
                            <StatusBadge status={displaySt} />
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {instantToMauritiusParts(trip.start_time).timeStr} to{" "}
                            {instantToMauritiusParts(trip.return_time).timeStr}
                          </div>
                        </div>

                        <Select
                          disabled={updatingTripId === trip.trip_id}
                          value={st}
                          onValueChange={(val) => handleUpdateTripStatus(trip.trip_id, val)}
                        >
                          <SelectTrigger className="h-8 w-32 bg-white text-xs font-semibold">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Pending">Pending</SelectItem>
                            <SelectItem value="In Progress">In Progress</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                            <SelectItem value="Cancelled">Cancelled</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold text-navy-900">
                            <Users className="h-3.5 w-3.5 text-gold-600" />
                            {total} / {cap} seats booked
                          </span>
                          <span className="text-slate-500">
                            {trip.totalAdults || 0} Adults, {trip.totalChildren || 0} Children ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-emerald-500"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          }
        />
      </SectionCard>

      {/* Secondary 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Today's Departures Timeline"
          icon={Clock}
          loading={loading && manifests.length === 0}
          className="lg:col-span-6"
        >
          <Timeline
            items={todayTimelineItems}
            emptyTitle="No departures today"
            emptyDescription="No island excursions are scheduled for today."
          />
        </SectionCard>

        <SectionCard
          title="Upcoming Trip Seat Utilization"
          description="Booked seats vs remaining capacity"
          icon={Users}
          loading={loading && manifests.length === 0}
          className="lg:col-span-6"
        >
          <StaffBarChart
            data={capacityChartData}
            primaryName="Booked Seats"
            secondaryName="Open Seats"
            barColor="#1B2A4A"
            secondaryColor="#E2E8F0"
            emptyText="No upcoming trips scheduled"
          />
        </SectionCard>
      </div>
    </div>
  );
};
