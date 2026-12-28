// components/customer/RoomCard.tsx
import React from "react";
import { Room } from "@/lib/types";
import { PricingBadge } from "./PricingBadge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getImageUrl, getRoomGalleryImages } from "@/lib/imageUtils";
import { Users, Maximize2, Sparkles, Check, Eye, Images } from "lucide-react";

interface RoomCardProps {
  room: Room;
  rateOverride?: number | null;
  overrideReason?: string | null;
  onSelect?: (room: Room) => void;
  onViewDetails?: (room: Room) => void;
  isSelected?: boolean;
}

export const RoomCard: React.FC<RoomCardProps> = ({
  room,
  rateOverride,
  overrideReason,
  onSelect,
  onViewDetails,
  isSelected,
}) => {
  const roomTypeName = room.room_type?.type || "Standard Room";
  const basePrice = room.room_type?.price || 5000;
  const roomSize = room.room_type?.size || 35;
  const maxAdults = room.room_type?.max_adults || 2;
  const maxChildren = room.room_type?.max_children ?? 2;

  // Resolve custom uploaded photo (from room or room_type) or fallback
  const imageUrl = getImageUrl(room.image_path || room.room_type?.image_path, "room");
  const photoCount = getRoomGalleryImages(room).length;

  return (
    <div
      onClick={() => onViewDetails?.(room)}
      role={onViewDetails ? "button" : undefined}
      tabIndex={onViewDetails ? 0 : undefined}
      onKeyDown={
        onViewDetails
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onViewDetails(room);
              }
            }
          : undefined
      }
      className={`group bg-white rounded-2xl border transition-all duration-300 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl ${
        onViewDetails ? "cursor-pointer" : ""
      } ${
        isSelected ? "border-[#A37836] ring-2 ring-[#A37836]" : "border-[#E5E2DC] hover:border-[#A37836]/50"
      }`}
    >
      <div>
        {/* Room Header Image */}
        <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
          <img
            src={imageUrl}
            alt={roomTypeName}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute top-3 left-3 bg-[#1A202C]/80 backdrop-blur-sm text-white text-xs font-semibold px-3 py-1 rounded-full">
            Room #{room.room_id}
          </div>
          <div className="absolute top-3 right-3">
            <Badge className="bg-[#A37836] text-white font-medium">
              {roomTypeName}
            </Badge>
          </div>
          {photoCount > 1 && (
            <div className="absolute bottom-2.5 right-2.5 bg-black/70 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
              <Images className="h-3 w-3" /> {photoCount} photos
            </div>
          )}
        </div>

        {/* Card Content */}
        <div className="p-5 space-y-4">
          <div>
            <h3 className="font-bold text-lg text-[#1A202C]">{roomTypeName}</h3>
            <p className="text-xs text-slate-500 line-clamp-2 mt-1">
              {room.room_desc || "Luxurious accommodation with premium island views, climate control, and ocean breeze access."}
            </p>
          </div>

          {/* Key Specs */}
          <div className="flex items-center gap-4 text-xs text-slate-600 border-y border-slate-100 py-2.5">
            <div className="flex items-center gap-1.5">
              <Maximize2 className="h-4 w-4 text-[#A37836]" />
              <span>{roomSize} m²</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#A37836]" />
              <span>Max {maxAdults + maxChildren} Guests</span>
            </div>
          </div>

          {/* Features List */}
          {room.room_feature && room.room_feature.length > 0 && (
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Amenities Included
              </span>
              <div className="flex flex-wrap gap-1.5">
                {/* Show at most 3 amenity pills on the card to preserve uniform grid height */}
                {room.room_feature.slice(0, 3).map((roomFeature, index) => (
                  <span
                    key={index}
                    className="text-[10px] bg-[#F4EFE6] text-[#8B6327] font-medium px-2 py-0.5 rounded-full flex items-center gap-1"
                  >
                    <Sparkles className="h-2.5 w-2.5" /> {roomFeature.feature?.room_features}
                  </span>
                ))}
                {room.room_feature.length > 3 && (
                  <span className="text-[10px] text-slate-400">+{room.room_feature.length - 3} more</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Pricing & CTA */}
      <div className="p-5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <PricingBadge basePrice={basePrice} rateOverride={rateOverride} reason={overrideReason} />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onViewDetails && (
            <Button
              type="button"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                onViewDetails(room);
              }}
              className="gap-1 text-xs px-2.5 py-2 h-9 font-semibold rounded-xl border-[#E5E2DC] text-slate-700 hover:bg-[#F4EFE6]"
            >
              <Eye className="h-3.5 w-3.5" /> View
            </Button>
          )}
          {onSelect && (
            <Button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(room);
              }}
              className={`shrink-0 gap-1.5 text-xs px-3.5 py-2 h-9 font-semibold rounded-xl ${
                isSelected
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-[#A37836] hover:bg-[#8B6327] text-white"
              }`}
            >
              {isSelected ? (
                <>
                  <Check className="h-4 w-4" /> Selected
                </>
              ) : (
                "Select Room"
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
