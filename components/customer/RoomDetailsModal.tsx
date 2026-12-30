// components/customer/RoomDetailsModal.tsx
"use client";

import React, { useEffect, useState, useMemo } from "react";
import { Room } from "@/lib/types";
import { getRoomGalleryImages } from "@/lib/imageUtils";
import { PricingBadge } from "./PricingBadge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Users,
  Check,
  Sparkles,
  BedDouble,
  X,
  Info,
} from "lucide-react";

interface RoomDetailsModalProps {
  room: Room | null;
  isOpen: boolean;
  onClose: () => void;
  onSelect?: (room: Room) => void;
  rateOverride?: number | null;
  overrideReason?: string | null;
  selectLabel?: string;
}

export const RoomDetailsModal: React.FC<RoomDetailsModalProps> = ({
  room,
  isOpen,
  onClose,
  onSelect,
  rateOverride,
  overrideReason,
  selectLabel = "Select & Book Room",
}) => {
  const [activeSlide, setActiveSlide] = useState(0);

  const images = useMemo(() => (room ? getRoomGalleryImages(room) : []), [room]);

  useEffect(() => {
    setActiveSlide(0);
  }, [room?.room_id, isOpen]);

  useEffect(() => {
    if (!isOpen || images.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setActiveSlide((prev) => (prev + 1) % images.length);
      } else if (e.key === "ArrowLeft") {
        setActiveSlide((prev) => (prev - 1 + images.length) % images.length);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, images.length]);

  if (!room) return null;

  const roomTypeName = room.room_type?.type || "Standard Room";
  const basePrice = room.room_type?.price || 5000;
  const roomSize = room.room_type?.size || 35;
  const maxAdults = room.room_type?.max_adults || 2;
  const maxChildren = room.room_type?.max_children ?? 2;
  const features = room.room_feature || [];

  const handlePrev = () => {
    setActiveSlide((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleNext = () => {
    setActiveSlide((prev) => (prev + 1) % images.length);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        hideCloseButton
        className="max-w-5xl w-[95vw] max-h-[92vh] p-0 gap-0 overflow-hidden rounded-2xl border border-[#E5E2DC] dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col"
      >
        {/* Accessible screen-reader title */}
        <DialogTitle className="sr-only">
          {roomTypeName} - Room #{room.room_id} Details
        </DialogTitle>

        {/* Close button — high contrast in both light and dark modes */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close room details"
          className="absolute right-3 top-3 z-30 h-9 w-9 rounded-full bg-white text-slate-900 hover:bg-slate-100 border border-slate-300 shadow-lg flex items-center justify-center transition dark:bg-slate-800 dark:text-white dark:border-slate-500 dark:hover:bg-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Main 2-column responsive layout (stacked on mobile, side-by-side on desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* LEFT: Image Gallery Slider */}
          <div className="lg:col-span-7 bg-slate-950 flex flex-col justify-between min-h-[260px] lg:min-h-[520px]">
            {/* Active Slide Stage */}
            <div className="relative flex-1 aspect-[16/10] lg:aspect-auto w-full overflow-hidden bg-slate-900 flex items-center justify-center">
              <img
                src={images[activeSlide] || images[0]}
                alt={`${roomTypeName} photo ${activeSlide + 1}`}
                className="w-full h-full object-cover"
              />

              {/* Room # pill */}
              <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-sm text-white text-xs font-semibold px-3 py-1 rounded-full">
                Room #{room.room_id}
              </div>

              {/* Photo counter pill */}
              <div
                data-testid="room-slide-counter"
                className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-sm text-white text-xs font-semibold px-3 py-1 rounded-full"
              >
                {activeSlide + 1} / {images.length}
              </div>

              {/* Prev / Next arrows */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous room photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center transition"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next room photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center transition"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Pagination Strip */}
            {images.length > 1 && (
              <div className="bg-slate-950 px-3 py-2.5 border-t border-slate-800">
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {images.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActiveSlide(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      aria-current={idx === activeSlide ? "true" : undefined}
                      className={`shrink-0 h-14 w-20 rounded-lg overflow-hidden border-2 transition ${
                        idx === activeSlide
                          ? "border-[#C9A84C] ring-1 ring-[#C9A84C] opacity-100"
                          : "border-transparent opacity-60 hover:opacity-90"
                      }`}
                    >
                      <img
                        src={url}
                        alt={`Thumbnail ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Room Information Panel */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-white dark:bg-slate-900">
            <div className="p-5 sm:p-6 space-y-5 lg:overflow-y-auto flex-1">
              {/* Heading & Badges */}
              <div className="space-y-2 pr-8">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className="bg-[#A37836] text-white text-[11px] font-semibold">
                    {roomTypeName}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      room.room_status === "Available"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px]"
                        : "bg-amber-50 text-amber-700 border-amber-200 text-[11px]"
                    }
                  >
                    {room.room_status}
                  </Badge>
                </div>
                <h2 className="text-2xl font-extrabold text-[#1A202C] leading-tight">
                  {roomTypeName}
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Accommodation Unit #{room.room_id}
                </p>
              </div>

              {/* Spec Tags (Booking.com style quick highlights) */}
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4EFE6] text-[#8B6327] px-3 py-1 text-xs font-semibold">
                  <Maximize2 className="h-3.5 w-3.5 text-[#A37836]" />
                  {roomSize} m²
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-xs font-semibold">
                  <Users className="h-3.5 w-3.5 text-[#A37836]" />
                  Up to {maxAdults} Adult{maxAdults > 1 ? "s" : ""}
                </span>
                {maxChildren > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-700 px-3 py-1 text-xs font-semibold">
                    <BedDouble className="h-3.5 w-3.5 text-[#A37836]" />
                    {maxChildren} Child{maxChildren > 1 ? "ren" : ""}
                  </span>
                )}
              </div>

              {/* Full Room Description */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  About This Room
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {room.room_desc ||
                    "Luxurious accommodation with premium island views, climate control, and ocean breeze access."}
                </p>
              </div>

              {/* Amenities & Facilities */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#A37836]" />
                  Amenities &amp; Features ({features.length})
                </h3>
                {features.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Standard resort amenities included.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {features.map((rf, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-lg bg-[#FAF8F5] border border-[#EDE7DE] px-2.5 py-2 text-xs"
                      >
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-semibold text-[#1A202C]">
                            {rf.feature?.room_features}
                          </div>
                          {rf.feature?.feature_desc && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {rf.feature.feature_desc}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pricing Breakdown Card */}
              <div className="rounded-xl bg-[#FAF8F5] border border-[#EDE7DE] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Nightly Rate
                </div>
                <PricingBadge
                  basePrice={basePrice}
                  rateOverride={rateOverride}
                  reason={overrideReason}
                />
                <div className="flex items-start gap-1.5 text-[11px] text-slate-500 pt-1">
                  <Info className="h-3.5 w-3.5 text-[#A37836] shrink-0 mt-0.5" />
                  <span>
                    Available on Room Only (RO), Half Board (HB), or Full Board (FB). Prices exclude 15% Mauritius VAT calculated at checkout.
                  </span>
                </div>
              </div>
            </div>

            {/* Sticky Bottom CTA Footer */}
            <div className="sticky bottom-0 p-4 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="sm:w-auto rounded-xl"
              >
                Close
              </Button>
              {onSelect && (
                <Button
                  type="button"
                  onClick={() => onSelect(room)}
                  className="flex-1 bg-[#A37836] hover:bg-[#8B6327] text-white font-bold rounded-xl"
                >
                  {selectLabel}
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
