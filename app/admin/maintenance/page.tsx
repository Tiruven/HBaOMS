// app/admin/maintenance/page.tsx
"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useStaffRole } from "@/lib/roleContext";
import { formatDate } from "@/lib/utils";
import { mauritiusToday, instantToMauritiusParts } from "@/lib/time";
import { validateDateRange, validateMaxLength } from "@/lib/staffValidation";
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
import { Textarea } from "@/components/ui/textarea";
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
  Edit,
  AlertTriangle,
  Wrench,
  Calendar as CalendarIcon,
  List,
  Download,
} from "lucide-react";
import { downloadCsv } from "@/lib/csvExport";

const MAINT_STATUS_FILTERS = ["All", "Pending", "In Progress", "Completed", "Cancelled"];

export default function MaintenancePage() {
  const { role } = useStaffRole();
  const { toast } = useToast();
  const canWrite = role === "Admin" || role === "Maintenance Supervisor";

  const [requests, setRequests] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [blockedAlerts, setBlockedAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(mauritiusToday());
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [priorityFilter, setPriorityFilter] = useState<string>("All");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedMR, setSelectedMR] = useState<any | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form
  const [roomId, setRoomId] = useState<string>("");
  const [mrDesc, setMrDesc] = useState<string>("");
  const [priority, setPriority] = useState<"Low" | "Medium" | "High" | "Urgent">("Medium");
  const [requestStatus, setRequestStatus] = useState<"Pending" | "In Progress" | "Completed" | "Cancelled">("Pending");
  const [requestDate, setRequestDate] = useState<string>("");
  const [formError, setFormError] = useState<string>("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/operations/maintenance", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to fetch maintenance requests");
      setRequests(json.requests || []);
      setRooms(json.rooms || []);
      setBlockedAlerts(json.blockedRoomAlerts || []);
    } catch (err: any) {
      setLoadError(err.message || "Failed to fetch maintenance requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenAdd = () => {
    setSelectedMR(null);
    setRoomId(rooms.length > 0 ? String(rooms[0].room_id) : "");
    setMrDesc("");
    setPriority("Medium");
    setRequestStatus("Pending");
    setRequestDate(mauritiusToday());
    setFormError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (mr: any) => {
    setSelectedMR(mr);
    setRoomId(String(mr.room_room_id));
    setMrDesc(mr.mr_desc || "");
    setPriority(mr.priority);
    const normalizedStatus =
      mr.request_status === "Open"
        ? "Pending"
        : mr.request_status === "Resolved"
        ? "Completed"
        : mr.request_status;
    setRequestStatus(normalizedStatus);
    setRequestDate(mr.request_date ? instantToMauritiusParts(mr.request_date).dateStr : mauritiusToday());
    setFormError("");
    setIsModalOpen(true);
  };

  const handleInlineUpdate = async (
    maintenanceId: number,
    updates: { status?: string; priority?: string }
  ) => {
    try {
      const res = await fetch("/api/operations/maintenance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenanceId, ...updates }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      toast({
        variant: "success",
        description: `Ticket #${maintenanceId} updated. Room status is now "${json.roomStatus}".`,
      });
      await fetchData();
    } catch (err: any) {
      toast({ variant: "error", description: err.message || "Update failed" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!roomId || !mrDesc.trim()) {
      setFormError("Please select a room and enter a description.");
      return;
    }
    const lenError = validateMaxLength(mrDesc, 500, "Description");
    if (lenError) {
      setFormError(lenError);
      return;
    }

    setIsSaving(true);
    try {
      if (selectedMR) {
        const res = await fetch("/api/operations/maintenance", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            maintenanceId: selectedMR.maintenance_id || selectedMR.mr_id,
            roomId: Number(roomId),
            description: mrDesc.trim(),
            priority,
            status: requestStatus,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to update ticket");
        toast({
          variant: "success",
          description: `Ticket updated. Room #${roomId} status is now "${json.roomStatus}".`,
        });
      } else {
        const res = await fetch("/api/operations/maintenance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: Number(roomId),
            description: mrDesc.trim(),
            priority,
            status: requestStatus,
            requestDate,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to create ticket");
        toast({
          variant: "success",
          description: `Ticket created and logged under your staff account. Room #${roomId} status: "${json.roomStatus}".`,
        });
      }

      await fetchData();
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || "Failed to save maintenance ticket.");
    } finally {
      setIsSaving(false);
    }
  };

  const normalizeMaintStatus = (s: string) =>
    s === "Open" ? "Pending" : s === "Resolved" ? "Completed" : s;

  const dateValidation = validateDateRange(dateFrom, dateTo);

  const filtered = requests.filter((r) => {
    const normalized = normalizeMaintStatus(r.request_status || "Pending");
    if (statusFilter !== "All" && normalized !== statusFilter) return false;
    if (priorityFilter !== "All" && r.priority !== priorityFilter) return false;
    if (dateValidation.valid && (dateFrom || dateTo)) {
      const rDateStr = r.request_date ? instantToMauritiusParts(r.request_date).dateStr : "";
      if (dateFrom && rDateStr < dateFrom) return false;
      if (dateTo && rDateStr > dateTo) return false;
    }
    const search = searchTerm.toLowerCase();
    const id = String(r.maintenance_id || r.mr_id || "");
    const roomInfo = `room ${r.room_room_id} ${r.room?.room_desc || ""}`.toLowerCase();
    return id.includes(search) || roomInfo.includes(search) || (r.mr_desc || "").toLowerCase().includes(search);
  });

  const pagination = usePagination(filtered, {
    defaultPageSize: 10,
    resetKey: `${searchTerm}|${statusFilter}|${priorityFilter}|${dateFrom}|${dateTo}`,
  });

  const hasActiveFilters = Boolean(
    searchTerm || statusFilter !== "All" || priorityFilter !== "All" || dateFrom || dateTo
  );

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case "Urgent":
        return <Badge className="bg-red-600 text-white">Urgent (Blocks Room)</Badge>;
      case "High":
        return <Badge className="bg-orange-500 text-white">High (Blocks Room)</Badge>;
      case "Medium":
        return <Badge className="bg-blue-500 text-white">Medium</Badge>;
      case "Low":
        return <Badge className="bg-slate-500 text-white">Low</Badge>;
      default:
        return <Badge variant="outline">{p}</Badge>;
    }
  };

  const isOverdueTicket = (r: any) => {
    const st = normalizeMaintStatus(r.request_status || "Pending");
    if (st !== "Pending" && st !== "In Progress") return false;
    const ref = r.date_created || r.request_date;
    if (!ref) return false;
    const ageHours = (Date.now() - new Date(ref).getTime()) / 3_600_000;
    return (r.priority === "Urgent" && ageHours > 24) || (r.priority === "High" && ageHours > 72);
  };

  const maintMarkers: Record<string, CalendarDayMarker> = {};
  for (const r of requests) {
    if (!r.request_date) continue;
    const dStr = instantToMauritiusParts(r.request_date).dateStr;
    const overdue = isOverdueTicket(r);
    const tone: CalendarDotTone = overdue
      ? "red"
      : normalizeMaintStatus(r.request_status) === "Completed"
      ? "emerald"
      : "amber";
    if (!maintMarkers[dStr]) {
      maintMarkers[dStr] = { count: 1, dots: [tone] };
    } else {
      maintMarkers[dStr].count += 1;
      if (overdue && !maintMarkers[dStr].dots?.includes("red")) {
        maintMarkers[dStr].dots = ["red", ...(maintMarkers[dStr].dots || []).slice(0, 2)];
      } else if ((maintMarkers[dStr].dots?.length || 0) < 3) {
        maintMarkers[dStr].dots?.push(tone);
      }
    }
  }

  const selectedDayTickets = requests.filter((r) => {
    if (!r.request_date) return false;
    return instantToMauritiusParts(r.request_date).dateStr === selectedCalendarDate;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Maintenance Requests</h1>
          <p className="text-slate-500 text-sm">
            High and Urgent open tickets set the room to Maintenance (blocked from sale). Low and Medium do not block rooms.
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
            disabled={filtered.length === 0}
            onClick={() => {
              const { exportedCount, filename } = downloadCsv("hbaoms-maintenance", filtered, [
                { header: "Ticket ID", value: (m) => m.maintenance_id || m.mr_id },
                { header: "Request Date", value: (m) => formatDate(m.request_date) },
                { header: "Room ID", value: (m) => m.room_room_id },
                { header: "Room Name", value: (m) => m.room?.room_desc || `Room #${m.room_room_id}` },
                { header: "Priority", value: (m) => m.priority || "" },
                { header: "Status", value: (m) => normalizeMaintStatus(m.request_status || "Pending") },
                { header: "Description", value: (m) => m.mr_desc || "" },
                { header: "Reported By", value: (m) => m.created_by || "" },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} maintenance ticket(s) to ${filename}.`,
              });
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canWrite && (
            <Button onClick={handleOpenAdd} variant="gold" className="gap-2">
              <Plus className="h-4 w-4" /> Create Ticket
            </Button>
          )}
        </div>
      </div>

      {blockedAlerts.length > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl text-xs space-y-1">
          <div className="font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600" /> Active Guest Impact Alert
          </div>
          {blockedAlerts.map((a) => (
            <div key={`${a.roomId}-${a.bookingId}`}>
              Room #{a.roomId} is blocked in Maintenance while Guest {a.guestName} (Booking #{a.bookingId}) is {a.situation}. Reception is alerted.
            </div>
          ))}
        </div>
      )}

      <ErrorBanner message={loadError} onRetry={fetchData} onDismiss={() => setLoadError("")} />

      {viewMode === "calendar" ? (
        <MonthCalendar
          selectedDate={selectedCalendarDate}
          onSelectDate={setSelectedCalendarDate}
          dayMarkers={maintMarkers}
          detailTitle={`Tickets Reported on ${selectedCalendarDate}`}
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
              <div className="space-y-2.5">
                {selectedDayTickets.map((r) => {
                  const ticketId = Number(r.maintenance_id || r.mr_id);
                  const currentStatus = normalizeMaintStatus(r.request_status || "Pending");
                  const overdue = isOverdueTicket(r);
                  return (
                    <div
                      key={ticketId}
                      className={`p-3 rounded-lg border space-y-2 text-xs ${
                        overdue ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-navy-900">
                            #{ticketId} - Room #{r.room_room_id}
                          </span>
                          <StatusBadge status={r.priority} />
                          {overdue && <Badge className="bg-red-600 text-white text-[10px]">Overdue</Badge>}
                        </div>
                        {canWrite ? (
                          <Select
                            value={currentStatus}
                            onValueChange={(val) => handleInlineUpdate(ticketId, { status: val })}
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
                        ) : (
                          <StatusBadge status={currentStatus} />
                        )}
                      </div>
                      <p className="text-slate-600">{r.mr_desc}</p>
                    </div>
                  );
                })}
              </div>
            )
          }
        />
      ) : (
        <>

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search by Ticket ID, Room, or description..."
        statusOptions={MAINT_STATUS_FILTERS.map((st) => ({
          value: st,
          label: st,
          count:
            st === "All"
              ? requests.length
              : requests.filter((r) => normalizeMaintStatus(r.request_status || "Pending") === st).length,
        }))}
        statusValue={statusFilter}
        onStatusChange={setStatusFilter}
        dateRange={{
          from: dateFrom,
          to: dateTo,
          onFromChange: setDateFrom,
          onToChange: setDateTo,
          label: "Reported",
        }}
        extraControls={
          <Select value={priorityFilter} onValueChange={setPriorityFilter}>
            <SelectTrigger className="w-36 bg-white h-9 text-xs font-semibold">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Priorities</SelectItem>
              <SelectItem value="Urgent">Urgent</SelectItem>
              <SelectItem value="High">High</SelectItem>
              <SelectItem value="Medium">Medium</SelectItem>
              <SelectItem value="Low">Low</SelectItem>
            </SelectContent>
          </Select>
        }
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setSearchTerm("");
          setStatusFilter("All");
          setPriorityFilter("All");
          setDateFrom("");
          setDateTo("");
        }}
      />

      {loading ? (
        <SkeletonTable rows={5} columns={7} />
      ) : (
        <div className="space-y-4">
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Room & Description</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Room Availability</th>
                  <th className="px-4 py-3">Logged By (Staff)</th>
                  {canWrite && <th className="px-4 py-3 text-right">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No maintenance tickets found.
                    </td>
                  </tr>
                ) : (
                  pagination.pageItems.map((r) => {
                    const ticketId = Number(r.maintenance_id || r.mr_id);
                    const currentStatus = normalizeMaintStatus(r.request_status || "Pending");
                    const staffLabel = r.staff
                      ? `${r.staff.staff_fname} ${r.staff.staff_lname}`
                      : r.created_by || "System";

                    return (
                      <tr key={ticketId} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-mono font-bold text-navy-900">#{ticketId}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">
                            Room #{r.room_room_id} {r.room?.room_desc ? `(${r.room.room_desc})` : ""}
                          </div>
                          <div className="text-xs text-slate-500 max-w-xs">{r.mr_desc}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{formatDate(r.request_date)}</div>
                        </td>
                        <td className="px-4 py-3">
                          {canWrite ? (
                            <Select
                              value={r.priority}
                              onValueChange={(val) => handleInlineUpdate(ticketId, { priority: val })}
                            >
                              <SelectTrigger className="h-8 w-44 text-xs">
                                <SelectValue>{getPriorityBadge(r.priority)}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Low">Low (Does Not Block)</SelectItem>
                                <SelectItem value="Medium">Medium (Does Not Block)</SelectItem>
                                <SelectItem value="High">High (Blocks Room)</SelectItem>
                                <SelectItem value="Urgent">Urgent (Blocks Room)</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            getPriorityBadge(r.priority)
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {canWrite ? (
                            <Select
                              value={currentStatus}
                              onValueChange={(val) => handleInlineUpdate(ticketId, { status: val })}
                            >
                              <SelectTrigger className="h-8 w-36 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Pending">Pending</SelectItem>
                                <SelectItem value="In Progress">In Progress</SelectItem>
                                <SelectItem value="Completed">Completed</SelectItem>
                                <SelectItem value="Cancelled">Cancelled</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <StatusBadge status={currentStatus} />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={r.room?.room_status || "Available"} />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <div>{staffLabel}</div>
                          {r.staff?.is_active === "N" && (
                            <Badge variant="outline" className="text-[10px] text-slate-400 mt-0.5">
                              Inactive Staff
                            </Badge>
                          )}
                        </td>
                        <Button
            variant="outline"
            size="sm"
            disabled={filtered.length === 0}
            onClick={() => {
              const { exportedCount, filename } = downloadCsv("hbaoms-maintenance", filtered, [
                { header: "Ticket ID", value: (m) => m.maintenance_id || m.mr_id },
                { header: "Request Date", value: (m) => formatDate(m.request_date) },
                { header: "Room ID", value: (m) => m.room_room_id },
                { header: "Room Name", value: (m) => m.room?.room_desc || `Room #${m.room_room_id}` },
                { header: "Priority", value: (m) => m.priority || "" },
                { header: "Status", value: (m) => normalizeMaintStatus(m.request_status || "Pending") },
                { header: "Description", value: (m) => m.mr_desc || "" },
                { header: "Reported By", value: (m) => m.created_by || "" },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} maintenance ticket(s) to ${filename}.`,
              });
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canWrite && (
                          <td className="px-4 py-3 text-right">
                            <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(r)}>
                              <Edit className="h-4 w-4 text-slate-600" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {pagination.pageItems.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-slate-400 text-sm">
                No maintenance tickets found.
              </div>
            ) : (
              pagination.pageItems.map((r) => {
                const ticketId = Number(r.maintenance_id || r.mr_id);
                const currentStatus = normalizeMaintStatus(r.request_status || "Pending");
                return (
                  <div key={ticketId} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-navy-900">
                        #{ticketId} - Room #{r.room_room_id}
                      </span>
                      <StatusBadge status={currentStatus} />
                    </div>
                    <p className="text-xs text-slate-600">{r.mr_desc}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      {getPriorityBadge(r.priority)}
                      <Button
            variant="outline"
            size="sm"
            disabled={filtered.length === 0}
            onClick={() => {
              const { exportedCount, filename } = downloadCsv("hbaoms-maintenance", filtered, [
                { header: "Ticket ID", value: (m) => m.maintenance_id || m.mr_id },
                { header: "Request Date", value: (m) => formatDate(m.request_date) },
                { header: "Room ID", value: (m) => m.room_room_id },
                { header: "Room Name", value: (m) => m.room?.room_desc || `Room #${m.room_room_id}` },
                { header: "Priority", value: (m) => m.priority || "" },
                { header: "Status", value: (m) => normalizeMaintStatus(m.request_status || "Pending") },
                { header: "Description", value: (m) => m.mr_desc || "" },
                { header: "Reported By", value: (m) => m.created_by || "" },
              ]);
              toast({
                variant: "success",
                description: `Exported ${exportedCount} maintenance ticket(s) to ${filename}.`,
              });
            }}
            className="gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canWrite && (
                        <Button variant="outline" size="sm" onClick={() => handleOpenEdit(r)} className="h-7 text-xs">
                          Edit
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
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
            itemLabel="tickets"
          />
        </div>
      )}
      </>
      )}

      {/* Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md w-full">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-gold-500" />
              {selectedMR ? "Edit Maintenance Ticket" : "Create Maintenance Ticket"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {formError && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{formError}</p>}

            <div className="space-y-2">
              <Label>Select Room *</Label>
              <Select value={roomId} onValueChange={setRoomId}>
                <SelectTrigger><SelectValue placeholder="Choose room..." /></SelectTrigger>
                <SelectContent>
                  {rooms.map((r) => (
                    <SelectItem key={r.room_id} value={String(r.room_id)}>
                      Room #{r.room_id} ({r.room_status}) {r.room_desc ? `- ${r.room_desc}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Description of Issue *</Label>
              <Textarea
                rows={3}
                placeholder="e.g. AC compressor leaking water..."
                value={mrDesc}
                onChange={(e) => setMrDesc(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Priority *</Label>
                <Select value={priority} onValueChange={(val: any) => setPriority(val)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low (Non-blocking)</SelectItem>
                    <SelectItem value="Medium">Medium (Non-blocking)</SelectItem>
                    <SelectItem value="High">High (Blocks Room)</SelectItem>
                    <SelectItem value="Urgent">Urgent (Blocks Room)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Status *</Label>
                <Select value={requestStatus} onValueChange={(val: any) => setRequestStatus(val)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="In Progress">In Progress</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {!selectedMR && (
              <div className="space-y-2">
                <Label>Request Date *</Label>
                <Input type="date" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} required />
              </div>
            )}

            <div className="p-2.5 rounded bg-slate-50 border text-[11px] text-slate-500">
              Staff member ID and audit trail are recorded automatically from your active session on the server.
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="gold" disabled={isSaving}>
                {isSaving ? "Saving..." : selectedMR ? "Update Ticket" : "Save Ticket"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
