// components/staff/Toast.tsx
"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastInput {
  title?: string;
  description: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, "description" | "variant">> {
  id: number;
  title?: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; icon: React.ElementType; iconColor: string }
> = {
  success: {
    container: "border-emerald-200 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
    iconColor: "text-emerald-600",
  },
  error: {
    container: "border-red-200 bg-red-50 text-red-900",
    icon: AlertTriangle,
    iconColor: "text-red-600",
  },
  warning: {
    container: "border-amber-200 bg-amber-50 text-amber-900",
    icon: AlertTriangle,
    iconColor: "text-amber-600",
  },
  info: {
    container: "border-navy-100 bg-white text-navy-900",
    icon: Info,
    iconColor: "text-navy-500",
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "info", durationMs = 4000 }: ToastInput) => {
      if (!description) return;
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      const timeout = setTimeout(() => {
        dismiss(id);
      }, Math.max(1500, durationMs));
      timersRef.current[id] = timeout;
    },
    [dismiss]
  );

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-xl border shadow-lg text-xs transition-all",
                style.container
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0 mt-0.5", style.iconColor)} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                {item.title && <div className="font-bold text-xs mb-0.5">{item.title}</div>}
                <div className="font-medium leading-relaxed break-words">{item.description}</div>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Close notification"
                className="p-0.5 rounded hover:bg-black/5 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  return useContext(ToastContext);
}
