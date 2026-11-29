// components/admin/dashboards/ServiceSupervisorDashboard.tsx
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
  Timeline,
  StaffBarChart,
  useToast,
  type CalendarStripDayMetric,
  type TimelineItem,
} from "@/components/staff";
import { formatDate } from "@/lib/utils";
import {
  mauritiusToday,
  addDaysToMauritiusDate,
  instantToMauritiusParts,
} from "@/lib/time";
import { ConciergeBell, Utensils, Clock, Activity, CheckCircle2 } from "lucide-react";

export const ServiceSupervisorDashboard: React.FC = () => {
  const { toast } = useToast();
  const todayStr = mauritiusToday();
  const tomorrowStr = addDaysToMauritiusDate(todayStr, 1);

  const [serviceBookings, setServiceBookings] = useState<any[]>([]);
  const [mealPlanRooms, setMealPlanRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(todayStr);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/operations/services", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load service data");
      setServiceBookings(json.serviceBookings || []);
      setMealPlanRooms(json.mealPlanRooms || []);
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

  const handleStatusChange = async (sbId: number, status: string) => {
    setUpdatingId(sbId);
    try {
      const res = await fetch("/api/operations/services", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sbId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update status");
      toast({ variant: "success", description: `Service #${sbId} updated to ${status}.` });
      await loadData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Update failed" });
    } finally {
      setUpdatingId(null);
    }
  };

  const pendingCount = serviceBookings.filter((s) => s.sb_status === "Pending").length;
  const inProgressCount = serviceBookings.filter((s) => s.sb_status === "In Progress").length;
  const completedTodayCount = serviceBookings.filter((s) => {
    if (s.sb_status !== "Completed") return false;
    const dStr = s.service_date ? instantToMauritiusParts(s.service_date).dateStr : "";
    return dStr === todayStr;
  }).length;

  // 7-day strip metrics & sparkline
  const { dayMetrics, weekSparkline, weekWindowDates } = useMemo(() => {
    const map: Record<string, CalendarStripDayMetric> = {};
    const spark: { value: number }[] = [];
    const dates: string[] = [];

    for (let i = 0; i < 7; i++) {
      const d = addDaysToMauritiusDate(todayStr, i);
      dates.push(d);
      const dayItems = serviceBookings.filter((sb) => {
        const dStr = sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : "";
        return dStr === d && sb.sb_status !== "Cancelled";
      });
      const pendingOrActive = dayItems.filter(
        (sb) => sb.sb_status === "Pending" || sb.sb_status === "In Progress"
      ).length;
      map[d] = {
        primary: dayItems.length,
        secondary: pendingOrActive > 0 ? pendingOrActive : undefined,
        primaryLabel: "orders",
        secondaryLabel: pendingOrActive > 0 ? "open" : undefined,
      };
      spark.push({ value: dayItems.length });
    }

    return { dayMetrics: map, weekSparkline: spark, weekWindowDates: dates };
  }, [serviceBookings, todayStr]);

  // Meal plan tonight & tomorrow planning
  const mealStats = useMemo(() => {
    let hbToday = 0;
    let fbToday = 0;
    let adultsToday = 0;
    let childrenToday = 0;
    let hbTomorrow = 0;
    let fbTomorrow = 0;

    for (const m of mealPlanRooms) {
      const inStr = m.checkInDate ? instantToMauritiusParts(m.checkInDate).dateStr : "";
      const outStr = m.checkOutDate ? instantToMauritiusParts(m.checkOutDate).dateStr : "";
      const activeTonight = m.stayStatus === "Checked In" || (inStr <= todayStr && outStr > todayStr);
      const activeTomorrow = inStr <= tomorrowStr && outStr > tomorrowStr;

      if (activeTonight) {
        if (m.boardType === "HB") hbToday++;
        else if (m.boardType === "FB") fbToday++;
        adultsToday += Number(m.numAdults || 0);
        childrenToday += Number(m.numChildren || 0);
      }
      if (activeTomorrow) {
        if (m.boardType === "HB") hbTomorrow++;
        else if (m.boardType === "FB") fbTomorrow++;
      }
    }

    return {
      hbToday,
      fbToday,
      totalTonight: hbToday + fbToday,
      totalGuestsTonight: adultsToday + childrenToday,
      adultsToday,
      childrenToday,
      hbTomorrow,
      fbTomorrow,
    };
  }, [mealPlanRooms, todayStr, tomorrowStr]);

  // Timeline items for selected day (or upcoming 7 days)
  const timelineItems: TimelineItem[] = useMemo(() => {
    const allowedDates = selectedDate ? [selectedDate] : weekWindowDates;
    return serviceBookings
      .filter((sb) => {
        const dStr = sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : "";
        return allowedDates.includes(dStr);
      })
      .sort((a, b) => new Date(a.time_in).getTime() - new Date(b.time_in).getTime())
      .map((sb) => {
        const dStr = sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : "";
        const timeInStr = instantToMauritiusParts(sb.time_in).timeStr;
        const timeOutStr = instantToMauritiusParts(sb.time_out).timeStr;
        const guestName = sb.booking?.customer
          ? `${sb.booking.customer.cust_fname} ${sb.booking.customer.cust_lname}`
          : "Guest";

        return {
          id: sb.sb_id,
          timeLabel: selectedDate ? timeInStr : `${dStr.slice(5)} ${timeInStr}`,
          title: `${sb.service?.service_name || "Service"} (#${sb.sb_id})`,
          subtitle: `Booking #${sb.booking_booking_id} (${guestName}) | ${sb.num_person} guest(s) | ${timeInStr} - ${timeOutStr}`,
          status: sb.sb_status,
          action: (
            <Select
              disabled={updatingId === sb.sb_id}
              value={sb.sb_status}
              onValueChange={(val) => handleStatusChange(sb.sb_id, val)}
            >
              <SelectTrigger className="h-7 w-32 text-xs bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="In Progress">In Progress</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          ),
        };
      });
  }, [serviceBookings, selectedDate, weekWindowDates, updatingId]);

  // Bar chart: service counts by service name across the 7-day window
  const servicesByTypeChart = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const sb of serviceBookings) {
      if (sb.sb_status === "Cancelled") continue;
      const dStr = sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : "";
      if (!weekWindowDates.includes(dStr)) continue;
      const name = sb.service?.service_name || "Other Service";
      counts[name] = (counts[name] || 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value]) => ({ label, value }));
  }, [serviceBookings, weekWindowDates]);

  return (
    <div className="space-y-6 pb-10">
      <StaffPageHeader
        eyebrow="Hospitality & Dining Operations"
        title="Service Supervisor Dashboard"
        subtitle="Track service deliveries by time slot, weekly demand, and Half Board / Full Board kitchen headcounts."
        onRefresh={loadData}
        autoRefreshSeconds={15}
        isRefreshing={loading}
        lastUpdated={lastUpdated}
        actions={
          <Button asChild variant="gold" size="sm" className="h-9">
            <Link href="/admin/service-bookings">Full Service Queue</Link>
          </Button>
        }
      />

      <ErrorBanner message={error} onRetry={loadData} onDismiss={() => setError("")} />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Pending Services"
          value={pendingCount}
          delta="Awaiting start"
          icon={Clock}
          tone="amber"
          href="/admin/service-bookings"
        />
        <StatCard
          label="In Progress"
          value={inProgressCount}
          delta="Currently active"
          icon={Activity}
          tone="blue"
          href="/admin/service-bookings"
        />
        <StatCard
          label="Completed Today"
          value={completedTodayCount}
          delta="7-day order volume"
          icon={CheckCircle2}
          tone="emerald"
          sparklineData={weekSparkline}
        />
        <StatCard
          label="Meal Plan Rooms Tonight"
          value={mealStats.totalTonight}
          delta={`${mealStats.hbToday} HB / ${mealStats.fbToday} FB (${mealStats.totalGuestsTonight} guests)`}
          icon={Utensils}
          tone="gold"
          href="/admin/service-bookings"
        />
      </div>

      {/* 7-Day Service Calendar Strip */}
      <CalendarStrip
        days={7}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        dayMetrics={dayMetrics}
        legend={{ primaryLabel: "Total Orders", secondaryLabel: "Open" }}
      />

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title={selectedDate ? `Service Schedule (${selectedDate})` : "7-Day Service Schedule"}
          icon={ConciergeBell}
          viewAllHref="/admin/service-bookings"
          viewAllLabel="All Orders"
          loading={loading && serviceBookings.length === 0}
          className="lg:col-span-7"
        >
          <Timeline
            items={timelineItems}
            emptyTitle="No service bookings scheduled"
            emptyDescription="No spa, dining, or hotel service orders match the selected day."
          />
        </SectionCard>

        <SectionCard
          title="Services This Week"
          description="Booking count by service (7-day window)"
          icon={ConciergeBell}
          loading={loading && serviceBookings.length === 0}
          className="lg:col-span-5"
        >
          <StaffBarChart
            data={servicesByTypeChart}
            layout="vertical"
            primaryName="Bookings"
            barColor="#1B2A4A"
            emptyText="No service orders in this 7-day window"
          />
        </SectionCard>
      </div>

      {/* Meal Plan Kitchen Planning */}
      <SectionCard
        title="Half Board (HB) & Full Board (FB) Meal Planning"
        description="Kitchen occupancy & board headcounts without guest PII"
        icon={Utensils}
        viewAllHref="/admin/service-bookings"
        viewAllLabel="Meal Plan List"
        loading={loading && mealPlanRooms.length === 0}
        isEmpty={mealPlanRooms.length === 0}
        emptyTitle="No HB or FB stays active"
        emptyDescription="No active or upcoming Half Board or Full Board reservations found."
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tonight Headcount</div>
            <div className="text-lg font-extrabold text-navy-900 mt-0.5">
              {mealStats.totalGuestsTonight} Guests
            </div>
            <div className="text-xs text-slate-500">
              {mealStats.adultsToday} Adults, {mealStats.childrenToday} Children
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tonight Split</div>
            <div className="text-lg font-extrabold text-navy-900 mt-0.5">
              {mealStats.hbToday} HB / {mealStats.fbToday} FB
            </div>
            <div className="text-xs text-slate-500">{mealStats.totalTonight} rooms total</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tomorrow Forecast</div>
            <div className="text-lg font-extrabold text-navy-900 mt-0.5">
              {mealStats.hbTomorrow} HB / {mealStats.fbTomorrow} FB
            </div>
            <div className="text-xs text-slate-500">
              {mealStats.hbTomorrow + mealStats.fbTomorrow} rooms expected
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase font-bold border-b">
              <tr>
                <th className="px-3 py-2">Room</th>
                <th className="px-3 py-2">Meal Plan</th>
                <th className="px-3 py-2">Guests</th>
                <th className="px-3 py-2">Stay Window</th>
                <th className="px-3 py-2">Stay Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {mealPlanRooms.slice(0, 8).map((m) => (
                <tr key={`${m.roomId}-${m.bookingId}`}>
                  <td className="px-3 py-2 font-bold text-navy-900">
                    Room #{m.roomId} ({m.roomType})
                  </td>
                  <td className="px-3 py-2">
                    <Badge className={m.boardType === "FB" ? "bg-[#A37836] text-white" : "bg-navy-900 text-white"}>
                      {m.boardType === "FB" ? "Full Board (FB)" : "Half Board (HB)"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2">
                    {m.numAdults} Adults{m.numChildren > 0 ? `, ${m.numChildren} Children` : ""}
                  </td>
                  <td className="px-3 py-2">
                    {formatDate(m.checkInDate)} to {formatDate(m.checkOutDate)}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={m.stayStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};
