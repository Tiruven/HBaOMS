// app/admin/trip-bookings/page.tsx
"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useStaffRole } from "@/lib/roleContext";
import { formatDate } from "@/lib/utils";
import { formatMauritius, mauritiusToday, instantToMauritiusParts } from "@/lib/time";
import { validateDateRange } from "@/lib/staffValidation";
import {
  FilterBar,
  Pagination,
  StatusBadge,
  ErrorBanner,
  MonthCalendar,
  EmptyState,
  usePagination,
  useToast,
  type CalendarDayMarker,
  type CalendarDotTone,
} from "@/components/staff";
import { SkeletonTable } from "@/components/shared/SkeletonTable";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Compass, Users, RefreshCw, ArrowUpDown, Calendar as CalendarIcon, List, Printer, Download, Bot } from "lucide-react";
import { downloadCsv } from "@/lib/csvExport";
import { isTripAutoClosed } from "@/lib/tripLifecycle";

const TRIP_STATUS_FILTERS = ["All", "Pending", "In Progress", "Completed", "Auto Closed", "Cancelled"];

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

export default function TripBookingsManifestPage() {
  const { role } = useStaffRole();
  const { toast } = useToast();
  const todayStr = mauritiusToday();
  const [manifests, setManifests] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(todayStr);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [dateScope, setDateScope] = useState<"upcoming" | "all">("upcoming");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [sortBy, setSortBy] = useState<"date" | "number" | "status">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [error, setError] = useState<string>("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/operations/activities", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load activity manifests");
      setManifests(json.manifests || []);
    } catch (err: any) {
      setError(err.message || "Error loading trip manifests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpdateTripStatus = async (tripId: number, status: string) => {
    setError("");
    try {
      const res = await fetch("/api/operations/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "trip", tripId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update trip status");
      toast({ variant: "success", description: `Trip #${tripId} status updated to ${status}.` });
      await fetchData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message });
    }
  };

  const handleUpdateBookingStatus = async (
    tb: any,
    status: string
  ) => {
    setError("");
    try {
      const res = await fetch("/api/operations/activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "booking",
          tbId: tb.tb_id,
          tripId: tb.trip_trip_id,
          bookingId: tb.booking_booking_id,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update booking status");
      toast({ variant: "success", description: `Excursion booking status updated to ${status}.` });
      await fetchData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message });
    }
  };

  const normalizeTripStatus = (s?: string | null) =>
    s === "Scheduled" ? "Pending" : s === "Ongoing" ? "In Progress" : s || "Pending";

  const dateValidation = validateDateRange(dateFrom, dateTo);

  const getDisplayTripStatus = (trip: any) =>
    trip?.isAutoClosed || isTripAutoClosed(trip) ? "Auto Closed" : normalizeTripStatus(trip.trip_status);

  const filteredManifests = manifests
    .filter((trip) => {
      const tripDateStr = trip.trip_date ? instantToMauritiusParts(trip.trip_date).dateStr : "";
      if (dateScope === "upcoming" && tripDateStr && tripDateStr < todayStr) {
        return false;
      }
      if (dateValidation.valid && (dateFrom || dateTo)) {
        if (dateFrom && tripDateStr < dateFrom) return false;
        if (dateTo && tripDateStr > dateTo) return false;
      }
      if (statusFilter !== "All" && getDisplayTripStatus(trip) !== statusFilter) {
        return false;
      }

      const q = searchTerm.toLowerCase();
      if (!q) return true;
      const tourName = (trip.tour?.tour_name || "").toLowerCase();
      const hasMatchingBooking = (trip.bookings || []).some((tb: any) => {
        const guestName = `${tb.booking?.customer?.cust_fname || ""} ${tb.booking?.customer?.cust_lname || ""}`.toLowerCase();
        return (
          String(tb.tb_id || "").includes(q) ||
          String(tb.booking_booking_id || "").includes(q) ||
          guestName.includes(q)
        );
      });
      return tourName.includes(q) || String(trip.trip_id).includes(q) || hasMatchingBooking;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortBy === "number") {
        cmp = Number(a.trip_id) - Number(b.trip_id);
      } else if (sortBy === "status") {
        const statusA = String(a.trip_status || "").toLowerCase();
        const statusB = String(b.trip_status || "").toLowerCase();
        cmp = statusA.localeCompare(statusB);
      } else {
        const timeA = a.trip_date ? new Date(a.trip_date).getTime() : 0;
        const timeB = b.trip_date ? new Date(b.trip_date).getTime() : 0;
        cmp = timeA - timeB;
        if (cmp === 0) {
          const startA = a.start_time ? new Date(a.start_time).getTime() : 0;
          const startB = b.start_time ? new Date(b.start_time).getTime() : 0;
          cmp = startA - startB;
        }
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

  const pagination = usePagination(filteredManifests, {
    defaultPageSize: 10,
    resetKey: `${searchTerm}|${statusFilter}|${dateScope}|${dateFrom}|${dateTo}|${sortBy}|${sortDir}`,
  });

  const hasActiveFilters = Boolean(
    searchTerm || statusFilter !== "All" || dateScope !== "upcoming" || dateFrom || dateTo
  );

  const dayMarkers: Record<string, CalendarDayMarker> = {};
  for (const trip of manifests) {
    if (!trip.trip_date) continue;
    const dStr = instantToMauritiusParts(trip.trip_date).dateStr;
    const tone = statusToDotTone(getDisplayTripStatus(trip));
    if (!dayMarkers[dStr]) {
      dayMarkers[dStr] = { count: 1, dots: [tone] };
    } else {
      dayMarkers[dStr].count += 1;
      if ((dayMarkers[dStr].dots?.length || 0) < 3) {
        dayMarkers[dStr].dots?.push(tone);
      }
    }
  }

  const selectedDayManifests = manifests
    .filter((trip) => {
      const dStr = trip.trip_date ? instantToMauritiusParts(trip.trip_date).dateStr : "";
      return dStr === selectedCalendarDate;
    })
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  const manifestsToRender = viewMode === "calendar" ? selectedDayManifests : pagination.pageItems;

  return (
    <div className="space-y-6 pb-12">
      {/* Print-only header */}
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
        <h1 className="text-xl font-bold text-slate-900">HBaOMS Excursion Trip Passenger Manifests</h1>
        <p className="text-xs text-slate-600">
          Printed on {todayStr} (MUT) | {viewMode === "calendar" ? `Schedule for ${selectedCalendarDate}` : "Filtered List"}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Excursion Trip Manifests</h1>
          <p className="text-slate-500 text-sm">
            Tour departures grouped by trip with passenger manifests ({role || "Activities"}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                viewMode === "calendar"
                  ? "bg-navy-900 text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" /> Calendar
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                viewMode === "list"
                  ? "bg-navy-900 text-white"
                  : "text-slate-600 hover:bg-white"
              }`}
            >
              <List className="h-3.5 w-3.5" /> Full List ({filteredManifests.length})
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-2">
            <Printer className="h-4 w-4" /> Print Manifest
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={(viewMode === "calendar" ? selectedDayManifests : filteredManifests).length === 0}
            onClick={() => {
              const sourceManifests = viewMode === "calendar" ? selectedDayManifests : filteredManifests;
              const rows: any[] = [];
              for (const trip of sourceManifests) {
                const tripDateStr = trip.trip_date ? formatDate(trip.trip_date) : "";
                const bookings = trip.bookings || [];
                if (bookings.length === 0) {
                  rows.push({
                    tripId: trip.trip_id,
                    tripDate: tripDateStr,
                    tourName: trip.tour?.tour_name || "",
                    startTime: trip.start_time || "",
                    returnTime: trip.return_time || "",
                    tripStatus: getDisplayTripStatus(trip),
                    bookingId: "",
                    guestName: "No passengers booked",
                    adults: 0,
                    children: 0,
                    passengerStatus: "",
                  });
                } else {
                  for (const tb of bookings) {
                    const cust = tb.booking?.customer;
                    rows.push({
                      tripId: trip.trip_id,
                      tripDate: tripDateStr,
                      tourName: trip.tour?.tour_name || "",
                      startTime: trip.start_time || "",
                      returnTime: trip.return_time || "",
                      tripStatus: getDisplayTripStatus(trip),
                      bookingId: tb.booking_booking_id,
                      guestName: cust ? `${cust.cust_fname || ""} ${cust.cust_lname || ""}`.trim() : "",
                      adults: tb.num_adult ?? 0,
                      children: tb.num_child ?? 0,
                      passengerStatus: tb.tb_status || "Pending",
                    });
                  }
                }
              }
              const { exportedCount, filename } = downloadCsv("hbaoms-trip-manifests", rows, [
                { header: "Trip ID", value: (r) => r.tripId },
                { header: "Trip Date", value: (r) => r.tripDate },
                { header: "Tour Name", value: (r) => r.tourName },
                { header: "Start Time", value: (r) => r.startTime },
                { header: "Return Time", value: (r) => r.returnTime },
                { header: "Trip Status", value: (r) => r.tripStatus },
                { header: "Booking ID", value: (r) => r.bookingId },
                { header: "Guest Name", value: (r) => r.guestName },
                { header: "Adults", value: (r) => r.adults },
                { header: "Children", value: (r) => r.children },
                { header: "Passenger Status", value: (r) => r.passengerStatus },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} manifest row(s) to ${filename}.`,
              });
            }}
            className="gap-2"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={fetchData} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={fetchData} onDismiss={() => setError("")} />

      {viewMode === "calendar" && (
        <div className="print:hidden">
          <MonthCalendar
            selectedDate={selectedCalendarDate}
            onSelectDate={setSelectedCalendarDate}
            dayMarkers={dayMarkers}
            detailTitle={`Trips on ${selectedCalendarDate}`}
            legendItems={[
              { label: "Pending", colorClass: "bg-amber-500" },
              { label: "In Progress", colorClass: "bg-blue-600" },
              { label: "Completed", colorClass: "bg-emerald-500" },
              { label: "Auto Closed", colorClass: "bg-purple-600" },
              { label: "Cancelled", colorClass: "bg-slate-400" },
            ]}
            detailContent={
              selectedDayManifests.length === 0 ? (
                <EmptyState
                  icon={Compass}
                  title="No trips scheduled"
                  description="Select a highlighted date on the calendar or switch to Full List."
                />
              ) : (
                <div className="space-y-2.5 text-xs">
                  {selectedDayManifests.map((trip) => {
                    const st = getDisplayTripStatus(trip);
                    const cap = Number(trip.capacity) || 20;
                    return (
                      <div
                        key={trip.trip_id}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-navy-900">
                            Trip #{trip.trip_id} - {trip.tour?.tour_name || "Excursion"}
                          </div>
                          <div className="text-slate-500">
                            {formatMauritius(trip.start_time, "time")} to {formatMauritius(trip.return_time, "time")} |{" "}
                            {trip.totalPassengers} / {cap} seats
                          </div>
                        </div>
                        <StatusBadge status={st} />
                      </div>
                    );
                  })}
                </div>
              )
            }
          />
        </div>
      )}

      {viewMode === "list" && (
        <FilterBar
          className="print:hidden"
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search by Tour name, Trip #, Booking #, or Guest..."
          statusOptions={TRIP_STATUS_FILTERS.map((st) => ({
            value: st,
            label: st,
            count:
              st === "All"
                ? manifests.length
                : manifests.filter((t) => getDisplayTripStatus(t) === st).length,
          }))}
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          dateRange={{
            from: dateFrom,
            to: dateTo,
            onFromChange: setDateFrom,
            onToChange: setDateTo,
            label: "Trip Date",
          }}
          extraControls={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setDateScope("upcoming")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                    dateScope === "upcoming"
                      ? "bg-navy-900 text-white dark:bg-gold-500 dark:text-slate-950"
                      : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  Today & Next Days
                </button>
                <button
                  type="button"
                  onClick={() => setDateScope("all")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                    dateScope === "all"
                      ? "bg-navy-900 text-white dark:bg-gold-500 dark:text-slate-950"
                      : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  All Dates
                </button>
              </div>

              <Select value={sortBy} onValueChange={(v: "date" | "number" | "status") => setSortBy(v)}>
                <SelectTrigger className="w-32 bg-white dark:bg-slate-950 h-9 text-xs font-semibold">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Sort: Date</SelectItem>
                  <SelectItem value="number">Sort: Trip #</SelectItem>
                  <SelectItem value="status">Sort: Status</SelectItem>
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))}
                className="h-9 gap-1.5 text-xs bg-white dark:bg-slate-950"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sortDir === "asc" ? "Asc" : "Desc"}
              </Button>
            </div>
          }
          hasActiveFilters={hasActiveFilters}
          onReset={() => {
            setSearchTerm("");
            setStatusFilter("All");
            setDateScope("upcoming");
            setDateFrom("");
            setDateTo("");
          }}
        />
      )}

      {loading ? (
        <SkeletonTable rows={5} columns={6} />
      ) : manifestsToRender.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
          {viewMode === "calendar"
            ? `No excursion trips scheduled on ${selectedCalendarDate}.`
            : "No excursion trips found."}
        </div>
      ) : (
        <div className="space-y-6">
          {manifestsToRender.map((trip) => {
            const normalizedTripStatus = normalizeTripStatus(trip.trip_status);
            const displayTripStatus = getDisplayTripStatus(trip);
            const autoClosed = Boolean(trip.isAutoClosed || isTripAutoClosed(trip));
            const cap = Number(trip.capacity) || 20;
            const pct = Math.min(100, Math.round(((trip.totalPassengers || 0) / cap) * 100));

            return (
              <div
                key={trip.trip_id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden print-card"
              >
                {/* Trip Manifest Header */}
                <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Compass className="h-5 w-5 text-gold-500" />
                      <h2 className="text-lg font-bold text-navy-900">
                        Trip #{trip.trip_id}: {trip.tour?.tour_name || "Island Excursion"}
                      </h2>
                      <StatusBadge status={displayTripStatus} />
                    </div>
                    <div className="text-xs text-slate-600">
                      Date: <strong>{formatDate(trip.trip_date)}</strong> | Departure:{" "}
                      <strong>{formatMauritius(trip.start_time, "time")}</strong> - Return:{" "}
                      <strong>{formatMauritius(trip.return_time, "time")}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 space-y-1 min-w-[200px]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-navy-900">
                          <Users className="h-3.5 w-3.5 text-gold-600" />
                          {trip.totalPassengers} / {cap} seats
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {trip.totalAdults}A, {trip.totalChildren}C
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-500" : "bg-emerald-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">Trip Status:</span>
                      <Select
                        value={normalizedTripStatus}
                        onValueChange={(val) => handleUpdateTripStatus(trip.trip_id, val)}
                      >
                        <SelectTrigger className="h-8 w-36 bg-white text-xs font-semibold">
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
                  </div>
                </div>

                {/* Auto-Closed System Notice Callout */}
                {autoClosed && (
                  <div className="mx-4 sm:mx-5 mt-3 bg-purple-50 border border-purple-200 text-purple-900 rounded-xl p-3 text-xs flex items-center gap-2">
                    <Bot className="h-4 w-4 text-purple-600 shrink-0" />
                    <span>
                      <strong>System Notice:</strong> This excursion departure was automatically closed after its scheduled return time elapsed.
                    </span>
                  </div>
                )}

                {/* Manifest Passenger Table */}
                {trip.bookings.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No passenger bookings registered on this trip yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white text-slate-500 uppercase font-bold border-b border-slate-100">
                        <tr>
                          <th className="px-4 py-2.5">TB ID</th>
                          <th className="px-4 py-2.5">Booking Ref</th>
                          <th className="px-4 py-2.5">Guest Name</th>
                          <th className="px-4 py-2.5">Adults</th>
                          <th className="px-4 py-2.5">Children</th>
                          <th className="px-4 py-2.5">Booking Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {trip.bookings.map((tb: any) => (
                          <tr key={tb.tb_id || `${tb.trip_trip_id}-${tb.booking_booking_id}`} className="hover:bg-slate-50/50">
                            <td className="px-4 py-3 font-mono font-bold text-navy-900">
                              {tb.tb_id ? `#${tb.tb_id}` : "-"}
                            </td>
                            <td className="px-4 py-3 font-mono">Booking #{tb.booking_booking_id}</td>
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {tb.booking?.customer
                                ? `${tb.booking.customer.cust_fname} ${tb.booking.customer.cust_lname}`
                                : "Guest"}
                            </td>
                            <td className="px-4 py-3 font-bold">{tb.num_adult}</td>
                            <td className="px-4 py-3 font-bold">{tb.num_child}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <StatusBadge status={tb.tb_status || "Pending"} />
                                <Select
                                  value={tb.tb_status || "Pending"}
                                  onValueChange={(val) => handleUpdateBookingStatus(tb, val)}
                                >
                                  <SelectTrigger className="h-8 w-32 text-xs">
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
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}

          {viewMode === "list" && (
            <Pagination
              className="print:hidden"
              page={pagination.page}
              pageSize={pagination.pageSize}
              pageCount={pagination.pageCount}
              totalItems={pagination.totalItems}
              startIndex={pagination.startIndex}
              endIndex={pagination.endIndex}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              itemLabel="trips"
            />
          )}
        </div>
      )}
    </div>
  );
}
