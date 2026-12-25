// lib/statusStyles.ts
// Single source of truth for status colors, labels, and Lucide icon keys across all staff pages.

export type StatusIconName =
  | "Clock"
  | "Activity"
  | "Calendar"
  | "CheckCircle2"
  | "XCircle"
  | "LogOut"
  | "Bot"
  | "UserX"
  | "UserCheck"
  | "Sparkles"
  | "AlertTriangle"
  | "Info";

export interface StatusStyleConfig {
  label: string;
  badgeClass: string;
  dotClass: string;
  icon: StatusIconName;
}

const DEFAULT_STYLE: StatusStyleConfig = {
  label: "Unknown",
  badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  dotClass: "bg-slate-400",
  icon: "Info",
};

const AMBER_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
  dotClass: "bg-amber-500",
};

const BLUE_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-blue-50 text-blue-800 border-blue-300",
  dotClass: "bg-blue-600",
};

const EMERALD_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-300",
  dotClass: "bg-emerald-500",
};

const SLATE_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  dotClass: "bg-slate-500",
};

const PURPLE_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-purple-50 text-purple-800 border-purple-300",
  dotClass: "bg-purple-600",
};

const RED_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-red-50 text-red-800 border-red-300",
  dotClass: "bg-red-600",
};

const ORANGE_STYLE: Omit<StatusStyleConfig, "label" | "icon"> = {
  badgeClass: "bg-orange-50 text-orange-800 border-orange-300",
  dotClass: "bg-orange-500",
};

const STATUS_MAP: Record<string, StatusStyleConfig> = {
  pending: { label: "Pending", icon: "Clock", ...AMBER_STYLE },
  open: { label: "Open", icon: "Clock", ...AMBER_STYLE },
  "in progress": { label: "In Progress", icon: "Activity", ...BLUE_STYLE },
  ongoing: { label: "Ongoing", icon: "Activity", ...BLUE_STYLE },
  scheduled: { label: "Scheduled", icon: "Calendar", ...BLUE_STYLE },
  completed: { label: "Completed", icon: "CheckCircle2", ...EMERALD_STYLE },
  resolved: { label: "Resolved", icon: "CheckCircle2", ...EMERALD_STYLE },
  confirmed: { label: "Confirmed", icon: "CheckCircle2", ...EMERALD_STYLE },
  available: { label: "Available", icon: "CheckCircle2", ...EMERALD_STYLE },
  ready: { label: "Ready", icon: "CheckCircle2", ...EMERALD_STYLE },
  clear: { label: "Clear", icon: "CheckCircle2", ...EMERALD_STYLE },
  cancelled: { label: "Cancelled", icon: "XCircle", ...SLATE_STYLE },
  "checked out": { label: "Checked Out", icon: "LogOut", ...SLATE_STYLE },
  "auto checked out": { label: "Auto Checked Out", icon: "Bot", ...PURPLE_STYLE },
  "auto closed": { label: "Auto Closed", icon: "Bot", ...PURPLE_STYLE },
  "no show": { label: "No Show", icon: "UserX", ...PURPLE_STYLE },
  "checked in": { label: "Checked In", icon: "UserCheck", ...BLUE_STYLE },
  occupied: { label: "Occupied", icon: "UserCheck", ...BLUE_STYLE },
  cleaning: { label: "Cleaning", icon: "Sparkles", ...AMBER_STYLE },
  "held by request": { label: "Held by Request", icon: "Sparkles", ...AMBER_STYLE },
  maintenance: { label: "Maintenance", icon: "AlertTriangle", ...RED_STYLE },
  blocked: { label: "Blocked", icon: "AlertTriangle", ...RED_STYLE },
  "blocked (high/urgent)": { label: "Blocked (High/Urgent)", icon: "AlertTriangle", ...RED_STYLE },
  urgent: { label: "Urgent", icon: "AlertTriangle", ...RED_STYLE },
  failed: { label: "Failed", icon: "AlertTriangle", ...RED_STYLE },
  high: { label: "High", icon: "AlertTriangle", ...ORANGE_STYLE },
  medium: { label: "Medium", icon: "Info", ...BLUE_STYLE },
  low: { label: "Low", icon: "Info", ...SLATE_STYLE },
};

/**
 * Resolves consistent badge classes, dot color, icon, and normalized label for any status string.
 */
export function getStatusStyle(status?: string | null): StatusStyleConfig {
  const trimmed = (status ?? "").trim();
  if (!trimmed) return DEFAULT_STYLE;
  const matched = STATUS_MAP[trimmed.toLowerCase()];
  if (matched) return matched;
  return {
    ...DEFAULT_STYLE,
    label: trimmed,
  };
}
