// components/staff/StaffPageHeader.tsx
"use client";

import React, { useEffect, useState, useRef } from "react";
import { Calendar, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mauritiusToday, formatMauritius } from "@/lib/time";
import { cn } from "@/lib/utils";

interface StaffPageHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  onRefresh?: () => void | Promise<void>;
  autoRefreshSeconds?: number;
  isRefreshing?: boolean;
  lastUpdated?: Date | null;
  className?: string;
}

export const StaffPageHeader: React.FC<StaffPageHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  actions,
  onRefresh,
  autoRefreshSeconds,
  isRefreshing = false,
  lastUpdated,
  className,
}) => {
  const [mounted, setMounted] = useState(false);
  const [todayLabel, setTodayLabel] = useState<string>("");
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const lastSyncRef = useRef<number>(Date.now());
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    setMounted(true);
    const todayStr = mauritiusToday();
    setTodayLabel(formatMauritius(`${todayStr}T12:00:00+04:00`, "date"));
  }, []);

  useEffect(() => {
    if (lastUpdated) {
      lastSyncRef.current = lastUpdated.getTime();
      setSecondsAgo(0);
    }
  }, [lastUpdated]);

  useEffect(() => {
    if (!onRefresh) return;
    const tick = setInterval(() => {
      setSecondsAgo(Math.max(0, Math.floor((Date.now() - lastSyncRef.current) / 1000)));
    }, 1000);
    return () => clearInterval(tick);
  }, [onRefresh]);

  useEffect(() => {
    if (!autoRefreshSeconds || autoRefreshSeconds <= 0 || !onRefreshRef.current) return;

    let timer: ReturnType<typeof setInterval> | null = null;

    const triggerRefresh = () => {
      if (document.hidden || !onRefreshRef.current) return;
      lastSyncRef.current = Date.now();
      setSecondsAgo(0);
      void onRefreshRef.current();
    };

    const startTimer = () => {
      if (timer) clearInterval(timer);
      timer = setInterval(triggerRefresh, autoRefreshSeconds * 1000);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      } else {
        triggerRefresh();
        startTimer();
      }
    };

    if (!document.hidden) {
      startTimer();
    }
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [autoRefreshSeconds]);

  const handleManualRefresh = () => {
    if (!onRefresh) return;
    lastSyncRef.current = Date.now();
    setSecondsAgo(0);
    void onRefresh();
  };

  return (
    <div
      className={cn(
        "bg-navy-900 text-white p-5 sm:p-6 rounded-xl border border-navy-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4",
        className
      )}
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {eyebrow && (
            <span className="text-[11px] font-bold uppercase tracking-wider text-gold-300">
              {eyebrow}
            </span>
          )}
          {mounted && todayLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
              <Calendar className="h-3 w-3 text-gold-300" aria-hidden="true" />
              Today (MUT): {todayLabel}
            </span>
          )}
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-slate-300 text-xs sm:text-sm max-w-2xl">{subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onRefresh && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white gap-2 text-xs h-9"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            <span>
              {isRefreshing
                ? "Refreshing..."
                : mounted
                ? `Updated ${secondsAgo}s ago`
                : "Refresh"}
            </span>
          </Button>
        )}
        {actions}
      </div>
    </div>
  );
};
