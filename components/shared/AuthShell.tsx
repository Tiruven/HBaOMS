// components/shared/AuthShell.tsx
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { SignIn, SignUp } from "@clerk/nextjs";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useTheme } from "@/components/shared/ThemeProvider";

interface AuthShellProps {
  mode: "sign-in" | "sign-up";
}

export const AuthShell: React.FC<AuthShellProps> = ({ mode }) => {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && theme === "dark";

  const clerkAppearance = {
    variables: {
      colorPrimary: "#A37836",
      colorBackground: isDark ? "#111827" : "#FFFFFF",
      colorInputBackground: isDark ? "#1E293B" : "#F8F7F4",
      colorInputText: isDark ? "#F8FAFC" : "#0F172A",
      colorText: isDark ? "#F8FAFC" : "#0F172A",
      colorTextSecondary: isDark ? "#CBD5E1" : "#475569",
      colorNeutral: isDark ? "#CBD5E1" : "#334155",
      borderRadius: "0.75rem",
    },
    elements: {
      rootBox: "w-full max-w-[420px]",
      cardBox: isDark
        ? "shadow-2xl border border-slate-700 bg-slate-900 rounded-2xl overflow-hidden"
        : "shadow-xl border border-[#E5E2DC] bg-white rounded-2xl overflow-hidden",
      card: isDark
        ? "bg-slate-900 shadow-none border-0 p-6"
        : "bg-white shadow-none border-0 p-6",
      headerTitle: isDark ? "text-slate-100" : "text-[#1A202C]",
      headerSubtitle: isDark ? "text-slate-300" : "text-slate-500",
      formFieldLabel: isDark ? "text-slate-200 font-medium" : "text-slate-700 font-medium",
      formFieldInput: isDark
        ? "bg-slate-800 border-slate-600 text-slate-100 placeholder:text-slate-400 focus:border-[#C9A84C]"
        : "bg-[#F8F7F4] border-[#E5E2DC] text-slate-900 placeholder:text-slate-400 focus:border-[#A37836]",
      formButtonPrimary:
        "bg-[#A37836] hover:bg-[#8B6327] text-white font-semibold rounded-xl shadow-sm",
      socialButtonsBlockButton: isDark
        ? "bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700"
        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
      socialButtonsBlockButtonText: isDark ? "text-slate-100" : "text-slate-700",
      dividerLine: isDark ? "bg-slate-700" : "bg-slate-200",
      dividerText: isDark ? "text-slate-400" : "text-slate-500",
      footer: isDark
        ? "bg-[#111827] bg-none border-t border-slate-800 shadow-none"
        : "bg-[#FAF8F5] bg-none border-t border-[#E5E2DC] shadow-none",
      footerAction: "bg-transparent bg-none shadow-none",
      footerPages: "bg-transparent bg-none shadow-none",
      footerActionText: isDark ? "text-slate-300" : "text-slate-600",
      footerActionLink: isDark
        ? "bg-transparent text-[#EAD38A] hover:text-[#F3DF9E] font-semibold"
        : "bg-transparent text-[#A37836] hover:text-[#8B6327] font-semibold",
      identityPreviewText: isDark ? "text-slate-100" : "text-slate-800",
      identityPreviewEditButton: isDark ? "text-[#EAD38A]" : "text-[#A37836]",
    },
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F8F7F4] dark:bg-slate-950 px-4 py-12 transition-colors">
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>

      <div className="mb-6 flex flex-col items-center text-center">
        <Link href="/" className="mb-3 hover:scale-105 transition-transform">
          <BrandLogo size="lg" />
        </Link>
        <h1 className="text-2xl font-extrabold text-[#1A202C] dark:text-slate-100">
          {mode === "sign-in"
            ? "Welcome Back to Le Paradis Royal"
            : "Create Guest Account"}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-300 mt-1 max-w-sm">
          {mode === "sign-in"
            ? "Sign in to manage your resort bookings and guest preferences"
            : "Join Le Paradis Royal for seamless stay reservations and exclusive perks"}
        </p>
      </div>

      {mode === "sign-in" ? (
        <SignIn
          fallbackRedirectUrl="/auth-callback"
          signUpUrl="/sign-up"
          appearance={clerkAppearance}
        />
      ) : (
        <SignUp
          fallbackRedirectUrl="/auth-callback"
          signInUrl="/sign-in"
          appearance={clerkAppearance}
        />
      )}
    </div>
  );
};
