// components/admin/dashboards/ReceptionistDashboard.tsx
"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  StaffPageHeader,
  StatCard,
  SectionCard,
  StatusBadge,
  ErrorBanner,
  CalendarStrip,
  Timeline,
  StaffDonutChart,
  useToast,
  type CalendarStripDayMetric,
  type TimelineItem,
} from "@/components/staff";
import {
  mauritiusToday,
  addDaysToMauritiusDate,
  instantToMauritiusParts,
} from "@/lib/time";
import type { RoomReadinessResult, BlockedRoomGuestAlert } from "@/lib/roomReadiness";
import {
  LogIn,
  LogOut,
  Users,
  BedDouble,
  AlertTriangle,
  CalendarCheck,
  UserX,
} from "lucide-react";

interface ReceptionDashboardResponse {
  metrics: {
    todaysArrivals: number;
    todaysDepartures: number;
    currentGuests: number;
    availableRooms: number;
    cleaningRooms: number;
    maintenanceRooms: number;
    bookingStatusCounts: Record<string, number>;
  };
  blockedRoomAlerts: BlockedRoomGuestAlert[];
  rooms: any[];
  stays: any[];
  readinessByRoomId: Record<number, RoomReadinessResult>;
}

const ROOM_STATUS_FILTERS = ["All", "Available", "Occupied", "Cleaning", "Maintenance"] as const;

