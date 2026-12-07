// components/staff/MonthCalendar.tsx
"use client";

import React, { useEffect, useState, useMemo } from "react";
import { DayPicker, type DayButtonProps } from "react-day-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  MAURITIUS_TIMEZONE,
  mauritiusToInstant,
  instantToMauritiusParts,
  mauritiusToday,
} from "@/lib/time";

export type CalendarDotTone = "amber" | "blue" | "emerald" | "red" | "purple" | "slate";

export interface CalendarDayMarker {
  count: number;
  dots?: CalendarDotTone[];
}

interface MonthCalendarProps {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  dayMarkers?: Record<string, CalendarDayMarker>;
  detailTitle?: string;
  detailContent?: React.ReactNode;
  legendItems?: { label: string; colorClass: string }[];
  className?: string;
}

const DOT_COLOR_CLASS: Record<CalendarDotTone, string> = {
  amber: "bg-amber-500",
  blue: "bg-blue-600",
  emerald: "bg-emerald-500",
  red: "bg-red-600",
  purple: "bg-purple-600",
  slate: "bg-slate-400",
};

export const MonthCalendar: React.FC<MonthCalendarProps> = ({
  selectedDate,
  onSelectDate,
  dayMarkers = {},
  detailTitle,
  detailContent,
  legendItems,
  className,
}) => {
  const [mounted, setMounted] = useState(false);
  const safeSelected = selectedDate || mauritiusToday();

  const selectedAsDate = useMemo(
    () => new Date(mauritiusToInstant(safeSelected, "12:00")),
    [safeSelected]
  );

  const [monthDate, setMonthDate] = useState<Date>(selectedAsDate);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMonthDate(selectedAsDate);
  }, [selectedAsDate]);

  const CustomDayButton = (props: DayButtonProps) => {
    const { day, modifiers, className: _btnClassName, children, ...rest } = props;
    const dateKey = instantToMauritiusParts(day.date).dateStr;
    const marker = dayMarkers[dateKey];
    const dots = marker?.dots ? marker.dots.slice(0, 3) : [];
    const isSelected = Boolean(modifiers?.selected);
    const isToday = Boolean(modifiers?.today);
    const isOutside = Boolean(modifiers?.outside);

    return (
      <button
        {...rest}
        className={cn(
          "relative flex flex-col items-center justify-center h-10 w-full rounded-lg text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-gold-500",
          isSelected && isToday
            ? "bg-navy-900 text-white ring-2 ring-gold-500 ring-inset hover:bg-navy-800 hover:text-white shadow-sm"
            : isSelected
            ? "bg-navy-900 text-white hover:bg-navy-800 hover:text-white shadow-sm"
            : isToday
            ? "bg-gold-100/70 text-navy-900 ring-2 ring-gold-500 ring-inset font-extrabold hover:bg-gold-100 hover:text-navy-900"
            : "bg-transparent text-navy-900 hover:bg-slate-100 hover:text-navy-900",
          isOutside && !isSelected && "opacity-40"
        )}
      >
        <span className="leading-none">{children}</span>
        {marker && marker.count > 0 && (
          <span className="flex items-center gap-0.5 mt-0.5" aria-hidden="true">
            {dots.length > 0 ? (
              dots.map((tone, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    isSelected ? "bg-gold-300" : DOT_COLOR_CLASS[tone]
                  )}
                />
              ))
            ) : (
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  isSelected ? "bg-gold-300" : "bg-navy-500"
                )}
              />
            )}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className={cn("grid grid-cols-1 lg:grid-cols-12 gap-6 items-start", className)}>
      <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        {!mounted ? (
          <Skeleton className="h-72 w-full rounded-lg" />
        ) : (
          <div className="staff-month-calendar flex flex-col items-center">
            <DayPicker
              mode="single"
              timeZone={MAURITIUS_TIMEZONE}
              month={monthDate}
              onMonthChange={setMonthDate}
              selected={selectedAsDate}
              onSelect={(date) => {
                if (date) {
                  onSelectDate(instantToMauritiusParts(date).dateStr);
                }
              }}
              showOutsideDays
              components={{ DayButton: CustomDayButton }}
              classNames={{
                root: "w-full select-none text-sm",
                months: "w-full",
                month: "w-full space-y-3",
                month_caption: "flex items-center justify-between px-1 pb-2",
                caption_label: "text-sm font-bold text-navy-900",
                nav: "flex items-center gap-1",
                button_previous:
                  "h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100",
                button_next:
                  "h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100",
                month_grid: "w-full border-collapse",
                weekdays: "grid grid-cols-7 text-center mb-1",
                weekday: "text-[11px] font-bold uppercase text-slate-400 py-1",
                week: "grid grid-cols-7 gap-1 mt-1",
                day: "p-0.5 text-center",
                day_button: "",
                selected: "",
                today: "",
                outside: "",
              }}
            />

            {legendItems && legendItems.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 w-full flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                {legendItems.map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 rounded-full", item.colorClass)} />
                    {item.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 shadow-sm min-h-[280px]">
        {detailTitle && (
          <div className="pb-3 mb-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-navy-900">{detailTitle}</h3>
            <span className="text-[11px] font-mono text-slate-500">{safeSelected}</span>
          </div>
        )}
        {detailContent}
      </div>
    </div>
  );
};
