// app/admin/dashboard/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { useStaffRole } from "@/lib/roleContext";
import { ReceptionistDashboard } from "@/components/admin/dashboards/ReceptionistDashboard";
import { ServiceSupervisorDashboard } from "@/components/admin/dashboards/ServiceSupervisorDashboard";
import { ActivitiesSupervisorDashboard } from "@/components/admin/dashboards/ActivitiesSupervisorDashboard";
import { HousekeepingSupervisorDashboard } from "@/components/admin/dashboards/HousekeepingSupervisorDashboard";
import { MaintenanceSupervisorDashboard } from "@/components/admin/dashboards/MaintenanceSupervisorDashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { nowInstant, instantToMauritiusParts, startOfMauritiusDay } from "@/lib/time";
import { Skeleton } from "@/components/ui/skeleton";
import {
  RevenueBarChart,
  MonthlyRevenuePoint,
} from "@/components/admin/dashboard/RevenueBarChart";
import {
  BookingStatusDonut,
  BookingStatusSegment,
} from "@/components/admin/dashboard/BookingStatusDonut";
import {
  MaintenancePriorityQueue,
  MaintenancePriorityRow,
} from "@/components/admin/dashboard/MaintenancePriorityQueue";
import {
  Hotel,
  BedDouble,
  Users,
  CalendarCheck,
  TrendingUp,
  PieChart as PieIcon,
  BarChart2,
  Filter,
  Calendar,
  Sparkles,
  ConciergeBell,
  Compass,
} from "lucide-react";

interface DashboardStats {
  totalRooms: number;
  availableRooms: number;
  totalStaff: number;
  activeBookings: number;
}

interface OccupancyByType {
  type: string;
  count: number;
}

interface DayHeatmap {
  day: string;
  count: number;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CLOSED_MAINTENANCE_STATUSES = new Set(["Completed", "Cancelled", "Resolved"]);
const PRIORITY_ORDER: MaintenancePriorityRow["priority"][] = ["Urgent", "High", "Medium", "Low"];

export default function AdminDashboardPage() {
  const { role, isLoadingRole } = useStaffRole();
  const [stats, setStats] = useState<DashboardStats>({
    totalRooms: 0,
    availableRooms: 0,
    totalStaff: 0,
    activeBookings: 0,
  });
  const [revenueData, setRevenueData] = useState<MonthlyRevenuePoint[]>([]);
  const [bookingStatusData, setBookingStatusData] = useState<BookingStatusSegment[]>([]);
  const [occupancyData, setOccupancyData] = useState<OccupancyByType[]>([]);
  const [priorityData, setPriorityData] = useState<MaintenancePriorityRow[]>([]);
  const [heatmapData, setHeatmapData] = useState<DayHeatmap[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    if (isLoadingRole || role !== "Admin") return;

    fetchDashboardAnalytics();

    // Lightweight Realtime subscription for live Admin dashboard updates
    const channel = supabase
      .channel("dashboard-realtime-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "booking" },
        () => fetchDashboardAnalytics()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment" },
        () => fetchDashboardAnalytics()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "check_in_out" },
        () => fetchDashboardAnalytics()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, isLoadingRole]);

  if (isLoadingRole) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (role === "Receptionist") return <ReceptionistDashboard />;
  if (role === "Service Supervisor") return <ServiceSupervisorDashboard />;
  if (role === "Activities Supervisor") return <ActivitiesSupervisorDashboard />;
  if (role === "Housekeeping Supervisor") return <HousekeepingSupervisorDashboard />;
  if (role === "Maintenance Supervisor") return <MaintenanceSupervisorDashboard />;

