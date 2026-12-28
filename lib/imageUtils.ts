// lib/imageUtils.ts

import { supabase } from "@/lib/supabaseClient";

export const MAX_IMAGE_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

// High-quality fallback photos from Unsplash for Mauritius resort aesthetic
export const FALLBACK_IMAGES = {
  room: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80",
  roomExecutive: "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=80",
  roomStandard: "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80",
  service: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1200&q=80",
  tour: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80",
};

/**
 * Resolves an image path from Supabase storage into a full public URL,
 * or returns a themed fallback image if no path is provided.
 */
export function getImageUrl(
  imagePath?: string | null,
  fallbackCategory: "room" | "service" | "tour" = "room"
): string {
  if (!imagePath || typeof imagePath !== "string" || imagePath.trim() === "") {
    return FALLBACK_IMAGES[fallbackCategory];
  }

  // If already an absolute URL (e.g. Unsplash or external CDN)
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }

  // Clean relative path (remove leading slashes)
  const cleanPath = imagePath.replace(/^\/+/, "");

  const { data } = supabase.storage.from("catalog-images").getPublicUrl(cleanPath);
  return data?.publicUrl || FALLBACK_IMAGES[fallbackCategory];
}

/**
 * Safely parses room gallery_images from Supabase (string[], JSON string, or null).
 */
export function parseGalleryImages(raw?: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string" && item.trim() !== "");
      }
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Resolves the full ordered, deduplicated list of slide image URLs for a room:
 * main display photo first (room.image_path || room_type.image_path), then gallery_images.
 * Always guarantees at least one fallback image URL.
 */
export function getRoomGalleryImages(room: {
  image_path?: string | null;
  gallery_images?: string[] | string | null;
  room_type?: { image_path?: string | null } | null;
}): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];

  const mainRaw = room.image_path || room.room_type?.image_path || null;
  if (mainRaw && mainRaw.trim() !== "") {
    const resolvedMain = getImageUrl(mainRaw, "room");
    if (!seen.has(resolvedMain)) {
      seen.add(resolvedMain);
      urls.push(resolvedMain);
    }
  }

  for (const slidePath of parseGalleryImages(room.gallery_images)) {
    const resolved = getImageUrl(slidePath, "room");
    if (!seen.has(resolved)) {
      seen.add(resolved);
      urls.push(resolved);
    }
  }

  if (urls.length === 0) {
    urls.push(FALLBACK_IMAGES.room);
  }

  return urls;
}

