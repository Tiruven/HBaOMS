// components/staff/FilterBar.tsx
"use client";

import React, { useEffect, useRef } from "react";
import { Search, RotateCcw, Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { sanitizeSearchInput, validateDateRange } from "@/lib/staffValidation";

export interface FilterStatusOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterDateRangeProps {
  from: string;
  to: string;
  onFromChange: (val: string) => void;
  onToChange: (val: string) => void;
  label?: string;
}

interface FilterBarProps {
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  statusOptions?: FilterStatusOption[];
  statusValue?: string;
  onStatusChange?: (val: string) => void;
  dateRange?: FilterDateRangeProps;
  extraControls?: React.ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  statusOptions,
  statusValue = "All",
  onStatusChange,
  dateRange,
  extraControls,
  onReset,
  hasActiveFilters = false,
  className,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Allow '/' to focus search quickly without hijacking typing inside form fields
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const activeTag = target?.tagName?.toUpperCase();
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const dateValidation = dateRange
    ? validateDateRange(dateRange.from, dateRange.to)
    : { valid: true, error: null };

  return (
    <div
      className={cn(
        "sticky top-0 z-10 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 shadow-sm space-y-3",
        className
      )}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Search Input with '/' shortcut */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <Input
            ref={inputRef}
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(event) => onSearchChange(sanitizeSearchInput(event.target.value))}
            className="pl-9 pr-9 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 h-9 text-sm focus-visible:ring-gold-500"
            aria-label={searchPlaceholder}
          />
          <kbd
            title="Press / to focus search"
            className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-2 h-5 min-w-[1.25rem] px-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-300"
          >
            /
          </kbd>
        </div>

        {/* Date Range + Extra Controls + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          {dateRange && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {dateRange.label && (
                <span className="inline-flex items-center gap-1 text-slate-500 font-medium mr-1">
                  <Calendar className="h-3.5 w-3.5 text-gold-600" aria-hidden="true" />
                  {dateRange.label}:
                </span>
              )}
              <Input
                type="date"
                aria-label="Start date"
                value={dateRange.from}
                onChange={(e) => dateRange.onFromChange(e.target.value)}
                className="h-9 w-36 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
              />
              <span className="text-slate-400">to</span>
              <Input
                type="date"
                aria-label="End date"
                value={dateRange.to}
                onChange={(e) => dateRange.onToChange(e.target.value)}
                className="h-9 w-36 bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs"
              />
            </div>
          )}

          {extraControls}

          {onReset && hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="h-9 text-xs text-slate-600 hover:text-navy-900 dark:text-slate-300 dark:hover:text-white gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </div>

      {/* Status Chips */}
      {statusOptions && statusOptions.length > 0 && onStatusChange && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status filter">
          {statusOptions.map((opt) => {
            const active = statusValue === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStatusChange(opt.value)}
                aria-pressed={active}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-semibold border transition-colors focus:outline-none focus:ring-2 focus:ring-gold-500",
                  active
                    ? "bg-navy-900 text-white border-navy-900 dark:bg-gold-500 dark:text-slate-950 dark:border-gold-500"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700"
                )}
              >
                {opt.label}
                {typeof opt.count === "number" ? ` (${opt.count})` : ""}
              </button>
            );
          })}
        </div>
      )}

      {/* Date Range Validation Error */}
      {!dateValidation.valid && dateValidation.error && (
        <p className="text-xs font-semibold text-red-600" role="alert">
          {dateValidation.error}
        </p>
      )}
    </div>
  );
};
