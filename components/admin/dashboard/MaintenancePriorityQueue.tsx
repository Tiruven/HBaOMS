// components/admin/dashboard/MaintenancePriorityQueue.tsx
"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AlertOctagon, DoorClosed } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DASHBOARD_CARD_TRANSITION,
  DASHBOARD_HOVER_DIM_CLASS,
  DashboardTooltip,
} from "./DashboardTooltip";

export interface MaintenancePriorityRow {
  priority: "Urgent" | "High" | "Medium" | "Low";
  count: number;
  sharePercent: number;
  affectedRooms: number;
  oldestOpenDays: number | null;
  blocksRoomSale: boolean;
}

interface MaintenancePriorityQueueProps {
  data: MaintenancePriorityRow[];
}

const PRIORITY_STYLES: Record<
  MaintenancePriorityRow["priority"],
  {
    borderAccent: string;
    dot: string;
    bar: string;
    badge: string;
  }
> = {
  Urgent: {
    borderAccent: "border-l-red-500",
    dot: "bg-red-500",
    bar: "bg-red-500 dark:bg-red-400",
    badge:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-300",
  },
  High: {
    borderAccent: "border-l-orange-500",
    dot: "bg-orange-500",
    bar: "bg-orange-500 dark:bg-orange-400",
    badge:
      "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800/60 dark:bg-orange-950/50 dark:text-orange-300",
  },
  Medium: {
    borderAccent: "border-l-blue-500",
    dot: "bg-blue-500",
    bar: "bg-blue-500 dark:bg-blue-400",
    badge:
      "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  Low: {
    borderAccent: "border-l-slate-400 dark:border-l-slate-500",
    dot: "bg-slate-400 dark:bg-slate-500",
    bar: "bg-slate-400 dark:bg-slate-500",
    badge:
      "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

function formatOldestAge(days: number | null): string {
  if (days === null) return "N/A";
  if (days <= 0) return "Today";
  if (days === 1) return "1d";
  return `${days}d`;
}

export const MaintenancePriorityQueue: React.FC<MaintenancePriorityQueueProps> = ({
  data,
}) => {
  const [hoveredPriority, setHoveredPriority] = useState<string | null>(null);

  const maxCount = useMemo(
    () => Math.max(...data.map((row) => row.count), 1),
    [data]
  );

  return (
    <div
      className="flex min-h-[256px] flex-col justify-center space-y-2.5"
      onMouseLeave={() => setHoveredPriority(null)}
    >
      {data.map((row, index) => {
        const style = PRIORITY_STYLES[row.priority];
        const isHovered = hoveredPriority === row.priority;
        const isDimmed = hoveredPriority !== null && !isHovered;

        // Honest proportional scaling: bar width tracks actual volume relative to highest bucket
        const barWidthPercent =
          row.count === 0 ? 0 : Math.max((row.count / maxCount) * 100, 6);

        const requestLabel =
          row.count === 1 ? "1 request" : `${row.count} requests`;
        const roomLabel =
          row.affectedRooms === 1 ? "1 room" : `${row.affectedRooms} rooms`;

        // Place tooltip below top row so it never clips above the card header
        const tooltipPositionClass =
          index === 0 ? "top-full mt-2 right-2" : "bottom-full mb-2 right-2";

        return (
          <Link
            key={row.priority}
            href="/admin/maintenance"
            onMouseEnter={() => setHoveredPriority(row.priority)}
            onFocus={() => setHoveredPriority(row.priority)}
            onBlur={() => setHoveredPriority(null)}
            className={cn(
              "relative block rounded-lg border border-l-4 border-slate-200/80 bg-white px-3.5 py-2.5 outline-none dark:border-slate-800 dark:bg-slate-900/70",
              style.borderAccent,
              DASHBOARD_CARD_TRANSITION,
              isHovered &&
                "-translate-y-0.5 border-slate-300 shadow-md dark:border-slate-600",
              isDimmed && DASHBOARD_HOVER_DIM_CLASS
            )}
          >
            {isHovered && (
              <DashboardTooltip
                title={`${row.priority} Priority`}
                subtitle="Active maintenance queue"
                rows={[
                  { label: "Active", value: requestLabel },
                  { label: "Share", value: `${row.sharePercent}%` },
                  {
                    label: "Impact",
                    value: row.blocksRoomSale
                      ? "Blocks room check-in/sales"
                      : "Operational queue only",
                    tone: row.blocksRoomSale ? "warning" : "default",
                  },
                  {
                    label: "Rooms",
                    value: row.count > 0 ? roomLabel : "None",
                  },
                  {
                    label: "Oldest open",
                    value: row.count > 0 ? formatOldestAge(row.oldestOpenDays) : "—",
                  },
                ]}
                footer="Click to open Maintenance queue"
                className={cn("absolute", tooltipPositionClass)}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", style.dot)} />
                <span className="text-xs font-bold text-navy-900 dark:text-slate-100">
                  {row.priority}
                </span>

                {row.blocksRoomSale && row.count > 0 ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                      style.badge
                    )}
                  >
                    <AlertOctagon className="h-3 w-3" />
                    Blocks room sales
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                    {row.blocksRoomSale ? "Blocking priority" : "Non-blocking"}
                  </span>
                )}

                {row.count > 0 && (
                  <span className="hidden items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400 sm:inline-flex">
                    <DoorClosed className="h-3 w-3" />
                    {roomLabel}
                    {row.oldestOpenDays !== null && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <span>Oldest: {formatOldestAge(row.oldestOpenDays)}</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs tabular-nums">
                <span className="font-bold text-navy-900 dark:text-slate-100">
                  {requestLabel}
                </span>
                <span className="w-9 text-right text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {row.sharePercent}%
                </span>
              </div>
            </div>

            {/* Proportional mini-bar */}
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                style={{ width: `${barWidthPercent}%` }}
                className={cn(
                  "h-full rounded-full",
                  DASHBOARD_CARD_TRANSITION,
                  style.bar
                )}
              />
            </div>
          </Link>
        );
      })}
    </div>
  );
};
