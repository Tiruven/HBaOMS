// components/admin/dashboards/MaintenanceSupervisorDashboard.tsx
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
  StaffBarChart,
  StaffDonutChart,
  EmptyState,
  useToast,
  type CalendarDayMarker,
} from "@/components/staff";
import { mauritiusToday, instantToMauritiusParts } from "@/lib/time";
import { formatDate } from "@/lib/utils";
import { Wrench, AlertTriangle, Clock, CheckCircle2, Calendar as CalendarIcon } from "lucide-react";

function normalizeMaintStatus(status?: string | null): string {
  if (status === "Open") return "Pending";
  if (status === "Resolved") return "Completed";
  return status || "Pending";
}

function getTicketAgeHours(t: any): number {
  const ref = t.date_created || t.request_date;
  if (!ref) return 0;
  const ms = Date.now() - new Date(ref).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return ms / 3_600_000;
}

function formatAgeLabel(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0h";
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function isTicketOverdue(t: any): boolean {
  const st = normalizeMaintStatus(t.request_status);
  if (st !== "Pending" && st !== "In Progress") return false;
  const ageHours = getTicketAgeHours(t);
  if (t.priority === "Urgent" && ageHours > 24) return true;
  if (t.priority === "High" && ageHours > 72) return true;
  return false;
}

export const MaintenanceSupervisorDashboard: React.FC = () => {
  const { toast } = useToast();
  const todayStr = mauritiusToday();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/operations/maintenance", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load maintenance dashboard");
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

  const handleStatusUpdate = async (maintenanceId: number, status: string) => {
    setUpdatingId(maintenanceId);
    try {
      const res = await fetch("/api/operations/maintenance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenanceId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      toast({
        variant: "success",
        description: `Ticket #${maintenanceId} updated to ${status}. Room status: ${json.roomStatus}.`,
      });
      await loadData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Update failed" });
    } finally {
      setUpdatingId(null);
    }
  };

  const requests = data?.requests || [];
  const openRequests = useMemo(
    () =>
      requests.filter((r: any) => {
        const st = normalizeMaintStatus(r.request_status);
        return st === "Pending" || st === "In Progress";
      }),
    [requests]
  );

  const highUrgentOpen = useMemo(
    () => openRequests.filter((r: any) => r.priority === "High" || r.priority === "Urgent"),
    [openRequests]
  );

  const overdueCount = useMemo(
    () => openRequests.filter((r: any) => isTicketOverdue(r)).length,
    [openRequests]
  );

  const blockedRooms = (data?.rooms || []).filter((r: any) => r.room_status === "Maintenance");

  const avgOpenAgeHours = useMemo(() => {
    if (openRequests.length === 0) return 0;
    const total = openRequests.reduce((sum: number, t: any) => sum + getTicketAgeHours(t), 0);
    return total / openRequests.length;
  }, [openRequests]);

  // Priority donut across open tickets
  const priorityDonutData = useMemo(() => {
    const counts = { Urgent: 0, High: 0, Medium: 0, Low: 0 };
    for (const r of openRequests) {
      if (r.priority in counts) {
        counts[r.priority as keyof typeof counts] += 1;
      }
    }
    return [
      { name: "Urgent", value: counts.Urgent, color: "#DC2626" },
      { name: "High", value: counts.High, color: "#F97316" },
      { name: "Medium", value: counts.Medium, color: "#2563EB" },
      { name: "Low", value: counts.Low, color: "#64748B" },
    ];
  }, [openRequests]);

  // Status bar across all tickets
  const statusBarData = useMemo(() => {
    const counts: Record<string, { value: number; color: string }> = {
      Pending: { value: 0, color: "#D97706" },
      "In Progress": { value: 0, color: "#2563EB" },
      Completed: { value: 0, color: "#10B981" },
      Cancelled: { value: 0, color: "#64748B" },
    };
    for (const r of requests) {
      const st = normalizeMaintStatus(r.request_status);
      if (counts[st]) counts[st].value += 1;
    }
    return Object.entries(counts).map(([label, meta]) => ({
      label,
      value: meta.value,
      color: meta.color,
    }));
  }, [requests]);

  // MonthCalendar dayMarkers with overdue indicator
  const dayMarkers = useMemo(() => {
    const map: Record<string, CalendarDayMarker> = {};
    for (const r of requests) {
      if (!r.request_date) continue;
      const dStr = instantToMauritiusParts(r.request_date).dateStr;
      const overdue = isTicketOverdue(r);
      const tone = overdue
        ? "red"
        : normalizeMaintStatus(r.request_status) === "Completed"
        ? "emerald"
        : "amber";

      if (!map[dStr]) {
        map[dStr] = { count: 1, dots: [tone] };
      } else {
        map[dStr].count += 1;
        if (overdue && !map[dStr].dots?.includes("red")) {
          map[dStr].dots = ["red", ...(map[dStr].dots || []).slice(0, 2)];
        } else if ((map[dStr].dots?.length || 0) < 3) {
          map[dStr].dots?.push(tone);
        }
      }
    }
    return map;
  }, [requests]);

  const selectedDayTickets = useMemo(
    () =>
      requests.filter((r: any) => {
        if (!r.request_date) return false;
        return instantToMauritiusParts(r.request_date).dateStr === selectedDate;
      }),
    [requests, selectedDate]
  );

  const oldestOpen = useMemo(
    () =>
      openRequests
        .slice()
        .sort((a: any, b: any) => getTicketAgeHours(b) - getTicketAgeHours(a))
        .slice(0, 6),
    [openRequests]
  );

  const recentlyCompleted = useMemo(
    () =>
      requests
        .filter((r: any) => normalizeMaintStatus(r.request_status) === "Completed")
        .slice(0, 6),
    [requests]
  );

  return (
    <div className="space-y-6 pb-10">
      <StaffPageHeader
        eyebrow="Facilities & Repairs"
        title="Maintenance Supervisor Dashboard"
        subtitle="Track repair priorities, overdue tickets, and maintenance-blocked rooms."
        onRefresh={loadData}
        autoRefreshSeconds={15}
        isRefreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <Button asChild variant="gold" size="sm" className="h-9">
            <Link href="/admin/maintenance">Manage Maintenance Tickets</Link>
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} onDismiss={() => setError("")} />

      {data?.blockedRoomAlerts && data.blockedRoomAlerts.length > 0 && (
        <div className="bg-red-50 border border-red-300 rounded-xl p-4 space-y-1 text-xs text-red-800">
          <div className="font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span>Guest Impact Warning ({data.blockedRoomAlerts.length} blocked room alert)</span>
          </div>
          {data.blockedRoomAlerts.map((a: any) => (
            <div key={`${a.roomId}-${a.bookingId}`} className="pl-6">
              Room #{a.roomId} is blocked while Guest <strong>{a.guestName}</strong> (Booking #{a.bookingId}) is {a.situation}.
            </div>
          ))}
        </div>
      )}

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Open Tickets"
          value={openRequests.length}
          delta="Pending or In Progress"
          icon={Wrench}
          tone="amber"
          href="/admin/maintenance"
        />
        <StatCard
          label="High / Urgent Open"
          value={highUrgentOpen.length}
          delta={overdueCount > 0 ? `${overdueCount} overdue (>24h/72h)` : "None overdue"}
          icon={AlertTriangle}
          tone={overdueCount > 0 || highUrgentOpen.length > 0 ? "red" : "emerald"}
          href="/admin/maintenance"
        />
        <StatCard
          label="Rooms Blocked"
          value={blockedRooms.length}
          delta="Set to Maintenance"
          icon={Wrench}
          tone="navy"
          href="/admin/rooms"
        />
        <StatCard
          label="Average Open Age"
          value={formatAgeLabel(avgOpenAgeHours)}
          delta={openRequests.length > 0 ? `Across ${openRequests.length} open ticket(s)` : "Queue clear"}
          icon={Clock}
          tone="blue"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Open Tickets by Priority"
          icon={AlertTriangle}
          loading={loading && !data}
          className="lg:col-span-6"
        >
          <StaffDonutChart
            data={priorityDonutData}
            centerValue={openRequests.length}
            centerLabel="Open"
            emptyText="No open tickets"
          />
        </SectionCard>

        <SectionCard
          title="Tickets by Status"
          icon={Wrench}
          loading={loading && !data}
          className="lg:col-span-6"
        >
          <StaffBarChart
            data={statusBarData}
            primaryName="Tickets"
            emptyText="No maintenance tickets logged"
          />
        </SectionCard>
      </div>

      {/* Ticket Calendar */}
      <SectionCard
        title="Ticket Calendar"
        description="Tickets by reported date (red dots mark overdue Urgent >24h or High >72h)"
        icon={CalendarIcon}
        viewAllHref="/admin/maintenance"
        viewAllLabel="All Tickets"
        loading={loading && !data}
      >
        <MonthCalendar
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          dayMarkers={dayMarkers}
          detailTitle={`Tickets Reported on ${selectedDate}`}
          legendItems={[
            { label: "Overdue Open", colorClass: "bg-red-600" },
            { label: "Open", colorClass: "bg-amber-500" },
            { label: "Completed", colorClass: "bg-emerald-500" },
          ]}
          detailContent={
            selectedDayTickets.length === 0 ? (
              <EmptyState
                icon={Wrench}
                title="No tickets on this date"
                description="Select a highlighted date on the calendar to review or update tickets."
              />
            ) : (
              <div className="space-y-3">
                {selectedDayTickets.map((t: any) => {
                  const ticketId = Number(t.maintenance_id || t.mr_id);
                  const currentStatus = normalizeMaintStatus(t.request_status);
                  const overdue = isTicketOverdue(t);

                  return (
                    <div
                      key={ticketId}
                      className={`p-3 rounded-xl border space-y-2 ${
                        overdue ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-xs text-navy-900">
                            #{ticketId} - Room #{t.room_room_id}
                          </span>
                          <StatusBadge status={t.priority} />
                          {overdue && (
                            <Badge className="bg-red-600 text-white text-[10px]">Overdue</Badge>
                          )}
                        </div>

                        <Select
                          disabled={updatingId === ticketId}
                          value={currentStatus}
                          onValueChange={(val) => handleStatusUpdate(ticketId, val)}
                        >
                          <SelectTrigger className="h-7 w-32 bg-white text-xs">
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
                      <p className="text-xs text-slate-600">{t.mr_desc}</p>
                    </div>
                  );
                })}
              </div>
            )
          }
        />
      </SectionCard>

      {/* Oldest Open & Recently Completed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Oldest Open Tickets"
          icon={Clock}
          loading={loading && !data}
          isEmpty={oldestOpen.length === 0}
          emptyTitle="No open tickets"
          emptyDescription="All maintenance requests have been resolved."
          className="lg:col-span-6"
        >
          <div className="space-y-2.5">
            {oldestOpen.map((t: any) => {
              const ticketId = Number(t.maintenance_id || t.mr_id);
              const overdue = isTicketOverdue(t);
              return (
                <div
                  key={ticketId}
                  className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-xs text-navy-900">
                        #{ticketId} - Room #{t.room_room_id}
                      </span>
                      <StatusBadge status={t.priority} />
                      {overdue && (
                        <Badge className="bg-red-600 text-white text-[10px]">Overdue</Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{t.mr_desc}</div>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600 shrink-0">
                    {formatAgeLabel(getTicketAgeHours(t))}
                  </span>
                </div>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title="Recently Completed"
          icon={CheckCircle2}
          loading={loading && !data}
          isEmpty={recentlyCompleted.length === 0}
          emptyTitle="No completed tickets yet"
          className="lg:col-span-6"
        >
          <div className="space-y-2.5">
            {recentlyCompleted.map((t: any) => {
              const ticketId = Number(t.maintenance_id || t.mr_id);
              return (
                <div
                  key={ticketId}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-navy-900">
                      #{ticketId} - Room #{t.room_room_id}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{t.mr_desc}</div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    <StatusBadge status="Completed" />
                    <div className="text-[10px] text-slate-400">
                      {formatDate(t.date_updated || t.request_date)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};
