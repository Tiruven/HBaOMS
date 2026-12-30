"use client";

import React, { useEffect, useState } from "react";
import { UserButton, useUser } from "@clerk/nextjs";
import { Shield, Calendar } from "lucide-react";
import { Breadcrumbs } from "@/components/admin/Breadcrumbs";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useStaffRole } from "@/lib/roleContext";
import { mauritiusToday, formatMauritius } from "@/lib/time";

export const Header: React.FC = () => {
  const { user } = useUser();
  const { role } = useStaffRole();
  const [todayLabel, setTodayLabel] = useState<string>("");

  useEffect(() => {
    const todayStr = mauritiusToday();
    setTodayLabel(formatMauritius(`${todayStr}T12:00:00+04:00`, "date"));
  }, []);

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 shadow-sm print:hidden">
      <div className="flex items-center space-x-4">
        <Breadcrumbs />
      </div>

      <div className="flex items-center space-x-3 sm:space-x-4">
        {todayLabel && (
          <div className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-200">
            <Calendar className="h-3.5 w-3.5 text-gold-600 dark:text-gold-300" aria-hidden="true" />
            <span>MUT: {todayLabel}</span>
          </div>
        )}

        {/* Role Verification Badge (DB-verified via StaffRoleProvider) */}
        <div className="hidden sm:flex items-center space-x-2 bg-navy-50 dark:bg-slate-800 text-navy-900 dark:text-slate-100 px-3 py-1.5 rounded-full border border-navy-100 dark:border-slate-700 text-xs font-semibold">
          <Shield className="h-3.5 w-3.5 text-gold-500 dark:text-gold-300" />
          <span>{role ? `${role} Verified` : "Staff Access"}</span>
        </div>

        {/* Light / Dark Mode Toggle */}
        <ThemeToggle />

        {/* User Info & Clerk UserButton with Sign Out */}
        <div className="flex items-center space-x-3 pl-3 border-l border-slate-200 dark:border-slate-700">
          <div className="hidden md:flex flex-col text-right">
            <span className="text-xs font-bold text-navy-900 dark:text-slate-100">
              {user?.fullName || user?.primaryEmailAddress?.emailAddress || "Staff Member"}
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
              {user?.primaryEmailAddress?.emailAddress || ""}
            </span>
          </div>

          <UserButton
            afterSignOutUrl="/sign-in"
            appearance={{
              elements: {
                avatarBox: "h-9 w-9 ring-2 ring-gold-500/50 hover:ring-gold-500 transition-all",
              },
            }}
          />
        </div>
      </div>
    </header>
  );
};
