// components/staff/CalendarStrip.tsx
"use client";

import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  mauritiusToday,
  addDaysToMauritiusDate,
  instantToMauritiusParts,
} from "@/lib/time";

export interface CalendarStripDayMetric {
  primary?: number;
  secondary?: number;
  primaryLabel?: string;
  secondaryLabel?: string;
  alert?: boolean;
}

interface CalendarStripProps {
  startDate?: string;
  days?: number;
  selectedDate: string | null;
  onSelectDate: (dateStr: string | null) => void;
  allowClear?: boolean;
  allowNavigate?: boolean;
  dayMetrics?: Record<string, CalendarStripDayMetric>;
  legend?: {
    primaryLabel: string;
    secondaryLabel?: string;
  };
  className?: string;
}

const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function getDayLabelParts(dateStr: string) {
  const parts = instantToMauritiusParts(`${dateStr}T12:00:00+04:00`);
  return {
    weekday: SHORT_WEEKDAYS[parts.dayOfWeek] || "",
    dayNum: parts.day,
    month: SHORT_MONTHS[parts.month - 1] || "",
  };
}

export const CalendarStrip: React.FC<CalendarStripProps> = ({
  startDate,
  days = 7,
  selectedDate,
  onSelectDate,
  allowClear = true,
  allowNavigate = true,
  dayMetrics = {},
  legend,
  className,
}) => {
  const safeDays = Math.min(14, Math.max(1, Math.trunc(days)));
  const todayStr = mauritiusToday();
  const [windowStart, setWindowStart] = useState<string>(startDate || todayStr);

  useEffect(() => {
    if (startDate) {
      setWindowStart(startDate);
    }
  }, [startDate]);

  const dayList = Array.from({ length: safeDays }, (_, i) =>
    addDaysToMauritiusDate(windowStart, i)
  );

  const handleToggleDay = (dateStr: string) => {
    if (selectedDate === dateStr) {
      if (allowClear) {
        onSelectDate(null);
      }
    } else {
      onSelectDate(dateStr);
    }
  };

  return (
    <div
      className={cn(
        "bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm space-y-3",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-navy-900">
          <Calendar className="h-4 w-4 text-gold-600" aria-hidden="true" />
          <span>{safeDays}-Day Schedule</span>
          {legend && (
            <div className="hidden sm:flex items-center gap-3 ml-2 text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-blue-600" />
                {legend.primaryLabel}
              </span>
              {legend.secondaryLabel && (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  {legend.secondaryLabel}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {allowClear && selectedDate !== null && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onSelectDate(null)}
              className="h-7 px-2 text-xs text-slate-600"
            >
              Show All
            </Button>
          )}
          {allowNavigate && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWindowStart((prev) => addDaysToMauritiusDate(prev, -safeDays))}
                aria-label="Previous days"
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setWindowStart(todayStr);
                  onSelectDate(todayStr);
                }}
                className="h-7 px-2.5 text-xs font-semibold"
              >
                Today
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWindowStart((prev) => addDaysToMauritiusDate(prev, safeDays))}
                aria-label="Next days"
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div
        className={cn(
          "grid gap-2",
          safeDays <= 3
            ? "grid-cols-3"
            : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7"
        )}
      >
        {dayList.map((dateStr) => {
          const { weekday, dayNum, month } = getDayLabelParts(dateStr);
          const isToday = dateStr === todayStr;
          const isSelected = selectedDate === dateStr;
          const metric = dayMetrics[dateStr];
          const primaryCount = metric?.primary ?? 0;
          const secondaryCount = metric?.secondary;

          return (
            <button
              key={dateStr}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleToggleDay(dateStr)}
              className={cn(
                "flex flex-col items-start justify-between p-2.5 rounded-xl border text-left transition-all focus:outline-none focus:ring-2 focus:ring-gold-500",
                isSelected
                  ? "bg-navy-900 text-white border-navy-900 shadow-sm"
                  : isToday
                  ? "bg-gold-100/50 border-gold-500 text-navy-900 hover:bg-gold-100"
                  : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-white hover:border-slate-300"
              )}
            >
              <div className="w-full flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "text-[11px] font-bold uppercase tracking-wide",
                    isSelected ? "text-gold-300" : "text-slate-500"
                  )}
                >
                  {weekday}
                </span>
                {isToday && (
                  <span
                    className={cn(
                      "text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full",
                      isSelected
                        ? "bg-gold-500 text-navy-900"
                        : "bg-gold-500/20 text-gold-700"
                    )}
                  >
                    Today
                  </span>
                )}
              </div>

              <div className="mt-0.5 text-sm font-extrabold">
                {dayNum} <span className="text-xs font-semibold opacity-75">{month}</span>
              </div>

              <div className="mt-2 w-full flex flex-wrap items-center gap-1">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold",
                    isSelected
                      ? "bg-white/15 text-white"
                      : metric?.alert
                      ? "bg-red-100 text-red-700"
                      : "bg-blue-50 text-blue-700"
                  )}
                >
                  {primaryCount}
                  {metric?.primaryLabel ? ` ${metric.primaryLabel}` : ""}
                </span>

                {typeof secondaryCount === "number" && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold",
                      isSelected
                        ? "bg-gold-500/25 text-gold-300"
                        : "bg-amber-50 text-amber-800"
                    )}
                  >
                    {secondaryCount}
                    {metric?.secondaryLabel ? ` ${metric.secondaryLabel}` : ""}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
