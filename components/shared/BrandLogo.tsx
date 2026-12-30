// components/shared/BrandLogo.tsx
import React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  sm: "h-9 w-9",
  md: "h-10 w-10",
  lg: "h-14 w-14",
};

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = "md", className }) => {
  return (
    <img
      src="/logo.png"
      alt="Le Paradis Royal Logo"
      className={cn(
        "rounded-xl object-cover shadow-md shrink-0 select-none",
        SIZE_CLASSES[size],
        className
      )}
    />
  );
};
