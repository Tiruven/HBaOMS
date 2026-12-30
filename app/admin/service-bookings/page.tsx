// app/admin/service-bookings/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useStaffRole } from "@/lib/roleContext";
import { supabase } from "@/lib/supabaseClient";
import { ServiceBooking, Service, Booking } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  nowInstant,
  mauritiusToday,
  addDaysToMauritiusDate,
  mauritiusToInstant,
  startOfMauritiusDay,
  instantToMauritiusParts,
  formatMauritius,
} from "@/lib/time";
import { validateDateRange } from "@/lib/staffValidation";
import {
  FilterBar,
  Pagination,
  StatusBadge,
  CalendarStrip,
  MonthCalendar,
  EmptyState,
  usePagination,
  useToast,
  type CalendarStripDayMetric,
  type CalendarDayMarker,
  type CalendarDotTone,
} from "@/components/staff";
import { SkeletonTable } from "@/components/shared/SkeletonTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Trash2,
  Edit,
  XCircle,
  AlertCircle,
  Loader2,
  UtensilsCrossed,
  Calendar as CalendarIcon,
  Printer,
  Download,
} from "lucide-react";
import { downloadCsv } from "@/lib/csvExport";

const SERVICE_STATUS_FILTERS = ["All", "Pending", "In Progress", "Completed", "Cancelled"];

interface MealPlanRoom {
  roomId: number;
  roomDesc: string;
  roomType: string;
  bookingId: number;
  boardType: "HB" | "FB";
  bookingStatus: string;
  stayStatus: string;
  numAdults: number;
  numChildren: number;
  checkInDate: string;
  checkOutDate: string;
}