export const ReceptionistDashboard: React.FC = () => {
  const { toast } = useToast();
  const todayStr = mauritiusToday();

  const [data, setData] = useState<ReceptionDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(todayStr);
  const [roomFilter, setRoomFilter] = useState<string>("All");
  const [actionBusy, setActionBusy] = useState(false);

  // Check-in readiness warning modal
  const [pendingCheckInStay, setPendingCheckInStay] = useState<any | null>(null);
  const [checkInWarning, setCheckInWarning] = useState<{
    derivedStatus: string;
    warnings: string[];
    note: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/operations/reception", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load reception dashboard");
      setData(json);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err.message || "Error loading reception data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStayAction = async (
    action: "check_in" | "check_out" | "no_show",
    stay: any,
    confirmNotReady = false
  ) => {
    setActionBusy(true);
    try {
      const res = await fetch("/api/operations/reception", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          bookingId: stay.booking_booking_id,
          roomId: stay.room_room_id,
          confirmNotReady,
        }),
      });
      const json = await res.json();

      if (json.requiresConfirmation) {
        setPendingCheckInStay(stay);
        setCheckInWarning({
          derivedStatus: json.derivedStatus || "Not Ready",
          warnings: json.warnings || [],
          note: json.note || "",
        });
        return;
      }

      if (!res.ok) throw new Error(json.error || `Failed to run ${action}`);

      setPendingCheckInStay(null);
      setCheckInWarning(null);
      toast({
        variant: "success",
        description: json.message || "Front desk action completed.",
      });
      await loadData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Action failed" });
    } finally {
      setActionBusy(false);
    }
  };

  const stays = data?.stays || [];
  const rooms = data?.rooms || [];
  const readinessByRoomId = data?.readinessByRoomId || {};
  const metrics = data?.metrics;

  const activeStays = useMemo(
    () =>
      stays.filter((s) => {
        const bStatus = s.booking?.booking_status;
        return bStatus !== "Cancelled" && bStatus !== "No Show";
      }),
    [stays]
  );

  // 7-day arrivals & departures calendar metrics + sparklines
  const { dayMetrics, arrivalsSparkline, departuresSparkline } = useMemo(() => {
    const map: Record<string, CalendarStripDayMetric> = {};
    const arrSpark: { value: number }[] = [];
    const depSpark: { value: number }[] = [];

    for (let i = 0; i < 7; i++) {
      const d = addDaysToMauritiusDate(todayStr, i);
      let arr = 0;
      let dep = 0;
      for (const s of activeStays) {
        const inDate = s.check_in_date ? instantToMauritiusParts(s.check_in_date).dateStr : "";
        const outDate = s.check_out_date ? instantToMauritiusParts(s.check_out_date).dateStr : "";
        if (inDate === d) arr++;
        if (outDate === d) dep++;
      }
      map[d] = {
        primary: arr,
        secondary: dep,
        primaryLabel: "in",
        secondaryLabel: "out",
      };
      arrSpark.push({ value: arr });
      depSpark.push({ value: dep });
    }

    return { dayMetrics: map, arrivalsSparkline: arrSpark, departuresSparkline: depSpark };
  }, [activeStays, todayStr]);

  // Arrivals today done vs remaining + non-ready rooms for today's arrivals
  const todaysArrivalsList = useMemo(
    () =>
      activeStays.filter((s) => {
        const inDate = s.check_in_date ? instantToMauritiusParts(s.check_in_date).dateStr : "";
        return inDate === todayStr;
      }),
    [activeStays, todayStr]
  );

  const arrivalsDoneToday = todaysArrivalsList.filter((s) => s.status === "Checked In" || s.status === "Checked Out").length;
  const arrivalsRemainingToday = todaysArrivalsList.filter((s) => !s.status || s.status === "Scheduled").length;
  const nonReadyArrivalsToday = todaysArrivalsList.filter((s) => {
    if (s.status && s.status !== "Scheduled") return false;
    const rd = readinessByRoomId[s.room_room_id];
    return rd && rd.derivedStatus !== "Available";
  }).length;

  const todaysDeparturesList = useMemo(
    () =>
      activeStays.filter((s) => {
        const outDate = s.check_out_date ? instantToMauritiusParts(s.check_out_date).dateStr : "";
        return outDate === todayStr;
      }),
    [activeStays, todayStr]
  );

  const departuresDoneToday = todaysDeparturesList.filter(
    (s) => s.status === "Checked Out" || s.status === "Auto Checked Out"
  ).length;

  const totalRoomsCount = rooms.length;
  const occupancyPct =
    totalRoomsCount > 0 ? Math.round(((metrics?.currentGuests ?? 0) / totalRoomsCount) * 100) : 0;

  // Timeline items for selectedDate (or today + next 6 days when selectedDate === null)
  const timelineItems: TimelineItem[] = useMemo(() => {
    const windowDays = selectedDate
      ? [selectedDate]
      : Array.from({ length: 7 }, (_, i) => addDaysToMauritiusDate(todayStr, i));

    const events: { sortKey: string; item: TimelineItem }[] = [];

    for (const s of activeStays) {
      const inParts = s.check_in_date ? instantToMauritiusParts(s.check_in_date) : null;
      const outParts = s.check_out_date ? instantToMauritiusParts(s.check_out_date) : null;
      const guestName = s.booking?.customer
        ? `${s.booking.customer.cust_fname} ${s.booking.customer.cust_lname}`
        : "Guest";
      const roomReadiness = readinessByRoomId[s.room_room_id];
      const stayStatus = s.status || "Scheduled";

      if (inParts && windowDays.includes(inParts.dateStr)) {
        const notReady = stayStatus === "Scheduled" && roomReadiness && roomReadiness.derivedStatus !== "Available";
        events.push({
          sortKey: `${inParts.dateStr}-${inParts.timeStr}-in-${s.room_room_id}`,
          item: {
            id: `in-${s.room_room_id}-${s.booking_booking_id}`,
            timeLabel: selectedDate ? inParts.timeStr : `${inParts.dateStr.slice(5)} ${inParts.timeStr}`,
            title: `Arrival: Room #${s.room_room_id} - ${guestName}`,
            subtitle: `Booking #${s.booking_booking_id} (${s.booking?.booking_type || "RO"})${
              notReady ? ` | Room is ${roomReadiness.derivedStatus}` : ""
            }`,
            status: stayStatus,
            dotTone: notReady ? "red" : "blue",
            badge: notReady ? (
              <Badge className="bg-red-100 text-red-700 border-red-200 text-[10px]" variant="outline">
                Not Ready ({roomReadiness.derivedStatus})
              </Badge>
            ) : undefined,
            action:
              stayStatus === "Scheduled" ? (
                <Button
                  size="sm"
                  variant="gold"
                  disabled={actionBusy}
                  onClick={() => handleStayAction("check_in", s)}
                  className="h-7 text-xs"
                >
                  Check In
                </Button>
              ) : undefined,
          },
        });
      }

      if (outParts && windowDays.includes(outParts.dateStr)) {
        events.push({
          sortKey: `${outParts.dateStr}-${outParts.timeStr}-out-${s.room_room_id}`,
          item: {
            id: `out-${s.room_room_id}-${s.booking_booking_id}`,
            timeLabel: selectedDate ? outParts.timeStr : `${outParts.dateStr.slice(5)} ${outParts.timeStr}`,
            title: `Departure: Room #${s.room_room_id} - ${guestName}`,
            subtitle: `Booking #${s.booking_booking_id}`,
            status: stayStatus,
            dotTone: stayStatus === "Checked In" ? "amber" : "slate",
            action:
              stayStatus === "Checked In" ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionBusy}
                  onClick={() => handleStayAction("check_out", s)}
                  className="h-7 text-xs border-amber-500 text-amber-700 hover:bg-amber-50"
                >
                  Check Out
                </Button>
              ) : undefined,
          },
        });
      }
    }

    return events.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).map((e) => e.item);
  }, [activeStays, selectedDate, todayStr, readinessByRoomId, actionBusy]);

  // No-show risk: Confirmed bookings scheduled for today or earlier still Scheduled
  const noShowRisks = useMemo(
    () =>
      activeStays.filter((s) => {
        if (s.booking?.booking_status !== "Confirmed") return false;
        if (s.status && s.status !== "Scheduled") return false;
        const inDate = s.check_in_date ? instantToMauritiusParts(s.check_in_date).dateStr : "";
        return Boolean(inDate && inDate <= todayStr);
      }),
    [activeStays, todayStr]
  );

  const filteredRooms = useMemo(() => {
    if (roomFilter === "All") return rooms;
    return rooms.filter((r) => readinessByRoomId[r.room_id]?.derivedStatus === roomFilter);
  }, [rooms, roomFilter, readinessByRoomId]);

  const donutData = [
    { name: "Available", value: metrics?.availableRooms ?? 0, color: "#10B981" },
    { name: "Occupied", value: metrics?.currentGuests ?? 0, color: "#2563EB" },
    { name: "Cleaning", value: metrics?.cleaningRooms ?? 0, color: "#D97706" },
    { name: "Maintenance", value: metrics?.maintenanceRooms ?? 0, color: "#DC2626" },
  ];

  return (
    <div className="space-y-6 pb-10">
      <StaffPageHeader
        eyebrow="Front Desk Operations"
        title="Receptionist Dashboard"
        subtitle="Live arrivals, departures, room readiness checks, and No Show risk monitoring."
        onRefresh={loadData}
        autoRefreshSeconds={15}
        isRefreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <Button asChild variant="gold" size="sm" className="h-9">
            <Link href="/admin/check-in-out">Manage Check-In / Out</Link>
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} onDismiss={() => setError("")} />

      {/* Urgent Alert for Maintenance Blocked Rooms with Checked-In or Arriving Guests */}
      {data?.blockedRoomAlerts && data.blockedRoomAlerts.length > 0 && (
        <div className="bg-red-50 border-2 border-red-300 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
            <span>Reception Alert: Maintenance-Blocked Room Has Active or Arriving Guest</span>
          </div>
          <div className="space-y-1 pl-7">
            {data.blockedRoomAlerts.map((alert) => (
              <div key={`${alert.roomId}-${alert.bookingId}`} className="text-xs text-red-700">
                <strong>Room #{alert.roomId} ({alert.roomDesc})</strong> is in Maintenance while guest{" "}
                <strong>{alert.guestName}</strong> (Booking #{alert.bookingId}) is{" "}
                <Badge className="bg-red-600 text-white text-[10px] ml-1">{alert.situation}</Badge>
                {alert.ticketDescriptions.length > 0 && (
                  <span className="ml-2 text-red-600">Issue: {alert.ticketDescriptions.join("; ")}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Arrivals Today"
          value={todaysArrivalsList.length}
          delta={`${arrivalsDoneToday} checked in, ${arrivalsRemainingToday} remaining`}
          icon={LogIn}
          tone="blue"
          sparklineData={arrivalsSparkline}
          href="/admin/check-in-out"
        />
        <StatCard
          label="Departures Today"
          value={todaysDeparturesList.length}
          delta={`${departuresDoneToday} completed`}
          icon={LogOut}
          tone="amber"
          sparklineData={departuresSparkline}
          href="/admin/check-in-out"
        />
        <StatCard
          label="In-House Guests"
          value={metrics?.currentGuests ?? 0}
          delta={`${occupancyPct}% of ${totalRoomsCount} rooms occupied`}
          icon={Users}
          tone="emerald"
          href="/admin/bookings"
        />
        <StatCard
          label="Non-Ready Arrival Rooms"
          value={nonReadyArrivalsToday}
          delta={nonReadyArrivalsToday > 0 ? "Action needed before check-in" : "All arrival rooms ready"}
          icon={AlertTriangle}
          tone={nonReadyArrivalsToday > 0 ? "red" : "emerald"}
        />
      </div>

      {/* 7-Day Arrivals & Departures Strip */}
      <CalendarStrip
        days={7}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        dayMetrics={dayMetrics}
        legend={{ primaryLabel: "Arrivals", secondaryLabel: "Departures" }}
      />

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title={selectedDate ? `Schedule for ${selectedDate}` : "Next 7 Days Arrivals & Departures"}
          icon={CalendarCheck}
          viewAllHref="/admin/check-in-out"
          viewAllLabel="All Stays"
          loading={loading && !data}
          className="lg:col-span-7"
        >
          <Timeline
            items={timelineItems}
            emptyTitle="No arrivals or departures"
            emptyDescription="No active stays are scheduled for the selected date."
          />
        </SectionCard>

        <SectionCard
          title="Room Operational Status"
          description="Live derived readiness across physical rooms"
          icon={BedDouble}
          viewAllHref="/admin/rooms"
          viewAllLabel="Room Grid"
          loading={loading && !data}
          className="lg:col-span-5"
        >
          <StaffDonutChart
            data={donutData}
            centerValue={totalRoomsCount}
            centerLabel="Total Rooms"
          />
        </SectionCard>
      </div>

      {/* Secondary Grid: No Show Risk + Live Room Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Unconfirmed / No-Show Risk"
          description="Confirmed arrivals due today or earlier still awaiting check-in"
          icon={UserX}
          badge={
            <Badge variant="outline" className="text-[11px] font-bold">
              {noShowRisks.length}
            </Badge>
          }
          loading={loading && !data}
          isEmpty={noShowRisks.length === 0}
          emptyTitle="No overdue arrivals"
          emptyDescription="All scheduled guests due today or earlier have checked in."
          className="lg:col-span-5"
        >
          <div className="space-y-2.5">
            {noShowRisks.slice(0, 6).map((s) => {
              const guestName = s.booking?.customer
                ? `${s.booking.customer.cust_fname} ${s.booking.customer.cust_lname}`
                : "Guest";
              const inDate = s.check_in_date ? instantToMauritiusParts(s.check_in_date).dateStr : "";
              return (
                <div
                  key={`${s.room_room_id}-${s.booking_booking_id}`}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-navy-900 truncate">
                      Room #{s.room_room_id} - {guestName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Booking #{s.booking_booking_id} | Scheduled {inDate}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy}
                    onClick={() => handleStayAction("no_show", s)}
                    className="h-7 text-xs shrink-0"
                  >
                    Mark No Show
                  </Button>
                </div>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title="Live Room Readiness"
          icon={BedDouble}
          loading={loading && !data}
          isEmpty={filteredRooms.length === 0}
          emptyTitle="No rooms in this status"
          className="lg:col-span-7"
          headerAction={
            <div className="flex flex-wrap gap-1">
              {ROOM_STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setRoomFilter(st)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    roomFilter === st
                      ? "bg-navy-900 text-white border-navy-900"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredRooms.slice(0, 12).map((room) => {
              const readiness = readinessByRoomId[room.room_id];
              const readyTime = readiness?.expectedReadyAt
                ? instantToMauritiusParts(readiness.expectedReadyAt).timeStr
                : null;
              return (
                <div
                  key={room.room_id}
                  className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-navy-900 truncate">
                      Room #{room.room_id} - {room.room_type?.type || "Room"}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{room.room_desc}</div>
                    {readiness?.derivedStatus === "Cleaning" && (
                      <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                        {readyTime
                          ? `Ready at ${readyTime} (${readiness.remainingMinutes}m left)`
                          : "Held by HK request"}
                      </div>
                    )}
                  </div>
                  <StatusBadge status={readiness?.derivedStatus || room.room_status} />
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>

      {/* Check-in Readiness Warning Modal */}
      <Dialog
        open={Boolean(pendingCheckInStay && checkInWarning)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingCheckInStay(null);
            setCheckInWarning(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
              Room #{pendingCheckInStay?.room_room_id} Not Ready ({checkInWarning?.derivedStatus})
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-slate-700">
            <p>Checking in this guest now triggers an operational warning:</p>
            <ul className="list-disc pl-5 space-y-1 text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {(checkInWarning?.warnings || []).map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
            {checkInWarning?.note && (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                Note: {checkInWarning.note}
              </p>
            )}
          </div>
          <DialogFooter className="pt-3">
            <Button
              variant="outline"
              onClick={() => {
                setPendingCheckInStay(null);
                setCheckInWarning(null);
              }}
            >
              Cancel Check-In
            </Button>
            <Button
              variant="gold"
              disabled={actionBusy}
              onClick={() => pendingCheckInStay && handleStayAction("check_in", pendingCheckInStay, true)}
            >
              {actionBusy ? "Checking In..." : "Confirm Check In Anyway"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
