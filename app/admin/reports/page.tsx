// app/admin/reports/page.tsx
"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useStaffRole } from "@/lib/roleContext";
import { downloadCsv, type CsvColumn } from "@/lib/csvExport";
import { formatCurrency, formatDate } from "@/lib/utils";
import { addDaysToMauritiusDate, mauritiusToday } from "@/lib/time";
import { validateDateRange } from "@/lib/staffValidation";
import {
  StaffPageHeader,
  StatCard,
  SectionCard,
  ErrorBanner,
  useToast,
} from "@/components/staff";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Download,
  DollarSign,
  RefreshCcw,
  CalendarCheck,
  BedDouble,
  CreditCard,
  ConciergeBell,
  Compass,
  Wrench,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface ReportsResponse {
  range: { from: string | null; to: string | null };
  summary: {
    grossRevenue: number;
    totalRefunds: number;
    netRevenue: number;
    totalBookings: number;
    activeStays: number;
    serviceAddOnRevenue: number;
    tripAddOnRevenue: number;
    openMaintenance: number;
    openHousekeeping: number;
  };
  datasets: {
    payments: any[];
    refunds: any[];
    bookings: any[];
    stays: any[];
    serviceBookings: any[];
    tripBookings: any[];
    maintenance: any[];
    housekeeping: any[];
  };
}

const EMPTY_DATA: ReportsResponse = {
  range: { from: null, to: null },
  summary: {
    grossRevenue: 0,
    totalRefunds: 0,
    netRevenue: 0,
    totalBookings: 0,
    activeStays: 0,
    serviceAddOnRevenue: 0,
    tripAddOnRevenue: 0,
    openMaintenance: 0,
    openHousekeeping: 0,
  },
  datasets: {
    payments: [],
    refunds: [],
    bookings: [],
    stays: [],
    serviceBookings: [],
    tripBookings: [],
    maintenance: [],
    housekeeping: [],
  },
};

