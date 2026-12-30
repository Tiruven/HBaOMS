// components/customer/PricingBadge.tsx
import React from "react";
import { formatCurrency } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface PricingBadgeProps {
  basePrice: number;
  rateOverride?: number | null;
  reason?: string | null;
}

export const PricingBadge: React.FC<PricingBadgeProps> = ({ basePrice, rateOverride, reason }) => {
  if (!rateOverride || rateOverride === 0) {
    return (
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
        <span className="text-lg font-extrabold text-[#1A202C] dark:text-slate-100 tracking-tight leading-tight whitespace-nowrap">
          {formatCurrency(basePrice)}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">/ night</span>
      </div>
    );
  }

  const effectivePrice = Math.round(basePrice * (1 + rateOverride / 100));
  const isSurcharge = rateOverride > 0;
  const fullLabel = `${isSurcharge ? `+${rateOverride}%` : `${rateOverride}%`}${reason ? ` (${reason})` : ""}`;

  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
        <span className="text-lg font-extrabold text-[#1A202C] dark:text-slate-100 tracking-tight leading-tight whitespace-nowrap">
          {formatCurrency(effectivePrice)}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">/ night</span>
        <span className="text-xs text-slate-400 dark:text-slate-500 line-through font-medium whitespace-nowrap">
          {formatCurrency(basePrice)}
        </span>
      </div>
      <Badge
        title={fullLabel}
        className={`max-w-full truncate text-[10px] py-0.5 px-2 leading-tight font-semibold ${isSurcharge
          ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700/60"
          : "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800"
          }`}
      >
        <span className="truncate">{fullLabel}</span>
      </Badge>
    </div>
  );
};
