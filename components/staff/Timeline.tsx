// components/staff/Timeline.tsx
"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { getStatusStyle } from "@/lib/statusStyles";
import { StatusBadge } from "./StatusBadge";
import { EmptyState } from "./EmptyState";

export type TimelineDotTone =
  | "amber"
  | "blue"
  | "emerald"
  | "red"
  | "purple"
  | "slate"
  | "gold";

const DOT_TONES: Record<TimelineDotTone, string> = {
  amber: "bg-amber-500",
  blue: "bg-blue-600",
  emerald: "bg-emerald-500",
  red: "bg-red-600",
  purple: "bg-purple-600",
  slate: "bg-slate-400",
  gold: "bg-gold-500",
};

export interface TimelineItem {
  id: string | number;
  timeLabel: string;
  title: string;
  subtitle?: string;
  status?: string | null;
  statusLabel?: string;
  dotTone?: TimelineDotTone;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}

interface TimelineProps {
  items: TimelineItem[];
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export const Timeline: React.FC<TimelineProps> = ({
  items,
  emptyTitle = "No scheduled items",
  emptyDescription = "Nothing is scheduled for the selected window.",
  className,
}) => {
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} className={className} />;
  }

  return (
    <ol className={cn("relative space-y-3", className)}>
      {items.map((item, idx) => {
        const dotClass = item.dotTone
          ? DOT_TONES[item.dotTone]
          : item.status
          ? getStatusStyle(item.status).dotClass
          : "bg-navy-500";
        const isLast = idx === items.length - 1;

        return (
          <li key={item.id} className="relative flex items-start gap-3">
            {/* Time column */}
            <div className="w-16 sm:w-20 shrink-0 pt-1 text-right">
              <span className="text-[11px] font-mono font-bold text-slate-600">
                {item.timeLabel}
              </span>
            </div>

            {/* Line + dot */}
            <div className="relative flex flex-col items-center pt-1.5">
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full ring-4 ring-white shrink-0 z-10",
                  dotClass
                )}
              />
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="w-px flex-1 bg-slate-200 mt-1 min-h-[1.75rem]"
                />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0 p-3 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-navy-900 truncate">
                    {item.title}
                  </span>
                  {item.badge}
                  {item.status && (
                    <StatusBadge status={item.status} labelOverride={item.statusLabel} />
                  )}
                </div>
                {item.subtitle && (
                  <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                )}
              </div>
              {item.action && <div className="shrink-0 flex items-center gap-2">{item.action}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
};
