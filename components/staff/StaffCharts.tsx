// components/staff/StaffCharts.tsx
"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "./EmptyState";
import { cn } from "@/lib/utils";

export interface StaffBarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  color?: string;
}

interface StaffBarChartProps {
  data: StaffBarDatum[];
  height?: number;
  barColor?: string;
  secondaryColor?: string;
  primaryName?: string;
  secondaryName?: string;
  layout?: "horizontal" | "vertical";
  emptyText?: string;
  className?: string;
}

export const StaffBarChart: React.FC<StaffBarChartProps> = ({
  data,
  height = 220,
  barColor = "#1B2A4A",
  secondaryColor = "#C9A84C",
  primaryName = "Count",
  secondaryName = "Secondary",
  layout = "horizontal",
  emptyText = "No chart data available",
  className,
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const sanitized = data.map((d) => ({
    label: d.label,
    value: Number.isFinite(d.value) && d.value > 0 ? d.value : 0,
    secondaryValue:
      typeof d.secondaryValue === "number" && Number.isFinite(d.secondaryValue) && d.secondaryValue > 0
        ? d.secondaryValue
        : undefined,
    color: d.color,
  }));

  const hasSecondary = sanitized.some((d) => typeof d.secondaryValue === "number");
  const hasAnyValue = sanitized.some((d) => d.value > 0 || (d.secondaryValue ?? 0) > 0);

  if (!mounted) {
    return <Skeleton className={cn("w-full rounded-xl", className)} style={{ height }} />;
  }

  if (sanitized.length === 0 || !hasAnyValue) {
    return <EmptyState title={emptyText} className={className} />;
  }

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={sanitized}
          layout={layout === "vertical" ? "vertical" : "horizontal"}
          margin={{ top: 8, right: 12, left: layout === "vertical" ? 16 : -12, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          {layout === "vertical" ? (
            <>
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis
                type="category"
                dataKey="label"
                width={96}
                tick={{ fontSize: 11, fill: "#334155" }}
              />
            </>
          ) : (
            <>
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
            </>
          )}
          <Tooltip
            contentStyle={{
              borderRadius: "0.75rem",
              border: "1px solid #E2E8F0",
              fontSize: "12px",
            }}
          />
          <Bar
            dataKey="value"
            name={primaryName}
            fill={barColor}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          >
            {sanitized.map((entry, idx) => (
              <Cell key={idx} fill={entry.color || barColor} />
            ))}
          </Bar>
          {hasSecondary && (
            <Bar
              dataKey="secondaryValue"
              name={secondaryName}
              fill={secondaryColor}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface StaffDonutDatum {
  name: string;
  value: number;
  color: string;
}

interface StaffDonutChartProps {
  data: StaffDonutDatum[];
  height?: number;
  centerLabel?: string;
  centerValue?: string | number;
  emptyText?: string;
  className?: string;
}

export const StaffDonutChart: React.FC<StaffDonutChartProps> = ({
  data,
  height = 200,
  centerLabel,
  centerValue,
  emptyText = "No status breakdown available",
  className,
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const sanitized = data.map((d) => ({
    name: d.name,
    value: Number.isFinite(d.value) && d.value > 0 ? d.value : 0,
    color: d.color,
  }));

  const total = sanitized.reduce((sum, d) => sum + d.value, 0);
  const nonZero = sanitized.filter((d) => d.value > 0);

  if (!mounted) {
    return <Skeleton className={cn("w-full rounded-xl", className)} style={{ height }} />;
  }

  if (total === 0 || nonZero.length === 0) {
    return <EmptyState title={emptyText} className={className} />;
  }

  return (
    <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-4 items-center", className)}>
      <div className="relative w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonZero}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="58%"
              outerRadius="85%"
              paddingAngle={2}
              isAnimationActive={false}
            >
              {nonZero.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                borderRadius: "0.75rem",
                border: "1px solid #E2E8F0",
                fontSize: "12px",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        {(centerValue !== undefined || centerLabel) && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {centerValue !== undefined && (
              <span className="text-xl font-extrabold text-navy-900 leading-none">
                {centerValue}
              </span>
            )}
            {centerLabel && (
              <span className="text-[10px] font-semibold uppercase text-slate-400 mt-1">
                {centerLabel}
              </span>
            )}
          </div>
        )}
      </div>

      <ul className="space-y-2 text-xs">
        {sanitized.map((item) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          return (
            <li key={item.name} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-slate-700 font-medium truncate">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.name}</span>
              </span>
              <span className="font-mono font-bold text-navy-900 shrink-0">
                {item.value}{" "}
                <span className="text-[10px] font-normal text-slate-400">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
