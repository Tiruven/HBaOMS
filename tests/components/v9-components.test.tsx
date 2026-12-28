// @vitest-environment happy-dom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    storage: {
      from: () => ({
        getPublicUrl: (p: string) => ({ data: { publicUrl: `https://mock.storage/${p}` } }),
      }),
    },
  },
}));

import { RoomCard } from "@/components/customer/RoomCard";
import { RoomDetailsModal } from "@/components/customer/RoomDetailsModal";
import { CountryNationalityFields } from "@/components/customer/CountryNationalityFields";
import type { Room } from "@/lib/types";

afterEach(() => {
  cleanup();
});

const SAMPLE_ROOM: Room = {
  room_id: 101,
  room_desc: "Oceanfront luxury suite with private balcony and rain shower.",
  room_status: "Available",
  room_type_room_type_id: 1,
  image_path: "https://example.com/room-main.jpg",
  gallery_images: [
    "https://example.com/room-bed.jpg",
    "https://example.com/room-bath.jpg",
  ],
  room_type: {
    room_type_id: 1,
    type: "Ocean Suite",
    price: 8000,
    size: 55,
    max_adults: 2,
    max_children: 1,
  },
  room_feature: [
    { feature: { feature_id: 1, room_features: "King Bed", feature_desc: "Orthopedic mattress" } },
    { feature: { feature_id: 2, room_features: "Sea View", feature_desc: "Lagoon panorama" } },
  ],
};

describe("v9 Component Tests", () => {
  it("RoomCard shows photo count badge, opens details on card click & View button, and stops propagation on Select Room", () => {
    const onSelect = vi.fn();
    const onViewDetails = vi.fn();

    render(
      <RoomCard
        room={SAMPLE_ROOM}
        rateOverride={10}
        overrideReason="Peak Season"
        onSelect={onSelect}
        onViewDetails={onViewDetails}
      />
    );

    expect(screen.getByText("3 photos")).toBeTruthy();

    fireEvent.click(screen.getByText("View"));
    expect(onViewDetails).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Select Room"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onViewDetails).toHaveBeenCalledTimes(1);
  });

  it("RoomDetailsModal renders Booking.com-style slider with next/prev, thumbnail pagination, amenities & CTA", () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();

    render(
      <RoomDetailsModal
        room={SAMPLE_ROOM}
        isOpen={true}
        onClose={onClose}
        onSelect={onSelect}
        rateOverride={-10}
        overrideReason="Early Bird"
      />
    );

    expect(screen.getByTestId("room-slide-counter").textContent?.trim()).toBe("1 / 3");
    expect(screen.getByText("Oceanfront luxury suite with private balcony and rain shower.")).toBeTruthy();
    expect(screen.getByText("King Bed")).toBeTruthy();
    expect(screen.getByText("Sea View")).toBeTruthy();
    expect(screen.getByText("55 m²")).toBeTruthy();

    // Advance slider
    fireEvent.click(screen.getByLabelText("Next room photo"));
    expect(screen.getByTestId("room-slide-counter").textContent?.trim()).toBe("2 / 3");

    // Go back
    fireEvent.click(screen.getByLabelText("Previous room photo"));
    expect(screen.getByTestId("room-slide-counter").textContent?.trim()).toBe("1 / 3");

    // Click thumbnail 3
    fireEvent.click(screen.getByLabelText("View photo 3"));
    expect(screen.getByTestId("room-slide-counter").textContent?.trim()).toBe("3 / 3");

    // Trigger CTA
    fireEvent.click(screen.getByText("Select & Book Room"));
    expect(onSelect).toHaveBeenCalledWith(SAMPLE_ROOM);
  });

  it("CountryNationalityFields renders paired dropdowns and preserves custom legacy values", () => {
    const onCountryChange = vi.fn();
    const onNationalityChange = vi.fn();

    render(
      <CountryNationalityFields
        country="Customland"
        nationality="Customian"
        onCountryChange={onCountryChange}
        onNationalityChange={onNationalityChange}
      />
    );

    expect(screen.getByLabelText("Country of Residence").textContent).toContain("Customland");
    expect(screen.getByLabelText("Nationality").textContent).toContain("Customian");
  });
});