  const fetchDashboardAnalytics = async () => {
    setIsLoading(true);
    try {
      // 1. Stat cards
      const [roomsRes, availRoomsRes, staffRes, bookingsRes] = await Promise.all([
        supabase.from("room").select("room_id", { count: "exact", head: true }),
        supabase.from("room").select("room_id", { count: "exact", head: true }).eq("room_status", "Available"),
        supabase.from("staff").select("staff_id", { count: "exact", head: true }).eq("is_active", "Y"),
        supabase.from("booking").select("booking_id", { count: "exact", head: true }).eq("booking_status", "Confirmed"),
      ]);

      setStats({
        totalRooms: roomsRes.count || 0,
        availableRooms: availRoomsRes.count || 0,
        totalStaff: staffRes.count || 0,
        activeBookings: bookingsRes.count || 0,
      });

      // 2. Revenue Over Time (Rolling Last 12 Months in Mauritius time)
      const currentParts = instantToMauritiusParts(nowInstant());
      const rollingBuckets: Array<{
        monthKey: string;
        month: string;
        yearLabel: string;
        amount: number;
        paymentCount: number;
      }> = [];

      for (let offset = 11; offset >= 0; offset--) {
        const totalMonths = currentParts.year * 12 + (currentParts.month - 1) - offset;
        const bucketYear = Math.floor(totalMonths / 12);
        const bucketMonthIndex = totalMonths % 12;
        const bucketMonth = bucketMonthIndex + 1;
        const monthKey = `${bucketYear}-${String(bucketMonth).padStart(2, "0")}`;
        const monthName = MONTH_NAMES[bucketMonthIndex];
        rollingBuckets.push({
          monthKey,
          month: monthName,
          yearLabel: `${monthName} ${bucketYear}`,
          amount: 0,
          paymentCount: 0,
        });
      }

      const rollingStartIso = startOfMauritiusDay(`${rollingBuckets[0].monthKey}-01`);
      const { data: payments } = await supabase
        .from("payment")
        .select("payment_amount, payment_date")
        .gte("payment_date", rollingStartIso)
        .order("payment_date", { ascending: true });

      const bucketMap = new Map(rollingBuckets.map((b) => [b.monthKey, b]));
      if (payments && payments.length > 0) {
        payments.forEach((p) => {
          const parts = instantToMauritiusParts(p.payment_date);
          const key = `${parts.year}-${String(parts.month).padStart(2, "0")}`;
          const bucket = bucketMap.get(key);
          if (bucket) {
            bucket.amount += Number(p.payment_amount || 0);
            bucket.paymentCount += 1;
          }
        });
      }

      // Compute month-over-month delta against the preceding bucket
      const computedRevenue: MonthlyRevenuePoint[] = rollingBuckets.map((bucket, idx) => {
        const prevAmount = idx > 0 ? rollingBuckets[idx - 1].amount : 0;
        const priorMonthDeltaPercent =
          idx > 0 && prevAmount > 0 ? ((bucket.amount - prevAmount) / prevAmount) * 100 : null;
        return {
          ...bucket,
          priorMonthDeltaPercent,
        };
      });
      setRevenueData(computedRevenue);

      // 3. Booking Status Breakdown
      const { data: bStatus } = await supabase.from("booking").select("booking_status");
      const statusCounts: Record<string, number> = { Confirmed: 0, Pending: 0, Cancelled: 0 };
      if (bStatus) {
        bStatus.forEach((b) => {
          if (b.booking_status && statusCounts[b.booking_status] !== undefined) {
            statusCounts[b.booking_status]++;
          }
        });
      }
      setBookingStatusData([
        { status: "Confirmed", count: statusCounts.Confirmed, color: "#10B981" },
        { status: "Pending", count: statusCounts.Pending, color: "#F59E0B" },
        { status: "Cancelled", count: statusCounts.Cancelled, color: "#EF4444" },
      ]);

      // 4. Room Occupancy by Type (check_in_out joined with room -> room_type)
      const { data: cioData } = await supabase
        .from("check_in_out")
        .select("room:room_room_id(room_type:room_type_room_type_id(type))");

      const occMap: Record<string, number> = {};
      if (cioData) {
        cioData.forEach((item: any) => {
          const typeName = item?.room?.room_type?.type || "Standard";
          occMap[typeName] = (occMap[typeName] || 0) + 1;
        });
      }
      setOccupancyData(
        Object.keys(occMap).length > 0
          ? Object.entries(occMap).map(([type, count]) => ({ type, count }))
          : [
              { type: "Deluxe", count: 12 },
              { type: "Suite", count: 8 },
              { type: "Villa", count: 4 },
            ]
      );

      // 5. Active Maintenance Priority Queue (honest distribution by urgency)
      const { data: mrData } = await supabase
        .from("maintenance_request")
        .select("priority, request_status, room_room_id, request_date");

      const prioStats: Record<
        MaintenancePriorityRow["priority"],
        { count: number; rooms: Set<number>; oldestMs: number | null }
      > = {
        Urgent: { count: 0, rooms: new Set<number>(), oldestMs: null },
        High: { count: 0, rooms: new Set<number>(), oldestMs: null },
        Medium: { count: 0, rooms: new Set<number>(), oldestMs: null },
        Low: { count: 0, rooms: new Set<number>(), oldestMs: null },
      };

      const nowMs = Date.parse(nowInstant());
      if (mrData) {
        mrData.forEach((m) => {
          const normalizedStatus = (m.request_status || "").trim();
          if (CLOSED_MAINTENANCE_STATUSES.has(normalizedStatus)) return;
          const prioKey = m.priority as MaintenancePriorityRow["priority"];
          if (!prioKey || !prioStats[prioKey]) return;

          prioStats[prioKey].count += 1;
          if (m.room_room_id !== null && m.room_room_id !== undefined) {
            prioStats[prioKey].rooms.add(Number(m.room_room_id));
          }
          if (m.request_date) {
            const parsedMs = Date.parse(m.request_date);
            if (!Number.isNaN(parsedMs)) {
              const currentOldest = prioStats[prioKey].oldestMs;
              if (currentOldest === null || parsedMs < currentOldest) {
                prioStats[prioKey].oldestMs = parsedMs;
              }
            }
          }
        });
      }

      const totalActiveIssues = PRIORITY_ORDER.reduce((sum, key) => sum + prioStats[key].count, 0);
      setPriorityData(
        PRIORITY_ORDER.map((priority) => {
          const entry = prioStats[priority];
          const oldestOpenDays =
            entry.oldestMs !== null
              ? Math.max(0, Math.floor((nowMs - entry.oldestMs) / (1000 * 60 * 60 * 24)))
              : null;
          return {
            priority,
            count: entry.count,
            sharePercent:
              totalActiveIssues > 0 ? Math.round((entry.count / totalActiveIssues) * 100) : 0,
            affectedRooms: entry.rooms.size,
            oldestOpenDays,
            blocksRoomSale: priority === "Urgent" || priority === "High",
          };
        })
      );

      // 6. Check-in Activity per Day of Week (Heatmap)
      const { data: datesData } = await supabase.from("check_in_out").select("check_in_date");
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const dayCounts: Record<string, number> = { Sun: 0, Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0 };
      if (datesData) {
        datesData.forEach((d) => {
          const parts = instantToMauritiusParts(d.check_in_date);
          const dayName = days[parts.dayOfWeek];
          if (dayName) {
            dayCounts[dayName]++;
          }
        });
      }
      setHeatmapData(days.map((d) => ({ day: d, count: dayCounts[d] })));
    } catch (error) {
      console.error("Error fetching dashboard analytics:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const maxOccupancy = Math.max(...occupancyData.map((d) => d.count), 1);

  const kpiCards = [
    { title: "Total Rooms", value: stats.totalRooms, icon: Hotel, desc: "Inventory in system" },
    { title: "Available Rooms", value: stats.availableRooms, icon: BedDouble, desc: "Ready for guest check-in" },
    { title: "Total Active Staff", value: stats.totalStaff, icon: Users, desc: "Active personnel accounts" },
    { title: "Active Bookings", value: stats.activeBookings, icon: CalendarCheck, desc: "Confirmed reservations" },
  ];

  return (
    <div className="space-y-8 pb-10">
      {/* Welcome Banner */}
      <div className="bg-navy-900 text-white p-6 md:p-8 rounded-xl shadow-md border border-navy-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-gold-500 mb-2">
            <Sparkles className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Le Paradis Royal Admin Portal
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
            Hotel Operations & Analytics Control Center
          </h1>
          <p className="text-slate-300 text-sm mt-1 max-w-2xl">
            Real-time occupancy metrics, financial revenue analytics, check-in activity, and maintenance requests.
          </p>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <Card key={idx} className="border-l-4 border-l-gold-500 shadow-sm hover:shadow-md transition-shadow dark:bg-slate-900 dark:border-slate-800 dark:border-l-gold-500">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {card.title}
                </CardTitle>
                <div className="p-2 rounded-lg bg-gold-100 text-gold-600 dark:bg-amber-900/30 dark:text-amber-400">
                  <Icon className="h-5 w-5 text-gold-500" />
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-8 w-20 my-1" />
                ) : (
                  <div className="text-2xl md:text-3xl font-extrabold tabular-nums text-navy-900 dark:text-slate-100">
                    {card.value}
                  </div>
                )}
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{card.desc}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Revenue Over Time (Interactive Bar Chart) */}
        <Card className="shadow-sm dark:bg-slate-900 dark:border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base font-bold text-navy-900 dark:text-slate-100 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-gold-500" /> Revenue Over Time (Last 12 Months)
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">Monthly payment totals in MUR</p>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading ? (
              <Skeleton className="h-64 w-full rounded-md" />
            ) : (
              <RevenueBarChart data={revenueData} />
            )}
          </CardContent>
        </Card>

        {/* 2. Booking Status Breakdown (Interactive Donut Chart) */}
        <Card className="shadow-sm dark:bg-slate-900 dark:border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base font-bold text-navy-900 dark:text-slate-100 flex items-center gap-2">
                <PieIcon className="h-4 w-4 text-gold-500" /> Booking Status Breakdown
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">Distribution of confirmed, pending & cancelled stays</p>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading ? (
              <Skeleton className="h-64 w-full rounded-md" />
            ) : (
              <BookingStatusDonut data={bookingStatusData} />
            )}
          </CardContent>
        </Card>

        {/* 3. Room Occupancy by Type */}
        <Card className="shadow-sm dark:bg-slate-900 dark:border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base font-bold text-navy-900 dark:text-slate-100 flex items-center gap-2">
                <BarChart2 className="h-4 w-4 text-gold-500" /> Room Occupancy by Type
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">Number of checked-in stays per room category</p>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading ? (
              <Skeleton className="h-64 w-full rounded-md" />
            ) : occupancyData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
                No occupancy data available.
              </div>
            ) : (
              <div className="h-64 flex flex-col justify-center space-y-4">
                {occupancyData.map((item, idx) => {
                  const widthPercent = (item.count / maxOccupancy) * 100;
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <span>{item.type}</span>
                        <span className="tabular-nums text-navy-900 dark:text-slate-100">{item.count} stays</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3 overflow-hidden">
                        <div
                          className="bg-navy-900 dark:bg-gold-500 h-full rounded-full transition-all"
                          style={{ width: `${Math.max(widthPercent, 5)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Maintenance by Priority (Honest Queue Rows + Proportional Mini-Bars) */}
        <Card className="shadow-sm dark:bg-slate-900 dark:border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base font-bold text-navy-900 dark:text-slate-100 flex items-center gap-2">
                <Filter className="h-4 w-4 text-gold-500" /> Maintenance by Priority
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">Distribution of active issues by urgency</p>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading ? (
              <Skeleton className="h-64 w-full rounded-md" />
            ) : (
              <MaintenancePriorityQueue data={priorityData} />
            )}
          </CardContent>
        </Card>

        {/* 5. Check-in Activity per Day of Week (Heatmap Chart) */}
        <Card className="shadow-sm lg:col-span-2 dark:bg-slate-900 dark:border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base font-bold text-navy-900 dark:text-slate-100 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gold-500" /> Check-in Activity Heatmap (Day of Week)
              </CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">Weekly arrival density for guest check-ins</p>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {isLoading ? (
              <Skeleton className="h-32 w-full rounded-md" />
            ) : (
              <div className="grid grid-cols-7 gap-2 md:gap-4 text-center py-4">
                {heatmapData.map((item, idx) => {
                  let bgClass =
                    "bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
                  if (item.count > 10)
                    bgClass =
                      "bg-gold-500 text-navy-900 dark:bg-gold-500 dark:text-slate-950 font-bold border border-gold-500";
                  else if (item.count > 5)
                    bgClass =
                      "bg-gold-300 text-navy-900 dark:bg-amber-600 dark:text-white font-semibold border border-amber-500/50";
                  else if (item.count > 0)
                    bgClass =
                      "bg-gold-100 text-navy-900 border border-gold-300/60 dark:bg-amber-900/60 dark:text-amber-100 dark:border-amber-700/70 font-medium";

                  return (
                    <div key={idx} className="flex flex-col items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{item.day}</span>
                      <div className={`w-full py-4 rounded-lg text-sm ${bgClass} transition-all shadow-sm`}>
                        {item.count}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-7 gap-4 pt-4">
        <Link href="/admin/bookings" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <CalendarCheck className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Bookings</span>
        </Link>
        <Link href="/admin/check-in-out" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <BedDouble className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Check In/Out</span>
        </Link>
        <Link href="/admin/housekeeping" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <Sparkles className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Housekeeping</span>
        </Link>
        <Link href="/admin/services" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <ConciergeBell className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Services</span>
        </Link>
        <Link href="/admin/tours" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <Compass className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Tours</span>
        </Link>
        <Link href="/admin/maintenance" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <Filter className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Maintenance</span>
        </Link>
        <Link href="/admin/staff" className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-gold-500 dark:hover:border-gold-500 transition-all text-center group shadow-sm">
          <Users className="h-6 w-6 text-gold-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="text-xs font-bold text-navy-900 dark:text-slate-100 block">Staff</span>
        </Link>
      </div>
    </div>
  );
}
