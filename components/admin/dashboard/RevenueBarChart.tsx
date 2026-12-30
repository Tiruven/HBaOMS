// components/admin/dashboard/RevenueBarChart.tsx
"use client";

import React, { useMemo, useState } from "react";
import { cn, formatCurrency } from "@/lib/utils";
import {
  DASHBOARD_CARD_TRANSITION,
  DASHBOARD_HOVER_DIM_CLASS,
  DashboardTooltip,
  TooltipTone,
} from "./DashboardTooltip";

export interface MonthlyRevenuePoint {
  monthKey: string; // e.g. "2026-04"
  month: string; // e.g. "Apr"
  yearLabel: string; // e.g. "Apr 2026"
  amount: number; // exact MUR total
  paymentCount: number; // count of payments in month
  priorMonthDeltaPercent: number | null; // % change vs previous month (null if prior month was 0 or index 0)
}

interface RevenueBarChartProps {
  data: MonthlyRevenuePoint[];
}

// Compute a clean rounded Y-axis ceiling so gridlines sit at neat intervals
function computeNiceMax(rawMax: number): number {
  if (rawMax <= 0) return 1000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceFactor = 10;
  if (normalized <= 1) niceFactor = 1;
  else if (normalized <= 2) niceFactor = 2;
  else if (normalized <= 2.5) niceFactor = 2.5;
  else if (normalized <= 5) niceFactor = 5;
  else if (normalized <= 7.5) niceFactor = 7.5;
  return niceFactor * magnitude;
}

function formatCompactTick(value: number): string {
  if (value === 0) return "0";
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function getDeltaMeta(
  point: MonthlyRevenuePoint,
  index: number
): { label: string; tone: TooltipTone } {
  if (point.priorMonthDeltaPercent === null) {
    if (index === 0) return { label: "Baseline month", tone: "default" };
    return point.amount > 0
      ? { label: "No prior baseline", tone: "warning" }
      : { label: "No change", tone: "default" };
  }
  const rounded = point.priorMonthDeltaPercent.toFixed(1);
  if (point.priorMonthDeltaPercent > 0) {
    return { label: `+${rounded}%`, tone: "positive" };
  }
  if (point.priorMonthDeltaPercent < 0) {
    return { label: `${rounded}%`, tone: "negative" };
  }
  return { label: "0.0%", tone: "default" };
}

export const RevenueBarChart: React.FC<RevenueBarChartProps> = ({ data }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const totalRevenue = useMemo(
    () => data.reduce((sum, item) => sum + item.amount, 0),
    [data]
  );

  const niceMax = useMemo(() => {
    const rawMax = Math.max(...data.map((d) => d.amount), 0);
    return computeNiceMax(rawMax);
  }, [data]);

  // Top-to-bottom horizontal gridlines (100%, 75%, 50%, 25%, 0%)
  const gridTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => ratio * niceMax);

  if (data.length === 0 || totalRevenue === 0) {
    return (
      <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-center dark:border-slate-800 dark:bg-slate-900/40">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          No payments recorded in the last 12 months.
        </p>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
          Monthly payment totals in MUR will appear here once transactions are logged.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-64 w-full flex-col justify-between">
      {/* Main plot area with fixed height so percentage bar heights resolve reliably */}
      <div className="relative flex h-52 w-full gap-2 pt-3">
        {/* Y-axis labels */}
        <div className="flex h-full w-10 shrink-0 flex-col justify-between pb-0.5 text-right text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
          {gridTicks.map((tick, idx) => (
            <span key={idx} className="leading-none">
              {formatCompactTick(tick)}
            </span>
          ))}
        </div>

        {/* Gridlines + bar columns */}
        <div className="relative flex-1 border-b border-slate-200 dark:border-slate-700/80">
          {/* Subtle horizontal gridlines */}
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            {gridTicks.slice(0, -1).map((_, idx) => (
              <div
                key={idx}
                className="w-full border-t border-dashed border-slate-200/80 dark:border-slate-800"
              />
            ))}
            <div className="w-full" />
          </div>

          {/* Bars container with explicit h-full so child % heights render accurately */}
          <div
            className="relative z-10 flex h-full items-end justify-between gap-1 px-1 sm:gap-2"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {data.map((point, index) => {
              const isHovered = hoveredIndex === index;
              const isDimmed = hoveredIndex !== null && !isHovered;
              const rawPercent = niceMax > 0 ? (point.amount / niceMax) * 100 : 0;
              const barHeightStyle =
                point.amount > 0 ? `${Math.max(rawPercent, 3)}%` : "2px";

              const deltaMeta = getDeltaMeta(point, index);
              const paymentLabel =
                point.paymentCount === 1
                  ? "1 payment"
                  : `${point.paymentCount} payments`;

              // Clamp tooltip horizontal alignment on outer months so it stays inside the card
              const tooltipPositionClass =
                index <= 1
                  ? "left-0"
                  : index >= data.length - 2
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2";

              return (
                <div
                  key={point.monthKey}
                  tabIndex={0}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onFocus={() => setHoveredIndex(index)}
                  onBlur={() => setHoveredIndex(null)}
                  className="relative flex h-full flex-1 flex-col items-center justify-end outline-none"
                  aria-label={`${point.yearLabel}: ${formatCurrency(point.amount)}, ${paymentLabel}`}
                >
                  {isHovered && (
                    <DashboardTooltip
                      title={point.yearLabel}
                      subtitle="Monthly payment total"
                      rows={[
                        { label: "Total", value: formatCurrency(point.amount) },
                        {
                          label: "vs prior mo.",
                          value: deltaMeta.label,
                          tone: deltaMeta.tone,
                        },
                        { label: "Volume", value: paymentLabel },
                      ]}
                      className={cn(
                        "absolute -top-2 -translate-y-full",
                        tooltipPositionClass
                      )}
                    />
                  )}

                  <div
                    style={{ height: barHeightStyle }}
                    className={cn(
                      "w-full max-w-[34px] rounded-t-md",
                      DASHBOARD_CARD_TRANSITION,
                      point.amount > 0
                        ? "bg-gradient-to-t from-amber-600 to-amber-400 dark:from-amber-500 dark:to-amber-300"
                        : "bg-slate-200 dark:bg-slate-700",
                      isHovered &&
                        "-translate-y-0.5 brightness-110 ring-2 ring-amber-400/60 dark:ring-amber-300/60",
                      isDimmed && DASHBOARD_HOVER_DIM_CLASS
                    )}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* X-axis month labels */}
      <div className="flex items-center gap-2 pt-2">
        <div className="w-10 shrink-0" />
        <div className="flex flex-1 justify-between gap-1 px-1 text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400 sm:gap-2 sm:text-xs">
          {data.map((point, index) => {
            const isHovered = hoveredIndex === index;
            return (
              <span
                key={point.monthKey}
                className={cn(
                  "flex-1 truncate text-center transition-colors",
                  isHovered
                    ? "font-bold text-amber-700 dark:text-amber-300"
                    : "text-slate-500 dark:text-slate-400"
                )}
              >
                {point.month}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
