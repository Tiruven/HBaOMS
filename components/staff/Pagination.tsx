// components/staff/Pagination.tsx
"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ALLOWED_PAGE_SIZES, AllowedPageSize } from "@/lib/staffValidation";

interface PaginationProps {
  page: number;
  pageSize: AllowedPageSize;
  pageCount: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: AllowedPageSize) => void;
  itemLabel?: string;
  className?: string;
}

function getPageTokens(page: number, pageCount: number): (number | "ellipsis")[] {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }

  const tokens: (number | "ellipsis")[] = [1];
  const left = Math.max(2, page - 1);
  const right = Math.min(pageCount - 1, page + 1);

  if (left > 2) tokens.push("ellipsis");
  for (let p = left; p <= right; p++) {
    tokens.push(p);
  }
  if (right < pageCount - 1) tokens.push("ellipsis");
  tokens.push(pageCount);

  return tokens;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pageSize,
  pageCount,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  itemLabel = "items",
  className,
}) => {
  if (totalItems === 0) return null;

  const tokens = getPageTokens(page, pageCount);

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm text-xs text-slate-600",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing <strong className="text-navy-900">{startIndex}</strong> to{" "}
          <strong className="text-navy-900">{endIndex}</strong> of{" "}
          <strong className="text-navy-900">{totalItems}</strong> {itemLabel}
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span className="text-slate-500">Rows:</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as AllowedPageSize)}
            className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-navy-900 focus:outline-none focus:ring-2 focus:ring-gold-500"
          >
            {ALLOWED_PAGE_SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>
        </label>
      </div>

      <nav aria-label="Pagination" className="flex items-center justify-between sm:justify-end gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="h-8 px-2.5 text-xs gap-1 focus-visible:ring-gold-500"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Prev</span>
        </Button>

        {/* Mobile compact indicator */}
        <span className="sm:hidden text-xs font-semibold text-navy-900 px-2">
          Page {page} of {pageCount}
        </span>

        {/* Desktop numbered pages */}
        <div className="hidden sm:flex items-center gap-1">
          {tokens.map((token, idx) =>
            token === "ellipsis" ? (
              <span key={`e-${idx}`} className="px-1.5 text-slate-400 select-none">
                ...
              </span>
            ) : (
              <button
                key={token}
                type="button"
                aria-current={token === page ? "page" : undefined}
                onClick={() => onPageChange(token)}
                className={cn(
                  "h-8 min-w-[2rem] px-2 rounded-md text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-gold-500",
                  token === page
                    ? "bg-navy-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 border border-transparent hover:border-slate-200"
                )}
              >
                {token}
              </button>
            )
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
          className="h-8 px-2.5 text-xs gap-1 focus-visible:ring-gold-500"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </nav>
    </div>
  );
};
