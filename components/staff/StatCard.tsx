// components/staff/StatCard.tsx
"use client";

import React, { useEffect, useState, useId } from "react";
import Link from "next/link";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type StatCardTone = "navy" | "gold" | "amber" | "blue" | "emerald" | "red";

const TONE_BORDER: Record<StatCardTone, string> = {
  navy: "border-l-navy-900",
  gold: "border-l-gold-500",
  amber: "border-l-amber-500",
  blue: "border-l-blue-600",
  emerald: "border-l-emerald-500",
  red: "border-l-red-600",
};

const TONE_STROKE: Record<StatCardTone, string> = {
  navy: "#1B2A4A",
  gold: "#C9A84C",
  amber: "#D97706",
  blue: "#2563EB",
  emerald: "#10B981",
  red: "#DC2626",
};

export interface SparklinePoint {
  value: number;
}

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: React.ElementType;
  tone?: StatCardTone;
  delta?: string;
  sparklineData?: SparklinePoint[];
  href?: string;
  onClick?: () => void;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon: Icon,
  tone = "navy",
  delta,
  sparklineData,
  href,
  onClick,
  className,
}) => {
  const [mounted, setMounted] = useState(false);
  const gradId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  const validSparkline =
    sparklineData &&
    sparklineData.length >= 2 &&
    sparklineData.every((p) => typeof p.value === "number" && Number.isFinite(p.value))
      ? sparklineData
      : null;

  const strokeColor = TONE_STROKE[tone];

  const cardInner = (
    <Card
      className={cn(
        "border-l-4 transition-all",
        TONE_BORDER[tone],
        (href || onClick) && "hover:shadow-md hover:border-slate-300 cursor-pointer",
        className
      )}
    >
      <CardHeader className="pb-1 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {label}
        </CardTitle>
        {Icon && <Icon className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />}
      </CardHeader>
      <CardContent className="pt-1 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="text-2xl font-extrabold text-navy-900 leading-tight">{value}</div>
          {delta && (
            <p className="text-[11px] text-slate-500 font-medium mt-1 truncate">{delta}</p>
          )}
        </div>

        {mounted && validSparkline && (
          <div className="h-10 w-24 shrink-0" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={validSparkline} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
                <defs>
                  <linearGradient id={`spark-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={strokeColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={strokeColor}
                  strokeWidth={2}
                  fill={`url(#spark-${gradId})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link href={href} className="block focus:outline-none focus:ring-2 focus:ring-gold-500 rounded-xl">
        {cardInner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left focus:outline-none focus:ring-2 focus:ring-gold-500 rounded-xl"
      >
        {cardInner}
      </button>
    );
  }

  return cardInner;
};
