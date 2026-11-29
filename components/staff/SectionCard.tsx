// components/staff/SectionCard.tsx
"use client";

import React from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "./EmptyState";
import { ErrorBanner } from "./ErrorBanner";

interface SectionCardProps {
  title: string;
  description?: string;
  icon?: React.ElementType;
  badge?: React.ReactNode;
  viewAllHref?: string;
  viewAllLabel?: string;
  headerAction?: React.ReactNode;
  loading?: boolean;
  skeletonRows?: number;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ElementType;
  emptyAction?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export const SectionCard: React.FC<SectionCardProps> = ({
  title,
  description,
  icon: Icon,
  badge,
  viewAllHref,
  viewAllLabel = "View all",
  headerAction,
  loading = false,
  skeletonRows = 3,
  error,
  onRetry,
  isEmpty = false,
  emptyTitle = "Nothing to display",
  emptyDescription,
  emptyIcon,
  emptyAction,
  children,
  className,
  contentClassName,
}) => {
  return (
    <Card className={cn("border-slate-200 shadow-sm overflow-hidden", className)}>
      <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50 flex flex-row items-center justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base font-bold text-navy-900 flex items-center gap-2">
            {Icon && <Icon className="h-4 w-4 text-gold-600 shrink-0" aria-hidden="true" />}
            <span className="truncate">{title}</span>
            {badge}
          </CardTitle>
          {description && (
            <p className="text-xs text-slate-500 mt-0.5">{description}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {headerAction}
          {viewAllHref && (
            <Link
              href={viewAllHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 hover:text-gold-600 transition-colors"
            >
              <span>{viewAllLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </CardHeader>

      <CardContent className={cn("pt-4", contentClassName)}>
        {error ? (
          <ErrorBanner message={error} onRetry={onRetry} />
        ) : loading ? (
          <div className="space-y-3" aria-busy="true" aria-label={`Loading ${title}`}>
            {Array.from({ length: skeletonRows }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : isEmpty ? (
          <EmptyState
            icon={emptyIcon}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
};
