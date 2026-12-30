// components/admin/dashboard/BookingStatusDonut.tsx
"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  DASHBOARD_CARD_TRANSITION,
  DASHBOARD_HOVER_DIM_CLASS,
  DashboardTooltip,
} from "./DashboardTooltip";

export interface BookingStatusSegment {
  status: string; // "Confirmed" | "Pending" | "Cancelled"
  count: number;
  color: string; // "#10B981" | "#F59E0B" | "#EF4444"
}

interface BookingStatusDonutProps {
  data: BookingStatusSegment[];
}

interface ComputedArc {
  segment: BookingStatusSegment;
  startAngle: number;
  endAngle: number;
  midAngle: number;
  sharePercent: number;
  path: string;
  isFullCircle: boolean;
}

const CENTER = 100;
const OUTER_RADIUS = 78;
const INNER_RADIUS = 52;

function polarToCartesian(radius: number, angleInRadians: number) {
  return {
    x: CENTER + radius * Math.cos(angleInRadians),
    y: CENTER + radius * Math.sin(angleInRadians),
  };
}

function buildDonutArcPath(startAngle: number, endAngle: number): string {
  const outerStart = polarToCartesian(OUTER_RADIUS, startAngle);
  const outerEnd = polarToCartesian(OUTER_RADIUS, endAngle);
  const innerStart = polarToCartesian(INNER_RADIUS, endAngle);
  const innerEnd = polarToCartesian(INNER_RADIUS, startAngle);
  const largeArcFlag = endAngle - startAngle > Math.PI ? 1 : 0;

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerStart.x} ${innerStart.y}`,
    `A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${largeArcFlag} 0 ${innerEnd.x} ${innerEnd.y}`,
    "Z",
  ].join(" ");
}

export const BookingStatusDonut: React.FC<BookingStatusDonutProps> = ({ data }) => {
  const router = useRouter();
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);

  const totalBookings = useMemo(
    () => data.reduce((acc, curr) => acc + curr.count, 0),
    [data]
  );

  // Convert positive counts into SVG donut arc paths starting at 12 o'clock (-PI / 2)
  const arcs: ComputedArc[] = useMemo(() => {
    if (totalBookings === 0) return [];
    const activeSegments = data.filter((segment) => segment.count > 0);
    let cursorAngle = -Math.PI / 2;

    return activeSegments.map((segment) => {
      const fraction = segment.count / totalBookings;
      const sweepAngle = fraction * Math.PI * 2;
      const startAngle = cursorAngle;
      const endAngle = cursorAngle + sweepAngle;
      const midAngle = startAngle + sweepAngle / 2;
      cursorAngle = endAngle;

      return {
        segment,
        startAngle,
        endAngle,
        midAngle,
        sharePercent: Math.round(fraction * 100),
        path: buildDonutArcPath(startAngle, endAngle),
        isFullCircle: activeSegments.length === 1,
      };
    });
  }, [data, totalBookings]);

  const activeSegment = useMemo(() => {
    if (!hoveredStatus) return null;
    const match = data.find((d) => d.status === hoveredStatus);
    if (!match) return null;
    return {
      ...match,
      sharePercent:
        totalBookings > 0 ? ((match.count / totalBookings) * 100).toFixed(1) : "0.0",
    };
  }, [data, hoveredStatus, totalBookings]);

  if (totalBookings === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
        No booking status data recorded.
      </div>
    );
  }

  return (
    <div className="flex h-64 flex-col items-center justify-around gap-6 md:flex-row">
      {/* Interactive SVG Donut */}
      <div
        className="relative flex h-44 w-44 shrink-0 items-center justify-center"
        onMouseLeave={() => setHoveredStatus(null)}
      >
        <svg
          viewBox="0 0 200 200"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Booking status breakdown donut chart"
        >
          {/* Base track ring for crisp framing */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={(OUTER_RADIUS + INNER_RADIUS) / 2}
            fill="none"
            stroke="currentColor"
            strokeWidth={OUTER_RADIUS - INNER_RADIUS}
            className="text-slate-100 dark:text-slate-800"
          />

          {arcs.map((arc) => {
            const isHovered = hoveredStatus === arc.segment.status;
            const isDimmed = hoveredStatus !== null && !isHovered;
            // Pop active slice outward along its radial bisector
            const offsetX = isHovered ? Math.cos(arc.midAngle) * 6 : 0;
            const offsetY = isHovered ? Math.sin(arc.midAngle) * 6 : 0;

            return (
              <g
                key={arc.segment.status}
                onMouseEnter={() => setHoveredStatus(arc.segment.status)}
                onClick={() => router.push("/admin/bookings")}
                style={{
                  transform: `translate(${offsetX}px, ${offsetY}px)`,
                }}
                className={cn(
                  "cursor-pointer outline-none",
                  DASHBOARD_CARD_TRANSITION,
                  isDimmed && DASHBOARD_HOVER_DIM_CLASS
                )}
              >
                {arc.isFullCircle ? (
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={(OUTER_RADIUS + INNER_RADIUS) / 2}
                    fill="none"
                    stroke={arc.segment.color}
                    strokeWidth={OUTER_RADIUS - INNER_RADIUS}
                  />
                ) : (
                  <path
                    d={arc.path}
                    fill={arc.segment.color}
                    strokeWidth={2}
                    className={cn(
                      "stroke-white dark:stroke-slate-900",
                      isHovered && "drop-shadow-md"
                    )}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Center readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold tabular-nums text-navy-900 dark:text-slate-100">
            {activeSegment ? activeSegment.count : totalBookings}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {activeSegment ? activeSegment.status : "Total"}
          </span>
        </div>

        {/* Floating Zoho-style tooltip */}
        {activeSegment && (
          <DashboardTooltip
            title={activeSegment.status}
            subtitle="Booking status share"
            rows={[
              {
                label: "Bookings",
                value: `${activeSegment.count} of ${totalBookings}`,
              },
              {
                label: "Share",
                value: `${activeSegment.sharePercent}%`,
              },
            ]}
            footer="Click to filter in Bookings"
            className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full"
          />
        )}
      </div>

      {/* Synchronized Legend */}
      <div
        className="w-full space-y-2 md:w-auto md:min-w-[210px]"
        onMouseLeave={() => setHoveredStatus(null)}
      >
        {data.map((item) => {
          const sharePercent =
            totalBookings > 0 ? Math.round((item.count / totalBookings) * 100) : 0;
          const isHovered = hoveredStatus === item.status;
          const isDimmed = hoveredStatus !== null && !isHovered;

          return (
            <Link
              key={item.status}
              href="/admin/bookings"
              onMouseEnter={() => setHoveredStatus(item.status)}
              onFocus={() => setHoveredStatus(item.status)}
              onBlur={() => setHoveredStatus(null)}
              className={cn(
                "flex items-center justify-between gap-4 rounded-lg border px-3 py-2 text-sm",
                DASHBOARD_CARD_TRANSITION,
                isHovered
                  ? "border-slate-300 bg-slate-50 shadow-sm dark:border-slate-600 dark:bg-slate-800/80"
                  : "border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50",
                isDimmed && DASHBOARD_HOVER_DIM_CLASS
              )}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {item.status}
                </span>
              </div>
              <span className="font-bold tabular-nums text-navy-900 dark:text-slate-100">
                {item.count}{" "}
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  ({sharePercent}%)
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
