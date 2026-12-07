// app/admin/bookings/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useStaffRole } from "@/lib/roleContext";
import { supabase } from "@/lib/supabaseClient";
import { Booking, Customer } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { nowInstant, mauritiusToday, startOfMauritiusDay, instantToMauritiusParts } from "@/lib/time";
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
import Link from "next/link";
import { Plus, Trash2, Edit, Eye, Calendar as CalendarIcon, List, Download } from "lucide-react";
import { downloadCsv } from "@/lib/csvExport";

const BOOKING_STATUS_FILTERS = [
  "All",
  "Pending",
  "Confirmed",
  "Checked In",
  "Checked Out",
  "No Show",
  "Cancelled",
];

export default function BookingsPage() {
  const { user } = useUser();
  const { role } = useStaffRole();
  const { toast } = useToast();
  const isAdmin = role === "Admin";

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(mauritiusToday());
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [busyBookingId, setBusyBookingId] = useState<number | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState<boolean>(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form State
  const [customerId, setCustomerId] = useState<string>("");
  const [bookingDate, setBookingDate] = useState<string>("");
  const [bookingStatus, setBookingStatus] = useState<"Pending" | "Confirmed" | "Checked In" | "Checked Out" | "Cancelled" | "No Show">("Pending");
  const [bookingType, setBookingType] = useState<"RO" | "HB" | "FB">("RO");
  const [formError, setFormError] = useState<string>("");

  useEffect(() => {
    fetchData();
  }, [isAdmin]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const recRes = await fetch("/api/operations/reception");
      if (recRes.ok) {
        const recJson = await recRes.json();
        setBookings(recJson.bookings || []);
      }

      if (isAdmin) {
        const { data: cData } = await supabase
          .from("customer")
          .select("*")
          .order("cust_fname", { ascending: true });
        if (cData) setCustomers(cData);
      }
    } catch (error) {
      console.error("Error fetching bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkNoShow = async (b: Booking) => {
    setBusyBookingId(b.booking_id);
    try {
      const res = await fetch("/api/operations/reception", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "no_show",
          bookingId: b.booking_id,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to mark No Show.");
      toast({
        variant: "success",
        description: json.message || `Booking #${b.booking_id} marked No Show.`,
      });
      await fetchData();
    } catch (err: any) {
      toast({
        variant: "error",
        description: err.message || "Failed to mark No Show.",
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleOpenAdd = () => {
    setSelectedBooking(null);
    setCustomerId(customers.length > 0 ? String(customers[0].cust_id) : "");
    setBookingDate(mauritiusToday());
    setBookingStatus("Pending");
    setBookingType("RO");
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (booking: Booking) => {
    setSelectedBooking(booking);
    setCustomerId(String(booking.customer_cust_id));
    setBookingDate(booking.booking_date.split("T")[0]);
    setBookingStatus(booking.booking_status);
    setBookingType(booking.booking_type);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenDelete = (booking: Booking) => {
    setSelectedBooking(booking);
    setIsDeleteOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!customerId) {
      setFormError("Please select a customer.");
      return;
    }
    if (!bookingDate) {
      setFormError("Please select a booking date.");
      return;
    }

    // Application validation: date cannot be in the past for new booking
    const todayStr = mauritiusToday();
    if (bookingDate < todayStr && !selectedBooking) {
      setFormError("Booking date cannot be in the past.");
      return;
    }

    setIsSaving(true);
    const currentUserEmail = user?.primaryEmailAddress?.emailAddress || "admin@hbaoms.com";
    const now = nowInstant();
    const bookingDateInstant = bookingDate.includes("T") ? bookingDate : startOfMauritiusDay(bookingDate);

    try {
      if (selectedBooking) {
        // UPDATE
        const { error } = await supabase
          .from("booking")
          .update({
            customer_cust_id: Number(customerId),
            booking_date: bookingDateInstant,
            booking_status: bookingStatus,
            booking_type: bookingType,
            updated_by_: currentUserEmail,
            date_updated: now,
          })
          .eq("booking_id", selectedBooking.booking_id);

        if (error) throw error;

        // Cascade cancellation if marked Cancelled
        if (bookingStatus === "Cancelled" && selectedBooking.booking_status !== "Cancelled") {
          await supabase
            .from("service_booking")
            .update({
              sb_status: "Cancelled",
              cancelled_at: now,
              cancellation_reason: "Admin marked reservation Cancelled",
              updated_by_: currentUserEmail,
              date_updated: now,
            })
            .eq("booking_booking_id", selectedBooking.booking_id)
            .neq("sb_status", "Cancelled");

          await supabase
            .from("trip_booking")
            .update({
              tb_status: "Cancelled",
              cancelled_at: now,
              cancellation_reason: "Admin marked reservation Cancelled",
              updated_by_: currentUserEmail,
              date_updated: now,
            })
            .eq("booking_booking_id", selectedBooking.booking_id)
            .neq("tb_status", "Cancelled");
        }
      } else {
        // CREATE
        const { error } = await supabase.from("booking").insert([
          {
            customer_cust_id: Number(customerId),
            booking_date: bookingDateInstant,
            booking_status: bookingStatus,
            booking_type: bookingType,
            created_by: currentUserEmail,
            date_created: now,
            updated_by_: currentUserEmail,
            date_updated: now,
          },
        ]);

        if (error) throw error;
      }

      await fetchData();
      setIsModalOpen(false);
    } catch (err: any) {
      console.error("Save error:", err);
      setFormError(err.message || "Failed to save booking.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedBooking) return;
    setIsSaving(true);
    try {
      const { error } = await supabase.from("booking").delete().eq("booking_id", selectedBooking.booking_id);
      if (error) throw error;
      await fetchData();
      setIsDeleteOpen(false);
    } catch (err: any) {
      console.error("Delete error:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const dateValidation = validateDateRange(dateFrom, dateTo);

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter !== "All" && b.booking_status !== statusFilter) return false;
    if (dateValidation.valid && (dateFrom || dateTo)) {
      const bDateStr = b.booking_date ? instantToMauritiusParts(b.booking_date).dateStr : "";
      if (dateFrom && bDateStr < dateFrom) return false;
      if (dateTo && bDateStr > dateTo) return false;
    }
    const custName = `${b.customer?.cust_fname || ""} ${b.customer?.cust_lname || ""}`.toLowerCase();
    const search = searchTerm.toLowerCase();
    return custName.includes(search) || String(b.booking_id).includes(search) || b.booking_type.toLowerCase().includes(search);
  });

  const pagination = usePagination(filteredBookings, {
    defaultPageSize: 10,
    resetKey: `${searchTerm}|${statusFilter}|${dateFrom}|${dateTo}`,
  });

  const hasActiveFilters = Boolean(searchTerm || statusFilter !== "All" || dateFrom || dateTo);

  const bookingMarkers: Record<string, CalendarDayMarker> = {};
  for (const b of bookings) {
    if (!b.booking_date) continue;
    const dStr = instantToMauritiusParts(b.booking_date).dateStr;
    const tone: CalendarDotTone =
      b.booking_status === "Confirmed" || b.booking_status === "Checked Out"
        ? "emerald"
        : b.booking_status === "Checked In"
        ? "blue"
        : b.booking_status === "Cancelled"
        ? "slate"
        : b.booking_status === "No Show"
        ? "purple"
        : "amber";
    if (!bookingMarkers[dStr]) {
      bookingMarkers[dStr] = { count: 1, dots: [tone] };
    } else {
      bookingMarkers[dStr].count += 1;
      if ((bookingMarkers[dStr].dots?.length || 0) < 3) {
        bookingMarkers[dStr].dots?.push(tone);
      }
    }
  }

  const selectedDayBookings = bookings.filter((b) => {
    if (!b.booking_date) return false;
    return instantToMauritiusParts(b.booking_date).dateStr === selectedCalendarDate;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Guest Bookings</h1>
          <p className="text-slate-500 text-sm">
            {isAdmin
              ? "Manage hotel reservations, booking board types, and statuses."
              : "View guest reservations, inspect dossiers, handle No Show updates, and trigger guest-requested cancellations."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                viewMode === "list" ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-white"
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                viewMode === "calendar" ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-white"
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" /> Calendar
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={filteredBookings.length === 0}
            onClick={() => {
              const { exportedCount, filename } = downloadCsv("hbaoms-bookings", filteredBookings, [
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
                { header: "Board Type", value: (b) => b.booking_type || "" },
                { header: "Adults", value: (b) => b.num_adults ?? 1 },
                { header: "Children", value: (b) => b.num_children ?? 0 },
                { header: "Status", value: (b) => b.booking_status || "" },
                { header: "Cancellation Reason", value: (b) => b.cancellation_reason || "" },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} booking(s) to ${filename}.`,
              });
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>

          {isAdmin && (
            <Button onClick={handleOpenAdd} variant="gold" className="gap-2">
              <Plus className="h-4 w-4" /> New Booking
            </Button>
          )}
        </div>
      </div>

      <ErrorBanner message={loadError} onRetry={fetchData} onDismiss={() => setLoadError("")} />

      {viewMode === "calendar" ? (
        <MonthCalendar
          selectedDate={selectedCalendarDate}
          onSelectDate={setSelectedCalendarDate}
          dayMarkers={bookingMarkers}
          detailTitle={`Bookings Created on ${selectedCalendarDate}`}
          legendItems={[
            { label: "Confirmed", colorClass: "bg-emerald-500" },
            { label: "Checked In", colorClass: "bg-blue-600" },
            { label: "Pending", colorClass: "bg-amber-500" },
            { label: "Cancelled", colorClass: "bg-slate-400" },
          ]}
          detailContent={
            selectedDayBookings.length === 0 ? (
              <EmptyState
                title="No bookings on this date"
                description="Select a highlighted date on the calendar to inspect reservations."
              />
            ) : (
              <div className="space-y-2.5">
                {selectedDayBookings.map((b) => (
                  <div
                    key={b.booking_id}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-navy-900">
                        #{b.booking_id} -{" "}
                        {b.customer ? `${b.customer.cust_fname} ${b.customer.cust_lname}` : "Guest"}
                      </div>
                      <div className="text-slate-500">Board Plan: {b.booking_type}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={b.booking_status} />
                      <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                        <Link href={`/admin/bookings/${b.booking_id}`}>View</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          }
        />
      ) : (
        <>

      {/* Filter Bar */}
      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search by customer name, ID or board type..."
        statusOptions={BOOKING_STATUS_FILTERS.map((s) => ({
          value: s,
          label: s,
          count: s === "All" ? bookings.length : bookings.filter((b) => b.booking_status === s).length,
        }))}
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        dateRange={{
          from: dateFrom,
          to: dateTo,
          onFromChange: setDateFrom,
          onToChange: setDateTo,
          label: "Booking Date",
        }}
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setSearchTerm("");
          setStatusFilter("All");
          setDateFrom("");
          setDateTo("");
        }}
      />

      {/* Loading Skeleton */}
      {loading ? (
        <SkeletonTable rows={5} columns={7} />
      ) : (
        <>
          {/* Desktop Table view */}
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Booking Date</th>
                  <th className="px-4 py-3">Board Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No bookings found.
                    </td>
                  </tr>
                ) : (
                  pagination.pageItems.map((b) => (
                    <tr key={b.booking_id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-navy-900">#{b.booking_id}</td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {b.customer ? `${b.customer.cust_fname} ${b.customer.cust_lname}` : "N/A"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(b.booking_date)}</td>
                      <td className="px-4 py-3 font-semibold text-gold-600">{b.booking_type}</td>
                      <td className="px-4 py-3"><StatusBadge status={b.booking_status} /></td>
                      <td className="px-4 py-3 text-xs text-slate-500">{b.created_by || "System"}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <Button asChild variant="ghost" size="sm" title="View Full Booking Details">
                          <Link href={`/admin/bookings/${b.booking_id}`}>
                            <Eye className="h-4 w-4 text-gold-600" />
                          </Link>
                        </Button>
                        {b.booking_status === "Confirmed" && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyBookingId === b.booking_id}
                            onClick={() => handleMarkNoShow(b)}
                            className="text-xs border-slate-300 text-slate-700"
                            title="Mark Confirmed Booking as No Show"
                          >
                            No Show
                          </Button>
                        )}
                        <Button
            variant="outline"
            size="sm"
            disabled={filteredBookings.length === 0}
            onClick={() => {
              const { exportedCount, filename } = downloadCsv("hbaoms-bookings", filteredBookings, [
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
                { header: "Board Type", value: (b) => b.booking_type || "" },
                { header: "Adults", value: (b) => b.num_adults ?? 1 },
                { header: "Children", value: (b) => b.num_children ?? 0 },
                { header: "Status", value: (b) => b.booking_status || "" },
                { header: "Cancellation Reason", value: (b) => b.cancellation_reason || "" },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} booking(s) to ${filename}.`,
              });
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>

          {isAdmin && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(b)} title="Edit Booking">
                              <Edit className="h-4 w-4 text-slate-600" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleOpenDelete(b)} title="Delete Booking">
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card fallback */}
          <div className="md:hidden space-y-4">
            {pagination.pageItems.map((b) => (
              <div key={b.booking_id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="font-mono font-bold text-xs text-gold-600">#{b.booking_id}</span>
                    <h3 className="font-bold text-navy-900 text-base">
                      {b.customer ? `${b.customer.cust_fname} ${b.customer.cust_lname}` : "Unknown Guest"}
                    </h3>
                  </div>
                  <StatusBadge status={b.booking_status} />
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div><strong className="text-slate-700">Date:</strong> {formatDate(b.booking_date)}</div>
                  <div><strong className="text-slate-700">Type:</strong> {b.booking_type}</div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/bookings/${b.booking_id}`}>View</Link>
                  </Button>
                  {b.booking_status === "Confirmed" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyBookingId === b.booking_id}
                      onClick={() => handleMarkNoShow(b)}
                    >
                      No Show
                    </Button>
                  )}
                  <Button
            variant="outline"
            size="sm"
            disabled={filteredBookings.length === 0}
            onClick={() => {
              const { exportedCount, filename } = downloadCsv("hbaoms-bookings", filteredBookings, [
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
                { header: "Board Type", value: (b) => b.booking_type || "" },
                { header: "Adults", value: (b) => b.num_adults ?? 1 },
                { header: "Children", value: (b) => b.num_children ?? 0 },
                { header: "Status", value: (b) => b.booking_status || "" },
                { header: "Cancellation Reason", value: (b) => b.cancellation_reason || "" },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} booking(s) to ${filename}.`,
              });
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>

          {isAdmin && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => handleOpenEdit(b)}>Edit</Button>
                      <Button variant="destructive" size="sm" onClick={() => handleOpenDelete(b)}>Delete</Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Pagination
            page={pagination.page}
            pageSize={pagination.pageSize}
            pageCount={pagination.pageCount}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            itemLabel="bookings"
          />
        </>
      )}
      </>
      )}

      {/* Add / Edit Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md w-full">
          <DialogHeader>
            <DialogTitle>{selectedBooking ? "Edit Booking" : "Create New Reservation"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {formError && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{formError}</p>}
            
            <div className="space-y-2">
              <Label>Select Customer *</Label>
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose customer..." />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.cust_id} value={String(c.cust_id)}>
                      {c.cust_fname} {c.cust_lname} ({c.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Booking Date *</Label>
              <Input
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Board Type *</Label>
                <Select value={bookingType} onValueChange={(val: any) => setBookingType(val)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RO">RO (Room Only)</SelectItem>
                    <SelectItem value="HB">HB (Half Board)</SelectItem>
                    <SelectItem value="FB">FB (Full Board)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Booking Status *</Label>
                <Select value={bookingStatus} onValueChange={(val: any) => setBookingStatus(val)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Confirmed">Confirmed</SelectItem>
                    <SelectItem value="Checked In">Checked In</SelectItem>
                    <SelectItem value="Checked Out">Checked Out</SelectItem>
                    <SelectItem value="No Show">No Show</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="gold" disabled={isSaving}>
                {isSaving ? "Saving..." : selectedBooking ? "Update Booking" : "Create Booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Delete</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Are you sure you want to delete booking <strong>#{selectedBooking?.booking_id}</strong>?
          </p>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isSaving}>
              {isSaving ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
