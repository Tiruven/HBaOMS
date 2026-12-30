// components/admin/dashboard/DashboardTooltip.tsx
"use client";

import React from "react";
import { cn } from "@/lib/utils";

export const DASHBOARD_HOVER_DIM_CLASS = "opacity-45";
export const DASHBOARD_CARD_TRANSITION = "transition-all duration-200 ease-out";

export type TooltipTone = "default" | "positive" | "negative" | "warning";

export interface DashboardTooltipRow {
  label: string;
  value: string;
  tone?: TooltipTone;
}

interface DashboardTooltipProps {
  title: string;
  subtitle?: string;
  rows: DashboardTooltipRow[];
  footer?: string;
  className?: string;
}

const TONE_CLASSES: Record<TooltipTone, string> = {
  default: "text-slate-50",
  positive: "text-emerald-300",
  negative: "text-rose-300",
  warning: "text-amber-300",
};

export const DashboardTooltip: React.FC<DashboardTooltipProps> = ({
  title,
  subtitle,
  rows,
  footer,
  className,
}) => {
  return (
    <div
      role="tooltip"
      className={cn(
        "pointer-events-none z-30 min-w-[180px] rounded-xl border border-slate-700/90 bg-slate-900 px-3 py-2.5 text-xs text-slate-50 shadow-xl dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100",
        className
      )}
    >
      <div className="mb-1.5 border-b border-slate-700/80 pb-1.5">
        <div className="font-semibold leading-tight text-white">{title}</div>
        {subtitle && (
          <div className="mt-0.5 text-[10px] font-medium text-slate-400">
            {subtitle}
          </div>
        )}
      </div>

      <div className="space-y-1">
        {rows.map((row, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="text-[11px] text-slate-300">{row.label}</span>
            <span
              className={cn(
                "text-[11px] font-semibold tabular-nums",
                TONE_CLASSES[row.tone || "default"]
              )}
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>

      {footer && (
        <div className="mt-2 border-t border-slate-700/80 pt-1.5 text-[10px] font-medium text-amber-300">
          {footer}
        </div>
      )}
    </div>
  );
};
