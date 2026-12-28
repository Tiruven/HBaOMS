// components/admin/RefundRatesPanel.tsx
"use client";

import React, { useEffect, useState, useCallback } from "react";
import { RefundPolicyRule } from "@/lib/types";
import {
  DEFAULT_REFUND_POLICIES,
  REFUND_PRESETS,
  applyBulkRefundAdjustment,
  formatTierWindowHint,
  getCanonicalTierLabel,
  validateRefundPolicyRules,
  type RefundBulkMode,
  type RefundBulkScope,
  type RefundPresetKey,
} from "@/lib/refundPolicy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  BedDouble,
  Compass,
} from "lucide-react";

export const RefundRatesPanel: React.FC = () => {
  const [policies, setPolicies] = useState<RefundPolicyRule[]>(DEFAULT_REFUND_POLICIES);
  const [usingDefaults, setUsingDefaults] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  // Bulk adjustment controls
  const [bulkScope, setBulkScope] = useState<RefundBulkScope>("all");
  const [bulkMode, setBulkMode] = useState<RefundBulkMode>("preset");
  const [bulkPreset, setBulkPreset] = useState<RefundPresetKey>("standard");
  const [bulkFlatPercent, setBulkFlatPercent] = useState<string>("50");
  const [bulkDeltaPercent, setBulkDeltaPercent] = useState<string>("-10");

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/refund-policies", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load refund policies.");
      setPolicies(data.policies || DEFAULT_REFUND_POLICIES);
      setUsingDefaults(Boolean(data.usingDefaults));
    } catch (err: any) {
      setErrorMsg(err.message || "Error loading refund policies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPolicies();
  }, [loadPolicies]);

  const updatePolicyField = (
    tierKey: string,
    field: "min_threshold" | "refund_percent",
    rawValue: string
  ) => {
    const parsed = rawValue === "" ? 0 : Math.trunc(Number(rawValue));
    setPolicies((prev) =>
      prev.map((p) => (p.tier_key === tierKey ? { ...p, [field]: parsed } : p))
    );
    setSuccessMsg("");
  };

  const handleApplyBulkPreview = () => {
    setErrorMsg("");
    const next = applyBulkRefundAdjustment(policies, {
      scope: bulkScope,
      mode: bulkMode,
      preset: bulkPreset,
      flatPercent: Number(bulkFlatPercent) || 0,
      deltaPercent: Number(bulkDeltaPercent) || 0,
    });
    setPolicies(next);
    setSuccessMsg("Bulk adjustment applied to draft. Click 'Save All Refund Rates' to persist.");
  };

  const handleResetDefaults = () => {
    setPolicies(DEFAULT_REFUND_POLICIES.map((p) => ({ ...p })));
    setErrorMsg("");
    setSuccessMsg("Loaded default HBaOMS refund rates into draft. Click 'Save All Refund Rates' to persist.");
  };

  const liveValidation = validateRefundPolicyRules(policies);

  const handleSaveAll = async () => {
    if (!liveValidation.valid) {
      setErrorMsg(liveValidation.error || "Please fix tier ordering errors before saving.");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await fetch("/api/refund-policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: policies }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save refund policies.");
      setPolicies(data.policies || policies);
      setUsingDefaults(false);
      setSuccessMsg("All cancellation refund rates saved and active for new cancellations.");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save refund policies.");
    } finally {
      setSaving(false);
    }
  };

  const roomTiers = policies
    .filter((p) => p.item_category === "room")
    .sort((a, b) => a.sort_order - b.sort_order);

  const serviceTripTiers = policies
    .filter((p) => p.item_category !== "room")
    .sort((a, b) => a.item_category.localeCompare(b.item_category) || a.sort_order - b.sort_order);

  const categoryLabel = (cat: RefundPolicyRule["item_category"]) => {
    switch (cat) {
      case "scheduled_service":
        return "Scheduled Service";
      case "trip":
        return "Excursion Trip";
      case "on_demand_service":
        return "On-Demand Service";
      default:
        return "Room";
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
        Loading cancellation refund policies...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {usingDefaults && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-bold">Using System Default Refund Rates</strong>
            <span>
              Run <code className="font-mono bg-amber-100 px-1 rounded">database/v9_additional_features.sql</code> in Supabase to create the{" "}
              <code className="font-mono bg-amber-100 px-1 rounded">refund_policy</code> table so custom rates persist.
            </span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!liveValidation.valid && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs flex items-start gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-bold">Invalid Tier Ordering</strong>
            <span>{liveValidation.error}</span>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Bulk Change Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-gold-600" />
            <h2 className="font-bold text-navy-900 text-sm">Bulk Refund Rate Change</h2>
          </div>
          <span className="text-xs text-slate-500">
            Preview changes across Rooms, Services, or Trips before saving.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1.5">
            <Label className="text-xs">Apply To</Label>
            <Select value={bulkScope} onValueChange={(v) => setBulkScope(v as RefundBulkScope)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Policies (Rooms, Services &amp; Trips)</SelectItem>
                <SelectItem value="room">Rooms Only</SelectItem>
                <SelectItem value="service_trip">Services &amp; Trips Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Adjustment Mode</Label>
            <Select value={bulkMode} onValueChange={(v) => setBulkMode(v as RefundBulkMode)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="preset">Apply Policy Preset</SelectItem>
                <SelectItem value="set_percent">Set Flat Refund %</SelectItem>
                <SelectItem value="delta">Adjust by +/- %</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {bulkMode === "preset" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Preset</Label>
              <Select value={bulkPreset} onValueChange={(v) => setBulkPreset(v as RefundPresetKey)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(REFUND_PRESETS) as RefundPresetKey[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {REFUND_PRESETS[key].label} ({REFUND_PRESETS[key].description})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {bulkMode === "set_percent" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Flat Refund % (0–100)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={bulkFlatPercent}
                onChange={(e) => setBulkFlatPercent(e.target.value)}
              />
            </div>
          )}

          {bulkMode === "delta" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Delta % (e.g. -10 or +15)</Label>
              <Input
                type="number"
                min={-100}
                max={100}
                value={bulkDeltaPercent}
                onChange={(e) => setBulkDeltaPercent(e.target.value)}
              />
            </div>
          )}

          <Button type="button" variant="outline" onClick={handleApplyBulkPreview} className="gap-1.5 border-gold-500 text-gold-700 hover:bg-gold-100/60">
            <SlidersHorizontal className="h-4 w-4" /> Apply Bulk Preview
          </Button>
        </div>
      </div>

      {/* Room Cancellation Tiers */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <BedDouble className="h-4 w-4 text-gold-600" />
          <h3 className="font-bold text-navy-900 text-sm">Room Cancellation Refund Tiers</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Tier Name</th>
                <th className="px-4 py-3 w-44">Min Days Before Check-In</th>
                <th className="px-4 py-3 w-40">Refund % (0–100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {roomTiers.map((tier) => (
                <tr key={tier.tier_key}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-800">
                      {getCanonicalTierLabel(tier.tier_key, tier.tier_label)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Applies: {formatTierWindowHint(tier, roomTiers)} before check-in
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Input
                      type="number"
                      min={0}
                      value={tier.min_threshold}
                      onChange={(e) => updatePolicyField(tier.tier_key, "min_threshold", e.target.value)}
                      className="w-28 h-9"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={tier.refund_percent}
                        onChange={(e) => updatePolicyField(tier.tier_key, "refund_percent", e.target.value)}
                        className="w-24 h-9"
                      />
                      <span className="text-xs font-semibold text-slate-500">%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Services & Excursion Trips Tiers */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <Compass className="h-4 w-4 text-gold-600" />
          <h3 className="font-bold text-navy-900 text-sm">Services &amp; Excursion Trips Refund Tiers</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-slate-600 uppercase text-[11px] font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 w-44">Category</th>
                <th className="px-4 py-3">Tier Name</th>
                <th className="px-4 py-3 w-44">Min Hours Before Start</th>
                <th className="px-4 py-3 w-40">Refund % (0–100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {serviceTripTiers.map((tier) => {
                const sameCategory = serviceTripTiers.filter(
                  (t) => t.item_category === tier.item_category
                );
                return (
                <tr key={tier.tier_key}>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className="text-[11px] font-semibold">
                      {categoryLabel(tier.item_category)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-800">
                      {getCanonicalTierLabel(tier.tier_key, tier.tier_label)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Applies: {formatTierWindowHint(tier, sameCategory)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {tier.threshold_unit === "status" ? (
                      <span className="text-xs text-slate-400 italic">Before service starts</span>
                    ) : (
                      <Input
                        type="number"
                        min={0}
                        value={tier.min_threshold}
                        onChange={(e) => updatePolicyField(tier.tier_key, "min_threshold", e.target.value)}
                        className="w-28 h-9"
                      />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={tier.refund_percent}
                        onChange={(e) => updatePolicyField(tier.tier_key, "refund_percent", e.target.value)}
                        className="w-24 h-9"
                      />
                      <span className="text-xs font-semibold text-slate-500">%</span>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Button type="button" variant="outline" onClick={handleResetDefaults} className="gap-1.5">
          <RotateCcw className="h-4 w-4" /> Reset to System Defaults
        </Button>
        <Button type="button" variant="gold" onClick={handleSaveAll} disabled={saving || !liveValidation.valid} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? "Saving..." : "Save All Refund Rates"}
        </Button>
      </div>
    </div>
  );
};