export default function ReportsPage() {
  const { role } = useStaffRole();
  const { toast } = useToast();

  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [dateError, setDateError] = useState<string>("");
  const [data, setData] = useState<ReportsResponse>(EMPTY_DATA);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadReports = useCallback(async (fromVal: string, toVal: string) => {
    const check = validateDateRange(fromVal, toVal);
    if (!check.valid) {
      setDateError(check.error || "Invalid date range.");
      return;
    }
    setDateError("");
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (fromVal) params.set("from", fromVal);
      if (toVal) params.set("to", toVal);
      const qs = params.toString();
      const res = await fetch(`/api/reports${qs ? `?${qs}` : ""}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load executive reports.");
      setData(json);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err.message || "Error loading executive reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role === "Admin") {
      loadReports("", "");
    }
  }, [role, loadReports]);

  const applyPreset = (preset: "all" | "today" | "30d" | "month") => {
    const today = mauritiusToday();
    let nextFrom = "";
    let nextTo = "";

    if (preset === "today") {
      nextFrom = today;
      nextTo = today;
    } else if (preset === "30d") {
      nextFrom = addDaysToMauritiusDate(today, -29);
      nextTo = today;
    } else if (preset === "month") {
      nextFrom = `${today.slice(0, 7)}-01`;
      nextTo = today;
    }

    setDateFrom(nextFrom);
    setDateTo(nextTo);
    loadReports(nextFrom, nextTo);
  };

  const handleExport = <T,>(
    prefix: string,
    rows: T[],
    columns: CsvColumn<T>[]
  ) => {
    if (rows.length === 0) {
      toast({ variant: "error", description: "No records to export in this date range." });
      return;
    }
    const { exportedCount, filename } = downloadCsv(prefix, rows, columns);
    toast({
      variant: "success",
      description: `Exported ${exportedCount} row${exportedCount === 1 ? "" : "s"} to ${filename}.`,
    });
  };

  const { summary, datasets } = data;

  const exportCards = [
    {
      key: "payments",
      title: "Payments & Revenue Ledger",
      description: "All payment transactions, Stripe sessions, board plans, and MUR totals.",
      count: datasets.payments.length,
      metric: formatCurrency(summary.grossRevenue),
      icon: CreditCard,
      onExport: () =>
        handleExport("hbaoms-payments", datasets.payments, [
          { header: "Payment ID", value: (p) => p.payment_id },
          { header: "Payment Date", value: (p) => formatDate(p.payment_date) },
          { header: "Booking ID", value: (p) => p.booking_booking_id },
          {
            header: "Guest Name",
            value: (p) =>
              p.booking?.customer
                ? `${p.booking.customer.cust_fname || ""} ${p.booking.customer.cust_lname || ""}`.trim()
                : "",
          },
          { header: "Guest Email", value: (p) => p.booking?.customer?.email || "" },
          { header: "Board Type", value: (p) => p.booking?.booking_type || "" },
          { header: "Payment Type", value: (p) => p.payment_type || "" },
          { header: "Method", value: (p) => p.payment_method || "" },
          { header: "Amount (MUR)", value: (p) => Number(p.payment_amount || 0).toFixed(2) },
          { header: "Recorded By", value: (p) => p.created_by || "" },
        ]),
    },
    {
      key: "refunds",
      title: "Refunds Register",
      description: "Processed and pending refunds, VAT adjustments, and refund percentages.",
      count: datasets.refunds.length,
      metric: formatCurrency(summary.totalRefunds),
      icon: RefreshCcw,
      onExport: () =>
        handleExport("hbaoms-refunds", datasets.refunds, [
          { header: "Refund ID", value: (r) => r.refund_id },
          { header: "Refund Date", value: (r) => formatDate(r.refund_date) },
          { header: "Booking ID", value: (r) => r.booking_booking_id },
          { header: "Payment ID", value: (r) => r.payment_payment_id },
          { header: "Item Type", value: (r) => r.item_type || "room" },
          { header: "Amount (MUR)", value: (r) => Number(r.refund_amount || 0).toFixed(2) },
          { header: "Refund %", value: (r) => r.refund_percentage ?? "" },
          { header: "VAT (MUR)", value: (r) => Number(r.vat_amount || 0).toFixed(2) },
          { header: "Status", value: (r) => r.refund_status || "" },
          { header: "Reason", value: (r) => r.refund_reason || "" },
          { header: "Stripe Refund ID", value: (r) => r.stripe_refund_id || "" },
        ]),
    },
    {
      key: "bookings",
      title: "Bookings Master Report",
      description: "Reservations, board types (RO/HB/FB), guest counts, and cancellation reasons.",
      count: datasets.bookings.length,
      metric: `${datasets.bookings.length} bookings`,
      icon: CalendarCheck,
      onExport: () =>
        handleExport("hbaoms-bookings", datasets.bookings, [
          { header: "Booking ID", value: (b) => b.booking_id },
          { header: "Booking Date", value: (b) => formatDate(b.booking_date) },
          {
            header: "Guest Name",
            value: (b) =>
              b.customer
                ? `${b.customer.cust_fname || ""} ${b.customer.cust_lname || ""}`.trim()
                : "",
          },
          { header: "Email", value: (b) => b.customer?.email || "" },
          { header: "Nationality", value: (b) => b.customer?.nationality || "" },
          { header: "Country", value: (b) => b.customer?.country || "" },
          { header: "Board Type", value: (b) => b.booking_type || "" },
          { header: "Adults", value: (b) => b.num_adults ?? 1 },
          { header: "Children", value: (b) => b.num_children ?? 0 },
          { header: "Status", value: (b) => b.booking_status || "" },
          { header: "Cancellation Reason", value: (b) => b.cancellation_reason || "" },
        ]),
    },
    {
      key: "stays",
      title: "Occupancy & Stays Report",
      description: "Room allocations, scheduled vs actual check-in/out timestamps, and stay statuses.",
      count: datasets.stays.length,
      metric: `${summary.activeStays} checked in`,
      icon: BedDouble,
      onExport: () =>
        handleExport("hbaoms-stays", datasets.stays, [
          { header: "Room ID", value: (s) => s.room_room_id },
          { header: "Room Name", value: (s) => s.room?.room_desc || `Room #${s.room_room_id}` },
          { header: "Room Type", value: (s) => s.room?.room_type?.type || "" },
          { header: "Booking ID", value: (s) => s.booking_booking_id },
          {
            header: "Guest Name",
            value: (s) =>
              s.booking?.customer
                ? `${s.booking.customer.cust_fname || ""} ${s.booking.customer.cust_lname || ""}`.trim()
                : "",
          },
          { header: "Board Type", value: (s) => s.booking?.booking_type || "" },
          { header: "Scheduled Check-In", value: (s) => formatDate(s.check_in_date) },
          { header: "Scheduled Check-Out", value: (s) => formatDate(s.check_out_date) },
          { header: "Actual Check-In", value: (s) => (s.actual_check_in ? formatDate(s.actual_check_in) : "") },
          { header: "Actual Check-Out", value: (s) => (s.actual_check_out ? formatDate(s.actual_check_out) : "") },
          { header: "Stay Status", value: (s) => s.status || "" },
        ]),
    },
    {
      key: "serviceBookings",
      title: "Service Bookings Report",
      description: "Spa, wellness, and hotel service reservations with scheduled time slots.",
      count: datasets.serviceBookings.length,
      metric: formatCurrency(summary.serviceAddOnRevenue),
      icon: ConciergeBell,
      onExport: () =>
        handleExport("hbaoms-service-bookings", datasets.serviceBookings, [
          { header: "Service Booking ID", value: (sb) => sb.sb_id },
          { header: "Service Date", value: (sb) => formatDate(sb.service_date) },
          { header: "Time In", value: (sb) => sb.time_in || "" },
          { header: "Time Out", value: (sb) => sb.time_out || "" },
          { header: "Service Name", value: (sb) => sb.service?.service_name || "" },
          { header: "Booking ID", value: (sb) => sb.booking_booking_id },
          {
            header: "Guest Name",
            value: (sb) =>
              sb.booking?.customer
                ? `${sb.booking.customer.cust_fname || ""} ${sb.booking.customer.cust_lname || ""}`.trim()
                : "",
          },
          { header: "Guests", value: (sb) => sb.num_person ?? 1 },
          { header: "Total (MUR)", value: (sb) => Number(sb.total_amount || 0).toFixed(2) },
          { header: "Status", value: (sb) => sb.sb_status || "" },
          { header: "Cancellation Reason", value: (sb) => sb.cancellation_reason || "" },
        ]),
    },
    {
      key: "tripBookings",
      title: "Excursion & Trip Bookings",
      description: "Island tour passenger reservations, adult/child splits, and excursion revenue.",
      count: datasets.tripBookings.length,
      metric: formatCurrency(summary.tripAddOnRevenue),
      icon: Compass,
      onExport: () =>
        handleExport("hbaoms-trip-bookings", datasets.tripBookings, [
          { header: "Trip Booking ID", value: (tb) => tb.tb_id ?? `${tb.trip_trip_id}-${tb.booking_booking_id}` },
          { header: "Trip ID", value: (tb) => tb.trip_trip_id },
          { header: "Trip Date", value: (tb) => (tb.trip?.trip_date ? formatDate(tb.trip.trip_date) : "") },
          { header: "Tour Name", value: (tb) => tb.trip?.tour?.tour_name || "" },
          { header: "Booking ID", value: (tb) => tb.booking_booking_id },
          {
            header: "Guest Name",
            value: (tb) =>
              tb.booking?.customer
                ? `${tb.booking.customer.cust_fname || ""} ${tb.booking.customer.cust_lname || ""}`.trim()
                : "",
          },
          { header: "Adults", value: (tb) => tb.num_adult ?? 0 },
          { header: "Children", value: (tb) => tb.num_child ?? 0 },
          { header: "Total (MUR)", value: (tb) => Number(tb.total_amount || 0).toFixed(2) },
          { header: "Status", value: (tb) => tb.tb_status || "" },
          { header: "Cancellation Reason", value: (tb) => tb.cancellation_reason || "" },
        ]),
    },
    {
      key: "maintenance",
      title: "Maintenance Tickets Log",
      description: "Engineering tickets, priority levels, room impacts, and resolution statuses.",
      count: datasets.maintenance.length,
      metric: `${summary.openMaintenance} open`,
      icon: Wrench,
      onExport: () =>
        handleExport("hbaoms-maintenance", datasets.maintenance, [
          { header: "Ticket ID", value: (m) => m.maintenance_id },
          { header: "Request Date", value: (m) => formatDate(m.request_date) },
          { header: "Room ID", value: (m) => m.room_room_id },
          { header: "Room Name", value: (m) => m.room?.room_desc || `Room #${m.room_room_id}` },
          { header: "Priority", value: (m) => m.priority || "" },
          { header: "Status", value: (m) => m.request_status || "" },
          { header: "Description", value: (m) => m.mr_desc || "" },
          { header: "Reported By", value: (m) => m.created_by || "" },
        ]),
    },
    {
      key: "housekeeping",
      title: "Housekeeping Requests Log",
      description: "Special cleaning requests, room turnaround notes, and completion timestamps.",
      count: datasets.housekeeping.length,
      metric: `${summary.openHousekeeping} open`,
      icon: Sparkles,
      onExport: () =>
        handleExport("hbaoms-housekeeping", datasets.housekeeping, [
          { header: "Request ID", value: (h) => h.hk_req_id },
          { header: "Created At", value: (h) => formatDate(h.created_at) },
          { header: "Completed At", value: (h) => (h.completed_at ? formatDate(h.completed_at) : "") },
          { header: "Room ID", value: (h) => h.room_room_id },
          { header: "Room Name", value: (h) => h.room?.room_desc || `Room #${h.room_room_id}` },
          { header: "Request Type", value: (h) => h.request_type || "" },
          { header: "Status", value: (h) => h.request_status || "" },
          { header: "Notes", value: (h) => h.description || "" },
          { header: "Created By", value: (h) => h.created_by || "" },
        ]),
    },
  ];

  return (
    <div className="space-y-6">
      <StaffPageHeader
        eyebrow="Administration & Finance"
        title="Executive Reports & CSV Export"
        subtitle="Filter operational and financial datasets by Mauritius date and export Excel-ready CSV files."
        onRefresh={() => loadReports(dateFrom, dateTo)}
        isRefreshing={loading}
        lastUpdated={lastUpdated}
      />

      {error && (
        <ErrorBanner message={error} onRetry={() => loadReports(dateFrom, dateTo)} />
      )}

      {/* Date Range Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                From (Mauritius Date)
              </label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                To (Mauritius Date)
              </label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-40"
              />
            </div>
            <Button
              onClick={() => loadReports(dateFrom, dateTo)}
              disabled={loading}
              className="bg-navy-900 hover:bg-navy-800 text-white font-semibold"
            >
              Apply Range
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => applyPreset("all")}
              className={!dateFrom && !dateTo ? "border-gold-500 bg-gold-50 text-navy-900 dark:bg-amber-950/70 dark:text-amber-200 dark:border-gold-500" : ""}
            >
              All Time
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("today")}>
              Today
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("30d")}>
              Last 30 Days
            </Button>
            <Button variant="outline" size="sm" onClick={() => applyPreset("month")}>
              This Month
            </Button>
          </div>
        </div>

        {dateError && (
          <p className="text-xs font-semibold text-red-600">{dateError}</p>
        )}
      </div>

      {/* Top 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Gross Revenue"
          value={loading ? "..." : formatCurrency(summary.grossRevenue)}
          delta={`${datasets.payments.length} payment record(s)`}
          icon={DollarSign}
          tone="emerald"
        />
        <StatCard
          label="Total Refunds"
          value={loading ? "..." : formatCurrency(summary.totalRefunds)}
          delta={`${datasets.refunds.length} refund record(s)`}
          icon={RefreshCcw}
          tone="amber"
        />
        <StatCard
          label="Net Revenue"
          value={loading ? "..." : formatCurrency(summary.netRevenue)}
          delta="Gross minus non-failed refunds"
          icon={TrendingUp}
          tone="gold"
        />
        <StatCard
          label="Reservations"
          value={loading ? "..." : summary.totalBookings}
          delta={`${summary.activeStays} currently checked in`}
          icon={CalendarCheck}
          tone="navy"
        />
      </div>

      {/* CSV Export Cards Grid */}
      <SectionCard
        title="Downloadable CSV Datasets"
        description="All exports include UTF-8 BOM encoding for Excel and formula-injection sanitization."
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exportCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className="flex flex-col justify-between p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:border-gold-400 hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-gold-500 dark:hover:bg-slate-800 transition-colors gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-lg bg-navy-900 dark:bg-slate-950 text-gold-400 shrink-0 border border-transparent dark:border-slate-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-navy-900 dark:text-slate-100 text-sm">{card.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{card.description}</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="shrink-0 bg-white dark:bg-slate-900 dark:text-slate-100 dark:border-slate-600 font-semibold">
                    {card.metric}
                  </Badge>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-slate-700">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-200">
                    {loading ? "Loading..." : `${card.count} matching row${card.count === 1 ? "" : "s"}`}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={loading || card.count === 0}
                    onClick={card.onExport}
                    className="border-navy-200 text-navy-900 hover:bg-navy-900 hover:text-white dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-gold-500 dark:hover:text-slate-950 dark:hover:border-gold-500 font-semibold"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download CSV
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
