// components/shared/MultiImageUpload.tsx
"use client";

import React, { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getImageUrl, MAX_IMAGE_SIZE_BYTES } from "@/lib/imageUtils";
import { Upload, X, Loader2, ArrowLeft, ArrowRight, AlertCircle, Images } from "lucide-react";

interface MultiImageUploadProps {
  value?: string[];
  onChange: (paths: string[]) => void;
  folder: "room-types" | "rooms" | "services" | "tours";
  maxImages?: number;
  label?: string;
  disabled?: boolean;
}

export const MultiImageUpload: React.FC<MultiImageUploadProps> = ({
  value = [],
  onChange,
  folder,
  maxImages = 8,
  label = "Additional Gallery Slider Photos",
  disabled = false,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const safePaths = Array.isArray(value) ? value : [];

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);

    const remainingSlots = maxImages - safePaths.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maximum of ${maxImages} gallery slider photos allowed.`);
      return;
    }

    const toUpload = Array.from(files).slice(0, remainingSlots);
    const validMimes = ["image/jpeg", "image/png", "image/webp"];

    setIsUploading(true);
    const uploadedPaths: string[] = [];

    try {
      for (const file of toUpload) {
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          setErrorMsg(`"${file.name}" exceeds the 3 MB limit.`);
          continue;
        }
        if (!validMimes.includes(file.type)) {
          setErrorMsg(`"${file.name}" must be JPEG, PNG, or WebP.`);
          continue;
        }

        const formData = new FormData();
        formData.append("file", file);
        formData.append("folder", folder);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          setErrorMsg(data.error || `Failed to upload "${file.name}".`);
          continue;
        }
        uploadedPaths.push(data.image_path);
      }

      if (uploadedPaths.length > 0) {
        onChange([...safePaths, ...uploadedPaths]);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Gallery upload failed.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemove = async (index: number) => {
    const target = safePaths[index];
    const next = safePaths.filter((_, i) => i !== index);
    onChange(next);

    if (target && !target.startsWith("http")) {
      try {
        await fetch("/api/upload", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_path: target }),
        });
      } catch (e) {
        console.warn("Gallery storage delete warning:", e);
      }
    }
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= safePaths.length) return;
    const next = [...safePaths];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-bold text-navy-900 uppercase tracking-wider flex items-center gap-1.5">
          <Images className="h-3.5 w-3.5 text-gold-600" />
          {label}
        </Label>
        <span className="text-[11px] text-slate-400">
          {safePaths.length}/{maxImages} photos • Max 3 MB each
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(e) => handleFilesSelected(e.target.files)}
        disabled={disabled || isUploading}
        className="hidden"
      />

      {safePaths.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {safePaths.map((path, idx) => (
            <div
              key={`${path}-${idx}`}
              className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]"
            >
              <img
                src={getImageUrl(path, "room")}
                alt={`Gallery slide ${idx + 2}`}
                className="h-full w-full object-cover"
              />
              <span className="absolute top-1 left-1 bg-navy-900/80 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                Slide {idx + 2}
              </span>
              <div className="absolute inset-x-0 bottom-0 p-1 bg-black/55 flex items-center justify-between gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0 || disabled}
                    onClick={() => handleMove(idx, -1)}
                    className="p-1 rounded bg-white/90 text-slate-800 disabled:opacity-40"
                    aria-label="Move slide left"
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === safePaths.length - 1 || disabled}
                    onClick={() => handleMove(idx, 1)}
                    className="p-1 rounded bg-white/90 text-slate-800 disabled:opacity-40"
                    aria-label="Move slide right"
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemove(idx)}
                  className="p-1 rounded bg-red-600 text-white"
                  aria-label="Remove gallery photo"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
          No extra slider photos yet. Add photos to enable the Booking.com-style gallery slider in Room Details.
        </div>
      )}

      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || isUploading || safePaths.length >= maxImages}
          onClick={() => fileInputRef.current?.click()}
          className="gap-1.5 text-xs"
        >
          {isUploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          {isUploading ? "Uploading..." : "Add Slider Photos"}
        </Button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
};
