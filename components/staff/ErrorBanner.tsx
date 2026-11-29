// components/staff/ErrorBanner.tsx
"use client";

import React from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorBannerProps {
  message?: string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  message,
  onRetry,
  onDismiss,
  className,
}) => {
  if (!message) return null;

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs font-medium",
        className
      )}
    >
      <div className="flex items-start sm:items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
        {onRetry && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="h-7 px-2.5 text-xs border-red-300 text-red-700 hover:bg-red-100 gap-1.5"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </Button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="p-1 rounded hover:bg-red-100 text-red-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
