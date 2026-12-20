// components/staff/usePagination.ts
"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AllowedPageSize,
  DEFAULT_PAGE_SIZE,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/staffValidation";

export interface UsePaginationOptions {
  defaultPageSize?: AllowedPageSize;
  syncToUrl?: boolean;
  pageParam?: string;
  sizeParam?: string;
  resetKey?: string;
}

export interface UsePaginationResult<T> {
  page: number;
  pageSize: AllowedPageSize;
  pageCount: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageItems: T[];
  setPage: (nextPage: number) => void;
  setPageSize: (nextSize: AllowedPageSize) => void;
  resetPage: () => void;
}

export function usePagination<T>(
  items: T[],
  options: UsePaginationOptions = {}
): UsePaginationResult<T> {
  const {
    defaultPageSize = DEFAULT_PAGE_SIZE,
    syncToUrl = true,
    pageParam = "page",
    sizeParam = "size",
    resetKey,
  } = options;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const initialSize = syncToUrl && searchParams.get(sizeParam)
    ? parsePageSizeParam(searchParams.get(sizeParam))
    : defaultPageSize;

  const initialPage = syncToUrl
    ? parsePageParam(searchParams.get(pageParam))
    : 1;

  const [pageState, setPageState] = useState<number>(initialPage);
  const [pageSizeState, setPageSizeState] = useState<AllowedPageSize>(initialSize);
  const prevResetKeyRef = useRef<string | undefined>(resetKey);

  const totalItems = items.length;
  const pageCount = Math.max(1, Math.ceil(totalItems / pageSizeState));
  // Clamp page index so deleting or filtering rows never leaves the table on an empty out-of-range page
  const clampedPage = Math.min(Math.max(1, pageState), pageCount);

  const writeUrlParams = useCallback(
    (nextPage: number, nextSize: AllowedPageSize) => {
      if (!syncToUrl) return;
      const params = new URLSearchParams(searchParams.toString());
      // Omit default values from URL to keep links clean
      if (nextPage <= 1) {
        params.delete(pageParam);
      } else {
        params.set(pageParam, String(nextPage));
      }
      if (nextSize === defaultPageSize) {
        params.delete(sizeParam);
      } else {
        params.set(sizeParam, String(nextSize));
      }
      const query = params.toString();
      const target = query ? `${pathname}?${query}` : pathname;
      router.replace(target, { scroll: false });
    },
    [syncToUrl, searchParams, pageParam, sizeParam, defaultPageSize, pathname, router]
  );

  // Sync from URL changes (e.g. browser back/forward)
  useEffect(() => {
    if (!syncToUrl) return;
    const urlPage = parsePageParam(searchParams.get(pageParam));
    const urlSize = searchParams.get(sizeParam)
      ? parsePageSizeParam(searchParams.get(sizeParam))
      : defaultPageSize;
    setPageState(urlPage);
    setPageSizeState(urlSize);
  }, [syncToUrl, searchParams, pageParam, sizeParam, defaultPageSize]);

  // Reset to page 1 when filter/search resetKey changes after mount
  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setPageState(1);
      writeUrlParams(1, pageSizeState);
    }
  }, [resetKey, pageSizeState, writeUrlParams]);

  // Clamp if current page exceeds reduced pageCount
  useEffect(() => {
    if (pageState > pageCount) {
      setPageState(pageCount);
      writeUrlParams(pageCount, pageSizeState);
    }
  }, [pageState, pageCount, pageSizeState, writeUrlParams]);

  const setPage = useCallback(
    (nextPage: number) => {
      const valid = parsePageParam(String(Math.trunc(nextPage)), pageCount);
      setPageState(valid);
      writeUrlParams(valid, pageSizeState);
    },
    [pageCount, pageSizeState, writeUrlParams]
  );

  const setPageSize = useCallback(
    (nextSize: AllowedPageSize) => {
      const validSize = parsePageSizeParam(String(nextSize));
      setPageSizeState(validSize);
      setPageState(1);
      writeUrlParams(1, validSize);
    },
    [writeUrlParams]
  );

  const resetPage = useCallback(() => {
    setPageState(1);
    writeUrlParams(1, pageSizeState);
  }, [pageSizeState, writeUrlParams]);

  const startIndex = totalItems === 0 ? 0 : (clampedPage - 1) * pageSizeState + 1;
  const endIndex = totalItems === 0 ? 0 : Math.min(totalItems, clampedPage * pageSizeState);

  const pageItems = useMemo(() => {
    if (totalItems === 0) return [];
    const offset = (clampedPage - 1) * pageSizeState;
    return items.slice(offset, offset + pageSizeState);
  }, [items, totalItems, clampedPage, pageSizeState]);

  return {
    page: clampedPage,
    pageSize: pageSizeState,
    pageCount,
    totalItems,
    startIndex,
    endIndex,
    pageItems,
    setPage,
    setPageSize,
    resetPage,
  };
}
