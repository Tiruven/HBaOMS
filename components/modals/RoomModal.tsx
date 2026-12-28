// components/modals/RoomModal.tsx
"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Room, RoomType, Feature } from "@/lib/types";
import { AuditFieldsView } from "@/components/shared/AuditFields";
import { ImageUpload } from "@/components/shared/ImageUpload";
import { MultiImageUpload } from "@/components/shared/MultiImageUpload";
import { parseGalleryImages } from "@/lib/imageUtils";
import { Loader2, AlertCircle, Sparkles } from "lucide-react";

const roomSchema = z.object({
  room_desc: z.string().trim().min(1, "Room description/number is required").max(2000, "Max 2000 characters"),
  room_status: z.enum(["Available", "Maintenance"], {
    required_error: "Please select a room status",
  }),
  room_type_room_type_id: z.coerce.number().min(1, "Please select a room type"),
  feature_ids: z.array(z.number()).optional(),
  image_path: z.string().nullable().optional(),
  gallery_images: z.array(z.string()).optional(),
});

export type RoomFormValues = z.infer<typeof roomSchema>;

interface RoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (values: RoomFormValues) => Promise<{ success: boolean; error?: string } | void>;
  initialData?: Room | null;
  roomTypes: RoomType[];
  features: Feature[];
  isLoading?: boolean;
}

export const RoomModal: React.FC<RoomModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  roomTypes,
  features,
  isLoading = false,
}) => {
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    formState: { errors },
  } = useForm<RoomFormValues>({
    resolver: zodResolver(roomSchema),
    defaultValues: {
      room_desc: "",
      room_status: "Available",
      room_type_room_type_id: roomTypes[0]?.room_type_id || 1,
      feature_ids: [],
      image_path: null,
      gallery_images: [],
    },
  });

  const watchedDesc = watch("room_desc") || "";

  useEffect(() => {
    setSubmitError(null);
    if (initialData) {
      const selectedFids =
        initialData.room_feature
          ?.map((rf) => rf.feature?.feature_id)
          .filter(Boolean) as number[] || [];
      reset({
        room_desc: initialData.room_desc || "",
        room_status: initialData.room_status,
        room_type_room_type_id: initialData.room_type_room_type_id,
        feature_ids: selectedFids,
        image_path: initialData.image_path || null,
        gallery_images: parseGalleryImages(initialData.gallery_images),
      });
    } else {
      reset({
        room_desc: "",
        room_status: "Available",
        room_type_room_type_id: roomTypes[0]?.room_type_id || 1,
        feature_ids: [],
        image_path: null,
        gallery_images: [],
      });
    }
  }, [initialData, roomTypes, reset, isOpen]);

  const handleFormSubmit = async (data: RoomFormValues) => {
    setSubmitError(null);
    try {
      const result = await onSubmit(data);
      if (result && !result.success) {
        setSubmitError(result.error || "Failed to save room.");
        return;
      }
      onClose();
    } catch (err: any) {
      setSubmitError(err.message || "Failed to save room.");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initialData ? "Edit Room Details" : "Add New Guest Room"}
          </DialogTitle>
        </DialogHeader>

        {submitError && (
          <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-xs font-semibold">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4 py-2">
          {/* Main Display Photo (Optional - Falls back to Room Type) */}
          <Controller
            name="image_path"
            control={control}
            render={({ field }) => (
              <ImageUpload
                value={field.value}
                onChange={field.onChange}
                folder="rooms"
                fallbackCategory="room"
                label="Main Display Photo (Card & Cover Slide)"
                disabled={isLoading}
              />
            )}
          />

          {/* Additional Gallery Slider Photos */}
          <Controller
            name="gallery_images"
            control={control}
            render={({ field }) => (
              <MultiImageUpload
                value={field.value || []}
                onChange={field.onChange}
                folder="rooms"
                maxImages={8}
                label="Additional Gallery Slider Photos"
                disabled={isLoading}
              />
            )}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="room_desc">Room Title / Description *</Label>
              <span className="text-[11px] text-slate-400">{watchedDesc.length}/2000</span>
            </div>
            <textarea
              id="room_desc"
              rows={3}
              maxLength={2000}
              placeholder="e.g. Room 101 - Oceanfront suite with private terrace, panoramic lagoon view, king bed, and rain shower..."
              className="flex w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 disabled:cursor-not-allowed disabled:opacity-50"
              {...register("room_desc")}
            />
            {errors.room_desc && (
              <p className="text-xs text-red-600 font-medium">
                {errors.room_desc.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Room Type Select Dropdown */}
            <div className="space-y-2">
              <Label>Room Type *</Label>
              <Controller
                name="room_type_room_type_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value ? String(field.value) : ""}
                    onValueChange={(val) => field.onChange(Number(val))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Type..." />
                    </SelectTrigger>
                    <SelectContent>
                      {roomTypes.map((rt) => (
                        <SelectItem key={rt.room_type_id} value={String(rt.room_type_id)}>
                          {rt.type} ({rt.price} MUR)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.room_type_room_type_id && (
                <p className="text-xs text-red-600 font-medium">
                  {errors.room_type_room_type_id.message}
                </p>
              )}
            </div>

            {/* Room Status Select Dropdown */}
            <div className="space-y-2">
              <Label>Status *</Label>
              <Controller
                name="room_status"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Status..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Available">Available</SelectItem>
                      <SelectItem value="Maintenance">Maintenance</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.room_status && (
                <p className="text-xs text-red-600 font-medium">
                  {errors.room_status.message}
                </p>
              )}
            </div>
          </div>

          {/* Features Checklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Room Features</Label>
              <Link
                href="/admin/features"
                target="_blank"
                className="text-xs text-gold-600 hover:text-gold-700 hover:underline flex items-center gap-1 font-medium"
              >
                <Sparkles className="h-3 w-3" /> Manage Catalog
              </Link>
            </div>
            <Controller
              name="feature_ids"
              control={control}
              render={({ field }) => {
                const checkedIds = field.value || [];
                const handleToggle = (fid: number) => {
                  const newChecked = checkedIds.includes(fid)
                    ? checkedIds.filter((id) => id !== fid)
                    : [...checkedIds, fid];
                  field.onChange(newChecked);
                };

                if (features.length === 0) {
                  return (
                    <div className="p-3 border border-dashed border-slate-200 rounded-lg text-center bg-slate-50/50">
                      <p className="text-xs text-slate-500 italic">No features created yet.</p>
                      <Link
                        href="/admin/features"
                        target="_blank"
                        className="text-xs text-gold-600 hover:underline font-semibold mt-1 inline-block"
                      >
                        Create features in Features page &rarr;
                      </Link>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-2 gap-2 border border-slate-200 rounded-md p-3 max-h-[140px] overflow-y-auto bg-slate-50/50">
                    {features.map((f) => {
                      const isChecked = checkedIds.includes(f.feature_id);
                      return (
                        <label
                          key={f.feature_id}
                          className="flex items-center space-x-2 text-sm text-slate-700 cursor-pointer select-none hover:text-navy-900 transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggle(f.feature_id)}
                            className="rounded border-slate-300 text-gold-500 focus:ring-gold-500 h-4 w-4"
                          />
                          <span className="font-medium">{f.room_features}</span>
                        </label>
                      );
                    })}
                  </div>
                );
              }}
            />
          </div>

          {initialData && <AuditFieldsView data={initialData} />}

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="gold" disabled={isLoading} className="gap-2">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {initialData ? "Update Room" : "Save Room"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
