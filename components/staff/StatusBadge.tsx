// components/staff/StatusBadge.tsx
"use client";

import React from "react";
import {
  Clock,
  Activity,
  Calendar,
  CheckCircle2,
  XCircle,
  LogOut,
  Bot,
  UserX,
  UserCheck,
  Sparkles,
  AlertTriangle,
  Info,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getStatusStyle, StatusIconName } from "@/lib/statusStyles";

const ICON_MAP: Record<StatusIconName, React.ElementType> = {
  Clock,
  Activity,
  Calendar,
  CheckCircle2,
  XCircle,
  LogOut,
  Bot,
  UserX,
  UserCheck,
  Sparkles,
  AlertTriangle,
  Info,
};

interface StatusBadgeProps {
  status?: string | null;
  labelOverride?: string;
  size?: "sm" | "md";
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  labelOverride,
  size = "sm",
  className,
}) => {
  const style = getStatusStyle(status);
  const IconComponent = ICON_MAP[style.icon] || Info;
  const displayLabel = labelOverride || style.label;

  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1.5 font-semibold border whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        style.badgeClass,
        className
      )}
    >
      <IconComponent className={cn(size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5", "shrink-0")} aria-hidden="true" />
      <span>{displayLabel}</span>
    </Badge>
  );
};
