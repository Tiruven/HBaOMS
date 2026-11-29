// components/staff/EmptyState.tsx
"use client";

import React from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: React.ElementType;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}) => {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center py-10 px-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/60",
        className
      )}
    >
      <div className="h-11 w-11 rounded-full bg-white border border-slate-200 flex items-center justify-center mb-3 shadow-sm">
        <Icon className="h-5 w-5 text-slate-400" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-bold text-navy-900">{title}</h3>
      {description && (
        <p className="text-xs text-slate-500 mt-1 max-w-md">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
