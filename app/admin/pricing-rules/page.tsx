// app/admin/pricing-rules/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { supabase } from "@/lib/supabaseClient";
import { PricingRule, RoomType } from "@/lib/types";
import { formatDate, formatCurrency } from "@/lib/utils";
import { normalizePricingRuleDate } from "@/lib/searchUtils";
import {
  nowInstant,
  mauritiusToday,
  addDaysToMauritiusDate,
  startOfMauritiusDay,
  endOfMauritiusDay,
} from "@/lib/time";
import { SkeletonTable } from "@/components/shared/SkeletonTable";
import { Pagination, usePagination } from "@/components/staff";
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
import { Plus, Search, Trash2, Edit, Tag, AlertTriangle, RotateCcw, CheckCircle2, Percent } from "lucide-react";
import { RefundRatesPanel } from "@/components/admin/RefundRatesPanel";

export default function PricingRulesPage() {
  const { user } = useUser();
  const [activeTab, setActiveTab] = useState<"pricing" | "refunds">("pricing");
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>("");

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState<boolean>(false);
  const [isRevertOpen, setIsRevertOpen] = useState<boolean>(false);
  const [revertNotice, setRevertNotice] = useState<string>("");
  const [selectedPR, setSelectedPR] = useState<PricingRule | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Form
  const [roomTypeId, setRoomTypeId] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [rateOverride, setRateOverride] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [inlineError, setInlineError] = useState<string>("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [prRes, rtRes] = await Promise.all([
        supabase.from("pricing_rule").select("*, room_type(*)").order("pr_id", { ascending: false }),
        supabase.from("room_type").select("*").order("type", { ascending: true }),
      ]);

      if (prRes.data) setRules(prRes.data);
      if (rtRes.data) setRoomTypes(rtRes.data);
    } catch (err) {
      console.error("Fetch pricing rules error:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAdd = () => {
    setSelectedPR(null);
    setRoomTypeId(roomTypes.length > 0 ? String(roomTypes[0].room_type_id) : "");
    const today = mauritiusToday();
    const nextWeek = addDaysToMauritiusDate(today, 7);
    setStartDate(today);
    setEndDate(nextWeek);
    setRateOverride("20");
    setReason("Peak Season Surcharge");
    setInlineError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (pr: PricingRule) => {
    setSelectedPR(pr);
    setRoomTypeId(String(pr.room_type_room_type_id));
    setStartDate(normalizePricingRuleDate(pr.start_date));
    setEndDate(normalizePricingRuleDate(pr.end_date));
    setRateOverride(String(pr.rate_override));
    setReason(pr.reason || "");
    setInlineError("");
    setIsModalOpen(true);
  };

  const handleOpenDelete = (pr: PricingRule) => {
    setSelectedPR(pr);
    setIsDeleteOpen(true);
  };

  const handleOpenRevert = (pr: PricingRule) => {
    setSelectedPR(pr);
    setIsRevertOpen(true);
  };

  const handleRevertToOriginal = async () => {
    if (!selectedPR) return;
    setIsSaving(true);
    setRevertNotice("");
    try {
      const basePrice = Number(selectedPR.room_type?.price || 0);
      const roomTypeLabel = selectedPR.room_type?.type || "Room Type";
      const { error } = await supabase.from("pricing_rule").delete().eq("pr_id", selectedPR.pr_id);
      if (error) throw error;
      await fetchData();
      setIsRevertOpen(false);
      setIsModalOpen(false);
      setRevertNotice(
        `Reverted ${roomTypeLabel} to original base price (${formatCurrency(basePrice)}) by cancelling override #${selectedPR.pr_id}.`
      );
    } catch (err: any) {
      console.error("Revert PR error:", err);
      setInlineError(err.message || "Failed to revert pricing rule.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError("");

    const numRate = parseFloat(rateOverride);
    if (!roomTypeId) {
      setInlineError("Please select a room type.");
      return;
    }
    if (!startDate || !endDate) {
      setInlineError("Start date and end date are required.");
      return;
    }
    if (endDate < startDate) {
      setInlineError("End date must be on or after start date.");
      return;
    }
    // Rate override must stay strictly within (-100%, 100%) and non-zero
    if (isNaN(numRate) || numRate === 0) {
      setInlineError("Rate override percentage cannot be zero.");
      return;
    }
    if (numRate >= 100) {
      setInlineError("Rate override must be less than 100% (cannot be 100% or higher).");
      return;
    }
    if (numRate <= -100) {
      setInlineError("Rate override must be greater than -100% (cannot be -100% or lower).");
      return;
    }

    // Application validation: detect overlapping date range for the same room_type_id
    try {
      const { data: existingRules, error: queryError } = await supabase
        .from("pricing_rule")
        .select("*")
        .eq("room_type_room_type_id", Number(roomTypeId));

      if (queryError) throw queryError;

      const hasOverlap = (existingRules || []).some((r) => {
        if (selectedPR && r.pr_id === selectedPR.pr_id) return false;
        const rStart = normalizePricingRuleDate(r.start_date);
        const rEnd = normalizePricingRuleDate(r.end_date);
        return startDate <= rEnd && endDate >= rStart;
      });

      if (hasOverlap) {
        setInlineError(`Date range overlap detected! An active pricing rule already exists for this room type in the selected window.`);
        return;
      }

      setIsSaving(true);
      const currentUserEmail = user?.primaryEmailAddress?.emailAddress || "admin@hbaoms.com";
      const now = nowInstant();

      const startInstant = startOfMauritiusDay(startDate);
      const endInstant = endOfMauritiusDay(endDate);

      if (selectedPR) {
        const { error } = await supabase
          .from("pricing_rule")
          .update({
            room_type_room_type_id: Number(roomTypeId),
            start_date: startInstant,
            end_date: endInstant,
            rate_override: numRate,
            reason,
            updated_by_: currentUserEmail,
            date_updated: now,
          })
          .eq("pr_id", selectedPR.pr_id);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("pricing_rule").insert([
          {
            room_type_room_type_id: Number(roomTypeId),
            start_date: startInstant,
            end_date: endInstant,
            rate_override: numRate,
            reason,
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
      console.error("Save PR error:", err);
      setInlineError(err.message || "Failed to save pricing rule.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedPR) return;
    setIsSaving(true);
    try {
      const { error } = await supabase.from("pricing_rule").delete().eq("pr_id", selectedPR.pr_id);
      if (error) throw error;
      await fetchData();
      setIsDeleteOpen(false);
    } catch (err) {
      console.error("Delete PR error:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const filtered = rules.filter((r) => {
    const search = searchTerm.toLowerCase();
    const typeName = (r.room_type?.type || "").toLowerCase();
    return String(r.pr_id).includes(search) || typeName.includes(search) || (r.reason || "").toLowerCase().includes(search);
  });

  const pagination = usePagination(filtered, {
    defaultPageSize: 10,
    resetKey: searchTerm,
  });

  const formatOverride = (rate: number) => {
    const prefix = rate > 0 ? "+" : "";
    return `${prefix}${rate}%`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Pricing Rules &amp; Refund Rates</h1>
          <p className="text-slate-500 text-sm">Configure seasonal price multipliers (+30%, -20%) and cancellation refund tiers.</p>
        </div>
        {activeTab === "pricing" && (
          <Button onClick={handleOpenAdd} variant="gold" className="gap-2">
            <Plus className="h-4 w-4" /> Add Pricing Rule
          </Button>
        )}
      </div>

      {/* Tab Switcher */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("pricing")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            activeTab === "pricing"
              ? "bg-navy-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Tag className="h-3.5 w-3.5" /> Seasonal Rate Overrides
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("refunds")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition ${
            activeTab === "refunds"
              ? "bg-navy-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Percent className="h-3.5 w-3.5" /> Cancellation Refund Rates
        </button>
      </div>

      {activeTab === "refunds" ? (
        <RefundRatesPanel />
      ) : (
      <>
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Search by Room Type or reason..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9 bg-white"
        />
      </div>

      {revertNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{revertNotice}</span>
          </div>
          <button type="button" onClick={() => setRevertNotice("")} className="text-emerald-700 font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <SkeletonTable rows={5} columns={7} />
      ) : (
        <>
          <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Rule ID</th>
                  <th className="px-4 py-3">Room Type</th>
                  <th className="px-4 py-3">Start Date</th>
                  <th className="px-4 py-3">End Date</th>
                  <th className="px-4 py-3">Override %</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Created By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No pricing rules defined.
                    </td>
                  </tr>
                ) : (
                  pagination.pageItems.map((r) => (
                    <tr key={r.pr_id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-mono font-bold text-navy-900">#{r.pr_id}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{r.room_type?.type || "Standard"}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(r.start_date)}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(r.end_date)}</td>
                      <td className="px-4 py-3 font-bold">
                        <div className="flex flex-col gap-0.5">
                          <Badge
                            className={`w-fit ${r.rate_override > 0 ? "bg-amber-500 text-white" : "bg-emerald-500 text-white"}`}
                          >
                            {formatOverride(r.rate_override)}
                          </Badge>
                          {r.room_type?.price ? (
                            <span className="text-[11px] font-normal text-slate-500">
                              {formatCurrency(r.room_type.price)} →{" "}
                              <strong className="text-navy-900">
                                {formatCurrency(r.room_type.price * (1 + r.rate_override / 100))}
                              </strong>
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 text-xs max-w-xs truncate">{r.reason || "-"}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{r.created_by || "System"}</td>
                      <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenRevert(r)}
                          className="gap-1 text-xs h-8 text-amber-700 border-amber-300 hover:bg-amber-50"
                          title="Cancel override and revert to original base price"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Revert
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(r)} title="Edit Rule">
                          <Edit className="h-4 w-4 text-slate-600" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleOpenDelete(r)} title="Delete Rule">
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-4">
            {pagination.pageItems.map((r) => (
              <div key={r.pr_id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-navy-900">{r.room_type?.type}</span>
                  <Badge className={r.rate_override > 0 ? "bg-amber-500 text-white" : "bg-emerald-500 text-white"}>
                    {formatOverride(r.rate_override)}
                  </Badge>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div><strong>Window:</strong> {formatDate(r.start_date)} to {formatDate(r.end_date)}</div>
                  <div><strong>Reason:</strong> {r.reason || "-"}</div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenRevert(r)}
                    className="gap-1 text-amber-700 border-amber-300 hover:bg-amber-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Revert Price
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleOpenEdit(r)}>Edit</Button>
                  <Button variant="destructive" size="sm" onClick={() => handleOpenDelete(r)}>Delete</Button>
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
            itemLabel="pricing rules"
          />
        </>
      )}

      {/* Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md w-full">
          <DialogHeader>
            <DialogTitle>{selectedPR ? "Edit Pricing Rule" : "Add Pricing Rule"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            {inlineError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Validation Error</strong>
                  {inlineError}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Target Room Type *</Label>
              <Select value={roomTypeId} onValueChange={setRoomTypeId}>
                <SelectTrigger><SelectValue placeholder="Choose room type..." /></SelectTrigger>
                <SelectContent>
                  {roomTypes.map((rt) => (
                    <SelectItem key={rt.room_type_id} value={String(rt.room_type_id)}>
                      {rt.type} (Base Price: MUR {rt.price})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Date *</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>End Date *</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Rate Override % (-99% to +99%, excluding 0%) *</Label>
              <Input
                type="number"
                step="1"
                min={-99}
                max={99}
                placeholder="e.g. 25 or -15"
                value={rateOverride}
                onChange={(e) => setRateOverride(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Reason / Event Description</Label>
              <Input
                placeholder="e.g. Christmas Peak Season"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            <DialogFooter className="pt-4 flex flex-wrap gap-2 sm:justify-between">
              <div>
                {selectedPR && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenRevert(selectedPR)}
                    className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Revert to Original
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                <Button type="submit" variant="gold" disabled={isSaving}>
                  {isSaving ? "Saving..." : selectedPR ? "Update Rule" : "Save Rule"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Delete Pricing Rule</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Delete pricing rule <strong>#{selectedPR?.pr_id}</strong> for {selectedPR?.room_type?.type}?
          </p>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isSaving}>
              {isSaving ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revert to Original Price Dialog */}
      <Dialog open={isRevertOpen} onOpenChange={setIsRevertOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revert to Original Base Price</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm text-slate-600">
            <p>
              Cancel pricing override <strong>#{selectedPR?.pr_id}</strong> ({selectedPR ? formatOverride(selectedPR.rate_override) : ""}) for{" "}
              <strong>{selectedPR?.room_type?.type}</strong>?
            </p>
            {selectedPR?.room_type?.price ? (
              <p className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                Room rate will immediately revert from{" "}
                <strong>{formatCurrency(selectedPR.room_type.price * (1 + selectedPR.rate_override / 100))}</strong> back to the original base price of{" "}
                <strong>{formatCurrency(selectedPR.room_type.price)}</strong> per night.
              </p>
            ) : null}
          </div>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setIsRevertOpen(false)}>Cancel</Button>
            <Button variant="gold" onClick={handleRevertToOriginal} disabled={isSaving} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" />
              {isSaving ? "Reverting..." : "Confirm Revert"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}
    </div>
  );
}