export default function ServiceBookingsPage() {
  const { user } = useUser();
  const { role } = useStaffRole();
  const { toast } = useToast();
  const isAdmin = role === "Admin";

  const [sbList, setSbList] = useState<ServiceBooking[]>([]);
  const [mealPlanRooms, setMealPlanRooms] = useState<MealPlanRoom[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [showMonthCalendar, setShowMonthCalendar] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"services" | "meal-plans">("services");
  const [updatingSbId, setUpdatingSbId] = useState<number | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Edit / Add Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState<boolean>(false);
  const [selectedSB, setSelectedSB] = useState<ServiceBooking | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Hotel Cancellation Modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
  const [sbToCancel, setSbToCancel] = useState<ServiceBooking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  // Form State
  const [bookingId, setBookingId] = useState<string>("");
  const [serviceId, setServiceId] = useState<string>("");
  const [serviceDate, setServiceDate] = useState<string>("");
  const [timeIn, setTimeIn] = useState<string>("10:00");
  const [timeOut, setTimeOut] = useState<string>("12:00");
  const [numPerson, setNumPerson] = useState<string>("1");
  const [totalAmount, setTotalAmount] = useState<string>("");
  const [sbStatus, setSbStatus] = useState<ServiceBooking["sb_status"]>("Pending");
  const [formError, setFormError] = useState<string>("");

  useEffect(() => {
    fetchData();
  }, [isAdmin]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const opsRes = await fetch("/api/operations/services");
      if (opsRes.ok) {
        const opsJson = await opsRes.json();
        setSbList(opsJson.serviceBookings || []);
        setMealPlanRooms(opsJson.mealPlanRooms || []);
      }

      if (isAdmin) {
        const [sRes, bRes] = await Promise.all([
          supabase.from("service").select("*").order("service_name", { ascending: true }),
          supabase.from("booking").select("*, customer(*)").order("booking_id", { ascending: false }),
        ]);
        if (sRes.data) setServices(sRes.data);
        if (bRes.data) setBookings(bRes.data);
      }
    } catch (err) {
      console.error("Fetch service bookings error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickStatusChange = async (sbId: number, status: ServiceBooking["sb_status"]) => {
    setUpdatingSbId(sbId);
    try {
      const res = await fetch("/api/operations/services", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sbId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update status.");
      toast({ variant: "success", description: `Service booking #${sbId} updated to ${status}.` });
      await fetchData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Failed to update status." });
    } finally {
      setUpdatingSbId(null);
    }
  };

  const extractTime = (timeStr: string) => {
    if (!timeStr) return "10:00";
    return instantToMauritiusParts(timeStr).timeStr;
  };

  const handleOpenAdd = () => {
    setSelectedSB(null);
    setBookingId(bookings.length > 0 ? String(bookings[0].booking_id) : "");
    const firstService = services.length > 0 ? services[0] : null;
    setServiceId(firstService ? String(firstService.service_id) : "");
    setServiceDate(mauritiusToday());
    setTimeIn("10:00");
    setTimeOut("11:00");
    setNumPerson("1");
    setTotalAmount(firstService ? String(firstService.price) : "0");
    setSbStatus("Pending");
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (sb: ServiceBooking) => {
    setSelectedSB(sb);
    setBookingId(String(sb.booking_booking_id));
    setServiceId(String(sb.service_service_id));
    setServiceDate(sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : mauritiusToday());
    setTimeIn(extractTime(sb.time_in));
    setTimeOut(extractTime(sb.time_out));
    setNumPerson(String(sb.num_person));
    setTotalAmount(String(sb.total_amount));
    setSbStatus(sb.sb_status);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenCancel = (sb: ServiceBooking) => {
    setSbToCancel(sb);
    setCancelReason("Hotel operational / schedule cancellation");
    setIsCancelModalOpen(true);
  };

  const handleConfirmCancelSB = async () => {
    if (!sbToCancel) return;
    setIsCancelling(true);

    try {
      const res = await fetch("/api/cancel-addon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: sbToCancel.booking_booking_id,
          itemType: "service",
          itemId: sbToCancel.sb_id,
          reason: cancelReason || "Hotel-initiated cancellation (100% full refund)",
          isHotelInitiated: true,
          userEmail: user?.primaryEmailAddress?.emailAddress || "admin@hbaoms.com",
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to cancel service booking.");
      }

      setFeedbackMsg({
        type: "success",
        text: `Service booking #${sbToCancel.sb_id} cancelled. 100% refund of ${formatCurrency(data.refundAmount)} processed to guest.`,
      });
      setIsCancelModalOpen(false);
      await fetchData();
    } catch (err: any) {
      console.error("Cancel service error:", err);
      setFeedbackMsg({
        type: "error",
        text: err.message || "Failed to cancel service booking.",
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const persons = parseInt(numPerson);
    const amount = parseFloat(totalAmount);

    if (!bookingId || !serviceId) {
      setFormError("Please select both Booking and Service.");
      return;
    }
    if (isNaN(persons) || persons <= 0) {
      setFormError("Number of persons must be at least 1.");
      return;
    }
    if (timeOut <= timeIn) {
      setFormError("Time Out must be later than Time In.");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setFormError("Total amount must be greater than 0.");
      return;
    }

    setIsSaving(true);
    const currentUserEmail = user?.primaryEmailAddress?.emailAddress || "admin@hbaoms.com";
    const now = nowInstant();

    const serviceDateClean = serviceDate.includes("T") ? serviceDate.split("T")[0] : serviceDate;
    const timeInInstant = mauritiusToInstant(serviceDateClean, timeIn);
    const timeOutInstant = mauritiusToInstant(serviceDateClean, timeOut);
    const serviceDateInstant = startOfMauritiusDay(serviceDateClean);

    const payload = {
      booking_booking_id: Number(bookingId),
      service_service_id: Number(serviceId),
      service_date: serviceDateInstant,
      time_in: timeInInstant,
      time_out: timeOutInstant,
      num_person: persons,
      total_amount: amount,
      sb_status: sbStatus,
      updated_by_: currentUserEmail,
      date_updated: now,
    };

    try {
      if (selectedSB) {
        const { error } = await supabase.from("service_booking").update(payload).eq("sb_id", selectedSB.sb_id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("service_booking").insert([
          {
            ...payload,
            created_by: currentUserEmail,
            date_created: now,
          },
        ]);
        if (error) throw error;
      }

      await fetchData();
      setIsModalOpen(false);
    } catch (err: any) {
      console.error("Save SB error:", err);
      setFormError(err.message || "Failed to save service booking.");
    } finally {
      setIsSaving(false);
    }
  };

  const todayStr = mauritiusToday();
  const dateValidation = validateDateRange(dateFrom, dateTo);

  const filtered = sbList.filter((sb) => {
    const sDateStr = sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : "";
    if (selectedCalendarDate && sDateStr !== selectedCalendarDate) return false;
    if (statusFilter !== "All" && sb.sb_status !== statusFilter) return false;
    if (dateValidation.valid && (dateFrom || dateTo)) {
      if (dateFrom && sDateStr < dateFrom) return false;
      if (dateTo && sDateStr > dateTo) return false;
    }
    const search = searchTerm.toLowerCase();
    const serviceName = (sb.service?.service_name || "").toLowerCase();
    const custName = `${sb.booking?.customer?.cust_fname || ""} ${sb.booking?.customer?.cust_lname || ""}`.toLowerCase();
    return String(sb.sb_id).includes(search) || serviceName.includes(search) || custName.includes(search);
  });

  const stripMetrics: Record<string, CalendarStripDayMetric> = {};
  for (let i = 0; i < 7; i++) {
    const d = addDaysToMauritiusDate(todayStr, i);
    const items = sbList.filter(
      (sb) =>
        sb.sb_status !== "Cancelled" &&
        (sb.service_date ? instantToMauritiusParts(sb.service_date).dateStr : "") === d
    );
    const openCount = items.filter((sb) => sb.sb_status === "Pending" || sb.sb_status === "In Progress").length;
    stripMetrics[d] = {
      primary: items.length,
      secondary: openCount > 0 ? openCount : undefined,
      primaryLabel: "orders",
      secondaryLabel: openCount > 0 ? "open" : undefined,
    };
  }

  const monthMarkers: Record<string, CalendarDayMarker> = {};
  for (const sb of sbList) {
    if (!sb.service_date) continue;
    const dStr = instantToMauritiusParts(sb.service_date).dateStr;
    const tone: CalendarDotTone =
      sb.sb_status === "Completed"
        ? "emerald"
        : sb.sb_status === "In Progress"
        ? "blue"
        : sb.sb_status === "Cancelled"
        ? "slate"
        : "amber";
    if (!monthMarkers[dStr]) {
      monthMarkers[dStr] = { count: 1, dots: [tone] };
    } else {
      monthMarkers[dStr].count += 1;
      if ((monthMarkers[dStr].dots?.length || 0) < 3) {
        monthMarkers[dStr].dots?.push(tone);
      }
    }
  }

  const filteredMealPlanRooms = mealPlanRooms.filter((rm) => {
    const q = searchTerm.toLowerCase();
    if (!q) return true;
    return (
      String(rm.roomId).includes(q) ||
      rm.roomDesc.toLowerCase().includes(q) ||
      rm.roomType.toLowerCase().includes(q) ||
      rm.boardType.toLowerCase().includes(q)
    );
  });

  const sbPagination = usePagination(filtered, {
    defaultPageSize: 10,
    syncToUrl: true,
    resetKey: `${searchTerm}|${statusFilter}|${dateFrom}|${dateTo}|${selectedCalendarDate || ""}`,
  });

  const mealPagination = usePagination(filteredMealPlanRooms, {
    defaultPageSize: 10,
    syncToUrl: false,
    resetKey: searchTerm,
  });

  const hasActiveFilters = Boolean(
    searchTerm || statusFilter !== "All" || dateFrom || dateTo || selectedCalendarDate
  );

  return (
    <div className="space-y-6">
      {/* Print-only Meal Plan header */}
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
        <h1 className="text-xl font-bold text-slate-900">
          {activeTab === "meal-plans" ? "HBaOMS Half Board & Full Board Meal Plan Rooms" : "HBaOMS Service Reservations"}
        </h1>
        <p className="text-xs text-slate-600">Printed on {todayStr} (MUT)</p>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Service Operations & Meal Plans</h1>
          <p className="text-slate-500 text-sm">
            {isAdmin
              ? "Spa, dining, and custom hotel service bookings plus Half Board / Full Board room overview."
              : "Track service delivery status and view rooms with Half Board (HB) or Full Board (FB) meal plans."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={activeTab === "services" ? filtered.length === 0 : filteredMealPlanRooms.length === 0}
            onClick={() => {
              if (activeTab === "services") {
                const { exportedCount, filename } = downloadCsv("hbaoms-service-bookings", filtered, [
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
                ]);
                toast({
                  variant: "success",
                  description: `Exported ${exportedCount} service booking(s) to ${filename}.`,
                });
              } else {
                const { exportedCount, filename } = downloadCsv("hbaoms-meal-plans", filteredMealPlanRooms, [
                  { header: "Room ID", value: (rm) => rm.roomId },
                  { header: "Room Name", value: (rm) => rm.roomDesc || `Room #${rm.roomId}` },
                  { header: "Room Type", value: (rm) => rm.roomType || "" },
                  { header: "Booking ID", value: (rm) => rm.bookingId },
                  { header: "Board Type", value: (rm) => rm.boardType },
                  { header: "Adults", value: (rm) => rm.numAdults },
                  { header: "Children", value: (rm) => rm.numChildren },
                  { header: "Stay Status", value: (rm) => rm.stayStatus || "" },
                  { header: "Check-In", value: (rm) => formatDate(rm.checkInDate) },
                  { header: "Check-Out", value: (rm) => formatDate(rm.checkOutDate) },
                ]);
                toast({
                  variant: "success",
                  description: `Exported ${exportedCount} meal plan room(s) to ${filename}.`,
                });
              }
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {activeTab === "meal-plans" && (
            <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-2">
              <Printer className="h-4 w-4" /> Print Meal Plan
            </Button>
          )}
          {isAdmin && (
            <Button onClick={handleOpenAdd} variant="gold" className="gap-2">
              <Plus className="h-4 w-4" /> Book Service
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab("services")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition ${
              activeTab === "services"
                ? "bg-navy-900 text-white border-navy-900 dark:bg-gold-500 dark:text-slate-950 dark:border-gold-500"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            Service Reservations ({sbList.length})
          </button>
          <button
            onClick={() => setActiveTab("meal-plans")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border transition inline-flex items-center gap-2 ${
              activeTab === "meal-plans"
                ? "bg-[#A37836] text-white border-[#A37836]"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            HB & FB Meal Plan Rooms ({mealPlanRooms.length})
          </button>
        </div>

        {activeTab === "services" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowMonthCalendar((prev) => !prev)}
            className="gap-2 bg-white text-xs"
          >
            <CalendarIcon className="h-3.5 w-3.5 text-gold-600" />
            {showMonthCalendar ? "7-Day Strip" : "Month Calendar"}
          </Button>
        )}
      </div>

      {feedbackMsg && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center justify-between ${
            feedbackMsg.type === "success"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-red-50 border border-red-200 text-red-700"
          }`}
        >
          <span>{feedbackMsg.text}</span>
          <button onClick={() => setFeedbackMsg(null)} className="text-slate-400 hover:text-slate-600 font-bold ml-2">
            ×
          </button>
        </div>
      )}

      {activeTab === "services" && (
        <div className="print:hidden">
          {showMonthCalendar ? (
            <MonthCalendar
              selectedDate={selectedCalendarDate || todayStr}
              onSelectDate={(d) => setSelectedCalendarDate(d)}
              dayMarkers={monthMarkers}
              detailTitle={`Service Orders on ${selectedCalendarDate || todayStr}`}
              legendItems={[
                { label: "Pending", colorClass: "bg-amber-500" },
                { label: "In Progress", colorClass: "bg-blue-600" },
                { label: "Completed", colorClass: "bg-emerald-500" },
              ]}
              detailContent={
                filtered.length === 0 ? (
                  <EmptyState
                    title="No service orders on this date"
                    description="Click another date on the calendar or Reset filters."
                  />
                ) : (
                  <div className="space-y-2 text-xs">
                    {filtered.slice(0, 8).map((sb) => (
                      <div
                        key={sb.sb_id}
                        className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-navy-900">
                            #{sb.sb_id} - {sb.service?.service_name || "Service"}
                          </div>
                          <div className="text-slate-500">
                            {formatMauritius(sb.time_in, "time")} to {formatMauritius(sb.time_out, "time")} | {sb.num_person} guest(s)
                          </div>
                        </div>
                        <StatusBadge status={sb.sb_status} />
                      </div>
                    ))}
                  </div>
                )
              }
            />
          ) : (
            <CalendarStrip
              days={7}
              selectedDate={selectedCalendarDate}
              onSelectDate={setSelectedCalendarDate}
              dayMetrics={stripMetrics}
              legend={{ primaryLabel: "Total Orders", secondaryLabel: "Open" }}
            />
          )}
        </div>
      )}

      <FilterBar
        className="print:hidden"
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder={
          activeTab === "services"
            ? "Search by Service Booking ID, Service name or Guest..."
            : "Search by Room #, Room Type, or HB/FB..."
        }
        statusOptions={
          activeTab === "services"
            ? SERVICE_STATUS_FILTERS.map((st) => ({
                value: st,
                label: st,
                count: st === "All" ? sbList.length : sbList.filter((sb) => sb.sb_status === st).length,
              }))
            : undefined
        }
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        dateRange={
          activeTab === "services"
            ? {
                from: dateFrom,
                to: dateTo,
                onFromChange: setDateFrom,
                onToChange: setDateTo,
                label: "Service Date",
              }
            : undefined
        }
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setSearchTerm("");
          setStatusFilter("All");
          setDateFrom("");
          setDateTo("");
          setSelectedCalendarDate(null);
        }}
      />

      {loading ? (
        <SkeletonTable rows={5} columns={8} />
      ) : activeTab === "meal-plans" ? (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70">
              <h2 className="font-bold text-navy-900 text-sm flex items-center gap-2">
                <UtensilsCrossed className="h-4 w-4 text-[#A37836]" />
                Half Board (HB) & Full Board (FB) Room Stays
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rooms with meal plans active or arriving soon. Shows room, plan, headcount, and stay dates only.
              </p>
            </div>
            {mealPagination.pageItems.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">
                No active or upcoming Half Board / Full Board room stays match your search.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Room Type</th>
                      <th className="px-4 py-3">Meal Plan</th>
                      <th className="px-4 py-3">Guests</th>
                      <th className="px-4 py-3">Stay Dates</th>
                      <th className="px-4 py-3">Stay Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {mealPagination.pageItems.map((rm) => (
                      <tr key={`${rm.bookingId}-${rm.roomId}`} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-semibold text-navy-900">
                          #{rm.roomId} - {rm.roomDesc}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{rm.roomType}</td>
                        <td className="px-4 py-3">
                          <Badge className={rm.boardType === "FB" ? "bg-[#A37836] text-white" : "bg-navy-900 text-white dark:bg-slate-700 dark:text-slate-100"}>
                            {rm.boardType === "FB" ? "Full Board (FB)" : "Half Board (HB)"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-700 font-medium">
                          {rm.numAdults} Adults{rm.numChildren > 0 ? `, ${rm.numChildren} Children` : ""}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatDate(rm.checkInDate)} to {formatDate(rm.checkOutDate)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={rm.stayStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <Pagination
            page={mealPagination.page}
            pageSize={mealPagination.pageSize}
            pageCount={mealPagination.pageCount}
            totalItems={mealPagination.totalItems}
            startIndex={mealPagination.startIndex}
            endIndex={mealPagination.endIndex}
            onPageChange={mealPagination.setPage}
            onPageSizeChange={mealPagination.setPageSize}
            itemLabel="meal plan rooms"
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">SB ID</th>
                  <th className="px-4 py-3">Booking & Guest</th>
                  <th className="px-4 py-3">Service Name</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Persons</th>
                  <th className="px-4 py-3">Total Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sbPagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No service bookings found.
                    </td>
                  </tr>
                ) : (
                  sbPagination.pageItems.map((sb) => (
                    <tr key={sb.sb_id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-mono font-bold text-navy-900">#{sb.sb_id}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {sb.booking?.customer ? `${sb.booking.customer.cust_fname} ${sb.booking.customer.cust_lname}` : "Guest"}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">Booking #{sb.booking_booking_id}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-navy-900">{sb.service?.service_name || "Service"}</td>
                      <td className="px-4 py-3 text-slate-600 text-xs">
                        <div>{formatDate(sb.service_date)}</div>
                        <div className="text-slate-400">{formatMauritius(sb.time_in, "time")} to {formatMauritius(sb.time_out, "time")}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 font-semibold">{sb.num_person}</td>
                      <td className="px-4 py-3 font-bold text-emerald-600">{formatCurrency(sb.total_amount)}</td>
                      <td className="px-4 py-3"><StatusBadge status={sb.sb_status} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <select
                            aria-label={`Update status for service booking ${sb.sb_id}`}
                            disabled={updatingSbId === sb.sb_id}
                            value={sb.sb_status}
                            onChange={(e) => handleQuickStatusChange(sb.sb_id, e.target.value as ServiceBooking["sb_status"])}
                            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700"
                          >
                            <option value="Pending">Pending</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Completed">Completed</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                          {isAdmin && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(sb)} title="Edit">
                                <Edit className="h-4 w-4 text-slate-600" />
                              </Button>
                              {sb.sb_status !== "Cancelled" && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  title="Cancel Service (100% Refund to Guest)"
                                  onClick={() => handleOpenCancel(sb)}
                                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-4">
            {sbPagination.pageItems.map((sb) => (
              <div key={sb.sb_id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-bold text-xs text-[#A37836]">SB #{sb.sb_id}</span>
                  <StatusBadge status={sb.sb_status} />
                </div>
                <div className="font-bold text-navy-900">{sb.service?.service_name}</div>
                <div className="text-xs text-slate-600 flex justify-between">
                  <span>Guest: {sb.booking?.customer?.cust_fname}</span>
                  <span className="font-bold text-emerald-600">{formatCurrency(sb.total_amount)}</span>
                </div>
                <div className="pt-2 border-t border-slate-100 flex flex-wrap justify-between items-center gap-2">
                  <select
                    aria-label={`Update status for service booking ${sb.sb_id}`}
                    disabled={updatingSbId === sb.sb_id}
                    value={sb.sb_status}
                    onChange={(e) => handleQuickStatusChange(sb.sb_id, e.target.value as ServiceBooking["sb_status"])}
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  {isAdmin && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleOpenEdit(sb)}>Edit</Button>
                      {sb.sb_status !== "Cancelled" && (
                        <Button variant="destructive" size="sm" onClick={() => handleOpenCancel(sb)}>
                          Cancel (100% Refund)
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Pagination
            page={sbPagination.page}
            pageSize={sbPagination.pageSize}
            pageCount={sbPagination.pageCount}
            totalItems={sbPagination.totalItems}
            startIndex={sbPagination.startIndex}
            endIndex={sbPagination.endIndex}
            onPageChange={sbPagination.setPage}
            onPageSizeChange={sbPagination.setPageSize}
            itemLabel="service bookings"
          />
        </>
      )}

      {/* Edit / Add Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md w-full">
          <DialogHeader>
            <DialogTitle>{selectedSB ? "Edit Service Booking" : "Book Service for Guest"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {formError && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{formError}</p>}

            <div className="space-y-2">
              <Label>Select Reservation *</Label>
              <Select value={bookingId} onValueChange={setBookingId} disabled={!!selectedSB}>
                <SelectTrigger><SelectValue placeholder="Select booking..." /></SelectTrigger>
                <SelectContent>
                  {bookings.map((b) => (
                    <SelectItem key={b.booking_id} value={String(b.booking_id)}>
                      #{b.booking_id} - {b.customer ? `${b.customer.cust_fname} ${b.customer.cust_lname}` : "Guest"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Select Service *</Label>
              <Select
                value={serviceId}
                onValueChange={(val) => {
                  setServiceId(val);
                  const found = services.find((s) => s.service_id === Number(val));
                  if (found) setTotalAmount(String(found.price * (parseInt(numPerson) || 1)));
                }}
              >
                <SelectTrigger><SelectValue placeholder="Select service..." /></SelectTrigger>
                <SelectContent>
                  {services.map((s) => (
                    <SelectItem key={s.service_id} value={String(s.service_id)}>
                      {s.service_name} (MUR {s.price})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Service Date *</Label>
              <Input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} required />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Time In *</Label>
                <Input type="time" value={timeIn} onChange={(e) => setTimeIn(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>Time Out *</Label>
                <Input type="time" value={timeOut} onChange={(e) => setTimeOut(e.target.value)} required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Number of Persons *</Label>
                <Input
                  type="number"
                  min="1"
                  max="50"
                  value={numPerson}
                  onChange={(e) => {
                    const np = e.target.value;
                    setNumPerson(np);
                    const found = services.find((s) => s.service_id === Number(serviceId));
                    if (found) setTotalAmount(String(found.price * (parseInt(np) || 1)));
                  }}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Total Amount (MUR) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Booking Status *</Label>
              <Select value={sbStatus} onValueChange={(val: any) => setSbStatus(val)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="In Progress">In Progress</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="gold" disabled={isSaving}>
                {isSaving ? "Saving..." : selectedSB ? "Save Changes" : "Confirm Booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Hotel Cancellation with 100% Refund Dialog */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="sm:max-w-md w-full">
          <DialogHeader>
            <DialogTitle className="text-red-800 flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" /> Cancel Service Booking #{sbToCancel?.sb_id}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 text-xs py-2">
            <div className="bg-red-50 border border-red-200 p-3 rounded-xl text-red-800 space-y-1">
              <span className="font-bold block">Hotel-Initiated Cancellation (100% Refund):</span>
              <p>
                Cancelling this service reservation will immediately issue a <strong>100% full refund</strong> of {formatCurrency(sbToCancel?.total_amount || 0)} to the guest via Stripe and record the refund entry.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="font-bold">Cancellation Reason</Label>
              <Input
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Spa maintenance, specialist unavailable"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setIsCancelModalOpen(false)} disabled={isCancelling}>
              Keep Booking
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmCancelSB}
              disabled={isCancelling}
              className="gap-2"
            >
              {isCancelling && <Loader2 className="h-4 w-4 animate-spin" />}
              {isCancelling ? "Processing Refund..." : "Confirm & Refund 100%"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
