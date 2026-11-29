// components/admin/dashboards/HousekeepingSupervisorDashboard.tsx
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
  CalendarStrip,
  StaffBarChart,
  useToast,
  type CalendarStripDayMetric,
} from "@/components/staff";
import {
  mauritiusToday,
  addDaysToMauritiusDate,
  instantToMauritiusParts,
} from "@/lib/time";
import { Sparkles, Clock, ClipboardList, LogOut, CheckCircle2 } from "lucide-react";

function formatOpenAge(isoDate?: string | null): string {
  if (!isoDate) return "";
  const ms = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "Just now";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `Open ${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `Open ${hrs}h ${remMins}m` : `Open ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Open ${days}d ${hrs % 24}h`;
}

export const HousekeepingSupervisorDashboard: React.FC = () => {
  const { toast } = useToast();
  const todayStr = mauritiusToday();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [forecastDay, setForecastDay] = useState<string | null>(todayStr);
  const [updatingHkId, setUpdatingHkId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/operations/housekeeping", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load housekeeping dashboard");
      setData(json);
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

  const handleRequestStatusChange = async (hkReqId: number, status: string) => {
    setUpdatingHkId(hkReqId);
    try {
      const res = await fetch("/api/operations/housekeeping", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hkReqId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update request status");
      toast({
        variant: "success",
        description: `Request #${hkReqId} updated to ${status}.`,
      });
      await loadData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Update failed" });
    } finally {
      setUpdatingHkId(null);
    }
  };

  const cleaningRooms = data?.cleaningRooms || [];
  const todaysCheckouts = data?.todaysCheckouts || [];
  const openRequests = useMemo(
    () =>
      (data?.requests || []).filter(
        (r: any) => r.request_status === "Pending" || r.request_status === "In Progress"
      ),
    [data]
  );

  // Ready in next 15 mins (timer active, <= 15 mins left, and no open hold request)
  const readySoonCount = useMemo(
    () =>
      cleaningRooms.filter(
        ({ readiness }: any) =>
          readiness &&
          readiness.openHousekeepingCount === 0 &&
          readiness.remainingMinutes > 0 &&
          readiness.remainingMinutes <= 15
      ).length,
    [cleaningRooms]
  );

  // Sorted turnaround board: timer-only soonest first, held rooms last
  const sortedCleaningRooms = useMemo(() => {
    return cleaningRooms.slice().sort((a: any, b: any) => {
      const aHeld = (a.readiness?.openHousekeepingCount || 0) > 0 ? 1 : 0;
      const bHeld = (b.readiness?.openHousekeepingCount || 0) > 0 ? 1 : 0;
      if (aHeld !== bHeld) return aHeld - bHeld;
      return (a.readiness?.remainingMinutes ?? 999) - (b.readiness?.remainingMinutes ?? 999);
    });
  }, [cleaningRooms]);

  // 3-day check-out forecast strip metrics
  const forecastDayMetrics = useMemo(() => {
    const byDay = data?.upcomingCheckoutsByDay || {};
    const map: Record<string, CalendarStripDayMetric> = {};
    for (let i = 0; i < 3; i++) {
      const d = addDaysToMauritiusDate(todayStr, i);
      map[d] = {
        primary: Number(byDay[d] ?? (i === 0 ? todaysCheckouts.length : 0)),
        primaryLabel: "check-outs",
      };
    }
    return map;
  }, [data, todayStr, todaysCheckouts.length]);

  const checkoutsByHourData = useMemo(() => {
    const arr = data?.checkoutsByHour || [];
    return arr.map((item: { hour: string; count: number }) => ({
      label: item.hour,
      value: item.count,
    }));
  }, [data]);

  return (
    <div className="space-y-6 pb-10">
      <StaffPageHeader
        eyebrow="Housekeeping Operations"
        title="Housekeeping Supervisor Dashboard"
        subtitle="Live room turnaround countdowns, hourly check-out workload, and hold requests."
        onRefresh={loadData}
        autoRefreshSeconds={15}
        isRefreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <Button asChild variant="gold" size="sm" className="h-9">
            <Link href="/admin/housekeeping">Manage Cleaning & Requests</Link>
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} onDismiss={() => setError("")} />

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Rooms in Cleaning"
          value={cleaningRooms.length}
          delta="Active turnaround queue"
          icon={Sparkles}
          tone="amber"
          href="/admin/housekeeping"
        />
        <StatCard
          label="Ready in Next 15 Min"
          value={readySoonCount}
          delta="Timer finishing soon"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Today's Check-Outs"
          value={todaysCheckouts.length}
          delta="Completed / auto check-outs"
          icon={LogOut}
          tone="blue"
          href="/admin/housekeeping"
        />
        <StatCard
          label="Open Hold Requests"
          value={openRequests.length}
          delta="Special / extra cleaning"
          icon={ClipboardList}
          tone={openRequests.length > 0 ? "red" : "navy"}
          href="/admin/housekeeping"
        />
      </div>

      {/* Live Turnaround Board */}
      <SectionCard
        title="Live Turnaround Board"
        description="Sorted by soonest expected ready time"
        icon={Sparkles}
        viewAllHref="/admin/housekeeping"
        viewAllLabel="Full Turnaround View"
        loading={loading && !data}
        isEmpty={sortedCleaningRooms.length === 0}
        emptyTitle="No rooms currently in cleaning"
        emptyDescription="All eligible rooms have completed cleaning timers and have no open holds."
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-live="polite">
          {sortedCleaningRooms.map(({ room, readiness }: any) => {
            const totalMin = Math.max(1, Number(readiness?.cleaningMinutes) || 45);
            const remaining = Math.max(0, Number(readiness?.remainingMinutes) || 0);
            const elapsedPct = Math.min(100, Math.max(0, Math.round(((totalMin - remaining) / totalMin) * 100)));
            const readyTime = readiness?.expectedReadyAt
              ? instantToMauritiusParts(readiness.expectedReadyAt).timeStr
              : null;
            const held = (readiness?.openHousekeepingCount || 0) > 0;

            return (
              <div
                key={room.room_id}
                className={`p-4 rounded-xl border space-y-2.5 ${
                  held ? "border-red-200 bg-red-50/40" : "border-amber-200 bg-amber-50/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-navy-900">
                      Room #{room.room_id} ({room.room_type?.type || "Room"})
                    </div>
                    <div className="text-[11px] text-slate-500">{room.room_desc}</div>
                  </div>
                  <StatusBadge status={readiness?.housekeepingStatus || "Cleaning"} />
                </div>

                {!held && readyTime ? (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-medium text-amber-900">
                      <span>Ready at {readyTime} (MUT)</span>
                      <span className="font-bold">{remaining} min left</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-amber-200/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${elapsedPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-red-700 flex items-center gap-1.5 pt-1">
                    <Clock className="h-3.5 w-3.5" />
                    Held by {readiness?.openHousekeepingCount || 1} open request(s)
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* 2-Column Grid: Check-out Forecast + Open Hold Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Check-Out Forecast"
          description="Next 3 days departures & today's hourly distribution"
          icon={LogOut}
          loading={loading && !data}
          className="lg:col-span-6"
        >
          <div className="space-y-4">
            <CalendarStrip
              days={3}
              selectedDate={forecastDay}
              onSelectDate={setForecastDay}
              allowClear={false}
              allowNavigate={false}
              dayMetrics={forecastDayMetrics}
              className="border-slate-100 shadow-none p-2.5"
            />

            <StaffBarChart
              data={checkoutsByHourData}
              height={190}
              primaryName="Check-Outs"
              barColor="#2563EB"
              emptyText="No check-outs scheduled for today's hours"
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Open Hold Requests"
          description="Rooms held in Cleaning beyond routine timers"
          icon={ClipboardList}
          viewAllHref="/admin/housekeeping"
          viewAllLabel="All Requests"
          loading={loading && !data}
          isEmpty={openRequests.length === 0}
          emptyTitle="No open hold requests"
          emptyDescription="No rooms are currently held by special or extra cleaning requests."
          className="lg:col-span-6"
        >
          <div className="space-y-3">
            {openRequests.slice(0, 8).map((req: any) => (
              <div
                key={req.hk_req_id}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-navy-900">
                      Room #{req.room_room_id}
                    </span>
                    <Badge variant="outline" className="text-[10px] font-semibold">
                      {req.request_type}
                    </Badge>
                    <span className="text-[11px] font-mono text-amber-700 font-semibold">
                      {formatOpenAge(req.created_at)}
                    </span>
                  </div>
                  {req.description && (
                    <p className="text-xs text-slate-500 truncate">{req.description}</p>
                  )}
                </div>

                <Select
                  disabled={updatingHkId === req.hk_req_id}
                  value={req.request_status}
                  onValueChange={(val) => handleRequestStatusChange(req.hk_req_id, val)}
                >
                  <SelectTrigger className="h-8 w-32 bg-white text-xs shrink-0">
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
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
