// components/admin/Sidebar.tsx
"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { cn } from "@/lib/utils";
import { useStaffRole } from "@/lib/roleContext";
import {
  LayoutDashboard,
  Hotel,
  BedDouble,
  Sparkles,
  ConciergeBell,
  Compass,
  Users,
  CalendarCheck,
  UserCheck,
  Wrench,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Bell,
  CreditCard,
  Tag,
  Clock,
  Layers,
  MapPin,
  BarChart3,
} from "lucide-react";

interface NavGroup {
  group: string;
  items: {
    title: string;
    href: string;
    icon: React.ElementType;
  }[];
}

const navGroups: NavGroup[] = [
  {
    group: "Overview",
    items: [
      { title: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
      { title: "Reports & Export", href: "/admin/reports", icon: BarChart3 },
    ],
  },
  {
    group: "Front Desk & Guests",
    items: [
      { title: "Bookings", href: "/admin/bookings", icon: CalendarCheck },
      { title: "Check In / Out", href: "/admin/check-in-out", icon: UserCheck },
      { title: "Customers", href: "/admin/customers", icon: Users },
      { title: "Payments", href: "/admin/payments", icon: CreditCard },
      { title: "Notifications", href: "/admin/notifications", icon: Bell },
    ],
  },
  {
    group: "Rooms & Housekeeping",
    items: [
      { title: "Room Types", href: "/admin/room-types", icon: Hotel },
      { title: "Rooms Overview", href: "/admin/rooms", icon: BedDouble },
      { title: "Housekeeping", href: "/admin/housekeeping", icon: Sparkles },
      { title: "Room Features", href: "/admin/features", icon: Sparkles },
      { title: "Room Amenities", href: "/admin/room-features", icon: Layers },
    ],
  },
  {
    group: "Services & Tours",
    items: [
      { title: "Services Catalog", href: "/admin/services", icon: ConciergeBell },
      { title: "Service Bookings", href: "/admin/service-bookings", icon: Clock },
      { title: "Tours Catalog", href: "/admin/tours", icon: Compass },
      { title: "Trips Schedule", href: "/admin/trips", icon: MapPin },
      { title: "Trip Bookings", href: "/admin/trip-bookings", icon: CalendarCheck },
    ],
  },
  {
    group: "Maintenance & Rates",
    items: [
      { title: "Maintenance", href: "/admin/maintenance", icon: Wrench },
      { title: "Pricing Rules", href: "/admin/pricing-rules", icon: Tag },
    ],
  },
  {
    group: "Administration",
    items: [
      { title: "Staff Directory", href: "/admin/staff", icon: Users },
    ],
  },
];

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { role, canAccess, isLoadingRole } = useStaffRole();
  const { user } = useUser();

  const initials =
    `${user?.firstName?.[0] || ""}${user?.lastName?.[0] || ""}`.trim().toUpperCase() ||
    (user?.primaryEmailAddress?.emailAddress?.[0] || "S").toUpperCase();
  const displayName =
    user?.fullName || user?.primaryEmailAddress?.emailAddress || "Staff Member";

  return (
    <aside
      className={cn(
        "relative flex flex-col bg-navy-900 text-white transition-all duration-300 min-h-screen border-r border-navy-800 shadow-xl print:hidden",
        collapsed ? "w-20" : "w-64"
      )}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-navy-800 bg-navy-900/90">
        {!collapsed && (
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-gold-500 text-navy-900 font-bold">
              <Hotel className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-bold text-base text-white tracking-wide leading-none">
                HBaOMS
              </h1>
              <span className="text-[10px] text-gold-300 font-medium tracking-wider uppercase">
                Hotel Operations
              </span>
            </div>
          </div>
        )}

        {collapsed && (
          <div className="mx-auto p-2 rounded-lg bg-gold-500 text-navy-900">
            <Hotel className="h-5 w-5" />
          </div>
        )}

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:flex items-center justify-center p-1.5 rounded-md hover:bg-navy-800 text-slate-300 hover:text-white transition-colors"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4 text-gold-500" />
          ) : (
            <ChevronLeft className="h-4 w-4 text-gold-500" />
          )}
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
        {navGroups.map((group, groupIdx) => {
          // Filter items based on role access
          const allowedItems = group.items.filter((item) => canAccess(item.href));
          if (allowedItems.length === 0) return null;

          return (
            <div key={groupIdx} className="space-y-1">
              {!collapsed && (
                <h3 className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {group.group}
                </h3>
              )}

              {allowedItems.map((item, itemIdx) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/admin/dashboard" && pathname.startsWith(`${item.href}/`));
                const Icon = item.icon;

                return (
                  <Link
                    key={itemIdx}
                    href={item.href}
                    className={cn(
                      "flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all group relative",
                      isActive
                        ? "bg-gold-500 text-navy-900 font-bold shadow-md"
                        : "text-slate-300 hover:bg-navy-800 hover:text-white"
                    )}
                    title={collapsed ? item.title : undefined}
                  >
                    <Icon
                      className={cn(
                        "h-5 w-5 shrink-0 transition-colors",
                        isActive ? "text-navy-900" : "text-gold-500 group-hover:text-gold-300"
                      )}
                    />
                    {!collapsed && (
                      <span className="flex-1 truncate">{item.title}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Footer User & Role Badge */}
      <div className="p-3 border-t border-navy-800 bg-navy-800/40">
        {!collapsed ? (
          <div className="flex items-center gap-2.5 px-2.5 py-2 bg-navy-900/80 rounded-lg border border-navy-700">
            <div className="h-8 w-8 rounded-full bg-gold-500 text-navy-900 font-extrabold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">{displayName}</div>
              <div className="flex items-center gap-1 text-[11px] text-gold-300 truncate">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span className="truncate">{role || (isLoadingRole ? "Loading..." : "Guest")}</span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="flex justify-center"
            title={`${displayName} (${role || "Staff"})`}
          >
            <div className="h-8 w-8 rounded-full bg-gold-500 text-navy-900 font-extrabold text-xs flex items-center justify-center">
              {initials}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
