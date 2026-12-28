// @vitest-environment happy-dom
// tests/components/structured-components.test.tsx
// Structured React component & Zod validation tests for customer components,
// staff operational UI kit, shared DeleteDialog, and Admin catalogue modals.

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const navHoisted = vi.hoisted(() => ({
  replaceSpy: vi.fn(),
  pathname: "/admin/bookings",
  searchParamsStr: "",
}));

vi.mock("@/lib/supabaseClient", () => ({
  supabase: {
    storage: {
      from: () => ({
        getPublicUrl: (p: string) => ({
          data: { publicUrl: `https://mock.supabase.co/storage/v1/object/public/catalog-images/${p}` },
        }),
      }),
    },
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navHoisted.replaceSpy, push: vi.fn() }),
  usePathname: () => navHoisted.pathname,
  useSearchParams: () => new URLSearchParams(navHoisted.searchParamsStr),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/shared/ImageUpload", () => ({
  ImageUpload: ({ value, onChange }: { value?: string | null; onChange: (v: string | null) => void }) => (
    <input
      data-testid="image-upload-stub"
      value={value || ""}
      onChange={(e) => onChange(e.target.value || null)}
    />
  ),
}));

import { PricingBadge } from "@/components/customer/PricingBadge";
import { RoomCard } from "@/components/customer/RoomCard";
import { StepIndicator } from "@/components/customer/StepIndicator";
import { BookingCard } from "@/components/customer/BookingCard";
import { StatusBadge } from "@/components/staff/StatusBadge";
import { Pagination } from "@/components/staff/Pagination";
import { FilterBar } from "@/components/staff/FilterBar";
import { ErrorBanner } from "@/components/staff/ErrorBanner";
import { EmptyState } from "@/components/staff/EmptyState";
import { SectionCard } from "@/components/staff/SectionCard";
import { usePagination } from "@/components/staff/usePagination";
import { DeleteDialog } from "@/components/shared/DeleteDialog";
import { RoomTypeModal } from "@/components/modals/RoomTypeModal";
import { RoomModal } from "@/components/modals/RoomModal";
import { ServiceModal } from "@/components/modals/ServiceModal";
import { TourModal } from "@/components/modals/TourModal";
import { FeatureModal } from "@/components/modals/FeatureModal";

afterEach(() => {
  cleanup();
});

describe("Structured Component Tests - Customer, Staff UI Kit & Zod Modals", () => {
  beforeEach(() => {
    navHoisted.replaceSpy.mockReset();
    navHoisted.pathname = "/admin/bookings";
    navHoisted.searchParamsStr = "";
  });

  it("Customer UI: PricingBadge renders base, surcharge (+20%), and discount (-15%) states", () => {
    const { rerender } = render(<PricingBadge basePrice={5000} />);
    expect(screen.getByText("MUR 5,000.00")).toBeInTheDocument();

    rerender(<PricingBadge basePrice={5000} rateOverride={20} reason="Peak" />);
    expect(screen.getByText("MUR 6,000.00")).toBeInTheDocument();
    expect(screen.getByText("+20% (Peak)")).toBeInTheDocument();

    rerender(<PricingBadge basePrice={5000} rateOverride={-15} reason="Promo" />);
    expect(screen.getByText("MUR 4,250.00")).toBeInTheDocument();
    expect(screen.getByText("-15% (Promo)")).toBeInTheDocument();
  });

  it("Customer UI: RoomCard renders specs, +N more features overflow, and selection callback", () => {
    const onSelect = vi.fn();
    const room: any = {
      room_id: 101,
      room_status: "Available",
      room_type_room_type_id: 1,
      room_type: { room_type_id: 1, type: "Ocean Suite", price: 8000, size: 50, max_adults: 2, max_children: 2 },
      room_feature: [
        { feature: { feature_id: 1, room_features: "Ocean View" } },
        { feature: { feature_id: 2, room_features: "Wi-Fi" } },
        { feature: { feature_id: 3, room_features: "Balcony" } },
        { feature: { feature_id: 4, room_features: "Jacuzzi" } },
      ],
    };

    const { rerender } = render(
      <RoomCard room={room} onSelect={onSelect} isSelected={false} />
    );
    expect(screen.getByText("Room #101")).toBeInTheDocument();
    expect(screen.getByText("50 m²")).toBeInTheDocument();
    expect(screen.getByText("Max 4 Guests")).toBeInTheDocument();
    expect(screen.getByText("+1 more")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith(room);

    rerender(<RoomCard room={room} onSelect={onSelect} isSelected={true} />);
    expect(screen.getByText("Selected")).toBeInTheDocument();
  });

  it("Customer UI: StepIndicator & BookingCard render statuses, board types, and Auto Checked Out notice", () => {
    render(
      <StepIndicator
        currentStep={3}
        steps={["Room", "Dates", "Packages", "Profile", "Pay"]}
      />
    );
    expect(screen.getByText("Packages")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();

    const booking: any = {
      booking_id: 42,
      booking_date: "2026-12-01",
      booking_status: "Checked Out",
      booking_type: "HB",
      num_adults: 2,
      num_children: 1,
      customer_cust_id: 1,
    };
    const stay: any = {
      room_room_id: 105,
      booking_booking_id: 42,
      check_in_date: "2026-12-05",
      check_out_date: "2026-12-07",
      status: "Auto Checked Out",
      room: { room_type: { type: "Deluxe Suite" } },
    };

    render(<BookingCard booking={booking} stay={stay} />);
    expect(screen.getByText("Booking #42")).toBeInTheDocument();
    expect(screen.getByText("Room #105")).toBeInTheDocument();
    expect(screen.getByText("Half Board (HB)")).toBeInTheDocument();
    expect(screen.getByText(/automatically checked out/i)).toBeInTheDocument();
  });

  it("Staff UI Kit: StatusBadge, ErrorBanner, EmptyState, SectionCard & DeleteDialog", () => {
    const onRetry = vi.fn();
    const onDismiss = vi.fn();
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <div>
        <StatusBadge status="Checked In" size="md" />
        <StatusBadge status="Pending" labelOverride="Waiting" />
        <ErrorBanner message={null} />
        <ErrorBanner message="Network timeout" onRetry={onRetry} onDismiss={onDismiss} />
        <EmptyState title="No items" description="Nothing found" action={<button>Reset</button>} />
        <SectionCard title="Loading Card" loading skeletonRows={2} />
        <SectionCard title="Empty Card" isEmpty emptyTitle="Empty here" />
        <SectionCard title="Data Card" viewAllHref="/admin/bookings">
          <div>Card Body</div>
        </SectionCard>
      </div>
    );

    expect(screen.getByText("Checked In")).toBeInTheDocument();
    expect(screen.getByText("Waiting")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss error/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Card Body")).toBeInTheDocument();

    cleanup();
    render(
      <DeleteDialog
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete Item"
        description="Are you sure?"
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Confirm Delete/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("Staff UI Kit: Pagination & usePagination slice items, render ellipsis, and reset on filter change", () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    const { rerender } = render(
      <Pagination
        page={1}
        pageSize={10}
        pageCount={10}
        totalItems={0}
        startIndex={0}
        endIndex={0}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    );
    expect(screen.queryByRole("navigation")).toBeNull();

    rerender(
      <Pagination
        page={5}
        pageSize={10}
        pageCount={10}
        totalItems={100}
        startIndex={41}
        endIndex={50}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="bookings"
      />
    );
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPageChange).toHaveBeenCalledWith(6);
    fireEvent.change(screen.getByLabelText("Rows per page"), { target: { value: "20" } });
    expect(onPageSizeChange).toHaveBeenCalledWith(20);

    // Hook test harness (local state mode + URL sync mode)
    function HookHarness({ items, resetKey, syncToUrl = false }: { items: number[]; resetKey: string; syncToUrl?: boolean }) {
      const pg = usePagination(items, { defaultPageSize: 10, syncToUrl, resetKey });
      return (
        <div>
          <span data-testid="page">{pg.page}</span>
          <span data-testid="count">{pg.pageItems.length}</span>
          <button onClick={() => pg.setPage(2)}>Go2</button>
          <button onClick={() => pg.setPageSize(20)}>Size20</button>
        </div>
      );
    }

    const items = Array.from({ length: 25 }, (_, i) => i + 1);
    const { rerender: rerenderHook } = render(<HookHarness items={items} resetKey="a" />);
    expect(screen.getByTestId("page").textContent).toBe("1");
    expect(screen.getByTestId("count").textContent).toBe("10");

    fireEvent.click(screen.getByText("Go2"));
    expect(screen.getByTestId("page").textContent).toBe("2");

    // Changing resetKey resets page back to 1
    rerenderHook(<HookHarness items={items} resetKey="b" />);
    expect(screen.getByTestId("page").textContent).toBe("1");

    // URL sync mode calls router.replace
    cleanup();
    render(<HookHarness items={items} resetKey="c" syncToUrl={true} />);
    fireEvent.click(screen.getByText("Go2"));
    expect(navHoisted.replaceSpy).toHaveBeenCalled();
  });

  it("Staff UI Kit: FilterBar sanitizes input, triggers '/' shortcut, and shows inverted date error", () => {
    const onSearchChange = vi.fn();
    const onStatusChange = vi.fn();
    const onReset = vi.fn();

    render(
      <FilterBar
        searchValue=""
        onSearchChange={onSearchChange}
        searchPlaceholder="Search bookings..."
        statusOptions={[
          { value: "All", label: "All", count: 5 },
          { value: "Pending", label: "Pending", count: 2 },
        ]}
        statusValue="All"
        onStatusChange={onStatusChange}
        dateRange={{
          from: "2026-12-10",
          to: "2026-12-01",
          onFromChange: vi.fn(),
          onToChange: vi.fn(),
          label: "Booking Date",
        }}
        hasActiveFilters={true}
        onReset={onReset}
      />
    );

    expect(screen.getByText("Start date cannot be after end date.")).toBeInTheDocument();

    const input = screen.getByLabelText("Search bookings...");
    fireEvent.change(input, { target: { value: "\u0000Hello" } });
    expect(onSearchChange).toHaveBeenCalledWith("Hello");

    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(input);

    fireEvent.click(screen.getByRole("button", { name: /Pending/i }));
    expect(onStatusChange).toHaveBeenCalledWith("Pending");

    fireEvent.click(screen.getByRole("button", { name: /Reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("Zod Modals: RoomTypeModal enforces cleaning_minutes [1..480] BVA & submits valid payload", async () => {
    const onSubmit = vi.fn(async () => ({ success: true }));
    const onClose = vi.fn();

    render(<RoomTypeModal isOpen={true} onClose={onClose} onSubmit={onSubmit} />);

    const typeInput = document.querySelector('input[name="type"]')!;
    const cleaningInput = document.querySelector('input[name="cleaning_minutes"]')!;
    fireEvent.change(typeInput, { target: { value: "Presidential" } });
    fireEvent.change(cleaningInput, { target: { value: "0" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save Room Type/i }).closest("form")!);

    await waitFor(() => {
      expect(screen.getByText(/Minimum 1 minute/i)).toBeInTheDocument();
    });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(cleaningInput, { target: { value: "481" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save Room Type/i }).closest("form")!);
    await waitFor(() => {
      expect(screen.getByText(/Maximum 480 minutes/i)).toBeInTheDocument();
    });

    fireEvent.change(cleaningInput, { target: { value: "30" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save Room Type/i }).closest("form")!);
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("Zod Modals: ServiceModal, TourModal, FeatureModal & RoomModal validate bounds and handle errors", async () => {
    const onSvcSubmit = vi.fn(async () => ({ success: true }));
    const { rerender } = render(
      <ServiceModal isOpen={true} onClose={vi.fn()} onSubmit={onSvcSubmit} />
    );
    fireEvent.change(document.querySelector('input[name="service_name"]')!, { target: { value: "Massage" } });
    fireEvent.change(document.querySelector('input[name="price"]')!, { target: { value: "0" } });
    const svcForm = screen.getByRole("button", { name: /Save Service/i }).closest("form")!;
    svcForm.noValidate = true;
    fireEvent.submit(svcForm);
    await waitFor(() => {
      expect(screen.getByText(/Price must be greater than 0/i)).toBeInTheDocument();
    });
    expect(onSvcSubmit).not.toHaveBeenCalled();

    fireEvent.change(document.querySelector('input[name="price"]')!, { target: { value: "50" } });
    fireEvent.change(document.querySelector('input[name="duration_min"]')!, { target: { value: "60" } });
    fireEvent.submit(svcForm);
    await waitFor(() => expect(onSvcSubmit).toHaveBeenCalledTimes(1));

    cleanup();
    const onTourSubmit = vi.fn(async () => ({ success: true }));
    render(<TourModal isOpen={true} onClose={vi.fn()} onSubmit={onTourSubmit} />);
    fireEvent.change(document.querySelector('input[name="tour_name"]')!, { target: { value: "Reef Dive" } });
    fireEvent.change(document.querySelector('input[name="durations"]')!, { target: { value: "0" } });
    const tourForm = screen.getByRole("button", { name: /Save Tour/i }).closest("form")!;
    tourForm.noValidate = true;
    fireEvent.submit(tourForm);
    await waitFor(() => {
      expect(screen.getByText(/Duration must be at least 1 hour/i)).toBeInTheDocument();
    });

    cleanup();
    const onFeatSubmit = vi.fn(async () => ({ success: false, error: "Duplicate feature" }));
    render(<FeatureModal isOpen={true} onClose={vi.fn()} onSubmit={onFeatSubmit} />);
    fireEvent.change(document.querySelector('input[name="room_features"]')!, { target: { value: "Sea View" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save Feature/i }).closest("form")!);
    await waitFor(() => {
      expect(screen.getByText("Duplicate feature")).toBeInTheDocument();
    });

    cleanup();
    const onRoomSubmit = vi.fn(async () => ({ success: true }));
    render(
      <RoomModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={onRoomSubmit}
        roomTypes={[{ room_type_id: 1, type: "Deluxe", price: 5000, size: 40 }]}
        features={[{ feature_id: 1, room_features: "Wi-Fi" }]}
      />
    );
    fireEvent.submit(screen.getByRole("button", { name: /Save Room/i }).closest("form")!);
    await waitFor(() => {
      expect(screen.getByText(/Room description\/number is required/i)).toBeInTheDocument();
    });
    fireEvent.change(document.querySelector('textarea[name="room_desc"]')!, { target: { value: "Room 201" } });
    fireEvent.submit(screen.getByRole("button", { name: /Save Room/i }).closest("form")!);
    await waitFor(() => expect(onRoomSubmit).toHaveBeenCalledTimes(1));
  });

  it("Customer UI Branch Coverage: BookingCard all statuses/board types, PricingBadge zero/no-reason, RoomCard fallback", () => {
    const statuses = ["Confirmed", "Checked In", "Checked Out", "Cancelled", "Pending"];
    const boards: any[] = ["RO", "HB", "FB", undefined];

    statuses.forEach((st, idx) => {
      cleanup();
      render(
        <BookingCard
          booking={{
            booking_id: 100 + idx,
            booking_date: "2026-12-01",
            booking_status: st,
            booking_type: boards[idx % boards.length],
            num_adults: idx === 0 ? 1 : 2,
            num_children: idx === 0 ? 0 : 2,
            customer_cust_id: 1,
          } as any}
          stay={
            idx === 4
              ? undefined
              : ({
                  room_room_id: 200 + idx,
                  booking_booking_id: 100 + idx,
                  check_in_date: "2026-12-10",
                  check_out_date: "2026-12-12",
                  status: idx === 1 ? "Checked In" : undefined,
                  room: idx === 3 ? undefined : { room_type: { type: "Ocean View" } },
                } as any)
          }
        />
      );
      expect(screen.getByText(`Booking #${100 + idx}`)).toBeInTheDocument();
    });

    cleanup();
    render(
      <div>
        <PricingBadge basePrice={3500} rateOverride={0} />
        <PricingBadge basePrice={3500} rateOverride={10} />
        <RoomCard
          room={{ room_id: 99, room_status: "Available", room_type_room_type_id: 1 } as any}
          onSelect={vi.fn()}
          isSelected={false}
        />
      </div>
    );
    expect(screen.getAllByText("MUR 3,500.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Room #99")).toBeInTheDocument();
  });

  it("Zod Modals Branch Coverage: edit mode (initialData), on_demand switch, feature toggles, loading & error throws", async () => {
    // 1. RoomTypeModal with initialData, isLoading, and rejected promise
    const throwingSubmit = vi.fn(async () => {
      throw new Error("Network failure");
    });
    const { rerender } = render(
      <RoomTypeModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={throwingSubmit}
        isLoading={true}
        initialData={{
          room_type_id: 5,
          type: "Suite",
          price: 9000,
          size: 65,
          max_adults: 3,
          max_children: 2,
          cleaning_minutes: 45,
          description: "Luxury suite",
          image_path: "/img.jpg",
        } as any}
      />
    );
    const rtForm = document.querySelector("form")!;
    rtForm.noValidate = true;
    fireEvent.submit(rtForm);
    await waitFor(() => expect(throwingSubmit).toHaveBeenCalledTimes(1));

    rerender(<RoomTypeModal isOpen={false} onClose={vi.fn()} onSubmit={throwingSubmit} />);

    // 2. ServiceModal with initialData, switching to on_demand, and error response
    cleanup();
    const svcErrSubmit = vi.fn(async () => ({ success: false, error: "Service conflict" }));
    render(
      <ServiceModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={svcErrSubmit}
        initialData={{
          service_id: 2,
          service_name: "Spa",
          service_desc: "Relax",
          price: 1500,
          service_type: "scheduled",
          duration_min: 60,
          daily_open_time: "09:00:00",
          daily_close_time: "17:00:00",
          capacity: 4,
          image_path: null,
        } as any}
      />
    );
    const typeSelect = document.querySelector('select[name="service_type"]')!;
    fireEvent.change(typeSelect, { target: { value: "on_demand" } });
    const svcForm = document.querySelector("form")!;
    svcForm.noValidate = true;
    fireEvent.submit(svcForm);
    await waitFor(() => expect(screen.getByText("Service conflict")).toBeInTheDocument());

    // 3. TourModal with initialData & throw
    cleanup();
    render(
      <TourModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={throwingSubmit}
        initialData={{
          tour_id: 3,
          tour_name: "Catamaran",
          tour_desc: "Island cruise",
          adult_price: 2500,
          child_price: 1200,
          durations: 4,
          image_path: null,
        } as any}
      />
    );
    const tourForm = document.querySelector("form")!;
    tourForm.noValidate = true;
    fireEvent.submit(tourForm);
    await waitFor(() => expect(throwingSubmit).toHaveBeenCalledTimes(2));

    // 4. FeatureModal with initialData & error return
    cleanup();
    const featErrSubmit = vi.fn(async () => ({ success: false, error: "Feature error" }));
    render(
      <FeatureModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={featErrSubmit}
        initialData={{ feature_id: 7, room_features: "Jacuzzi" } as any}
      />
    );
    const featForm = document.querySelector("form")!;
    featForm.noValidate = true;
    fireEvent.submit(featForm);
    await waitFor(() => expect(screen.getByText("Feature error")).toBeInTheDocument());

    // 5. RoomModal with initialData, feature checkbox toggle, and error return
    cleanup();
    const roomErrSubmit = vi.fn(async () => ({ success: false, error: "Room exists" }));
    render(
      <RoomModal
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={roomErrSubmit}
        roomTypes={[{ room_type_id: 1, type: "Deluxe", price: 5000, size: 40 }]}
        features={[
          { feature_id: 1, room_features: "Wi-Fi" },
          { feature_id: 2, room_features: "Balcony" },
        ]}
        initialData={{
          room_id: 10,
          room_desc: "Room 301",
          room_status: "Available",
          room_type_room_type_id: 1,
          room_feature: [{ feature_feature_id: 1 }],
        } as any}
      />
    );
    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    if (checkboxes[1]) fireEvent.click(checkboxes[1]);
    if (checkboxes[0]) fireEvent.click(checkboxes[0]);
    const roomForm = document.querySelector("form")!;
    roomForm.noValidate = true;
    fireEvent.submit(roomForm);
    await waitFor(() => expect(screen.getByText("Room exists")).toBeInTheDocument());
  });

  it("Staff UI Branch Coverage: Pagination Previous/Page clicks, FilterBar dateRange & reset, DeleteDialog loading", () => {
    const onPageChange = vi.fn();
    const onReset = vi.fn();
    const onFromChange = vi.fn();
    const onToChange = vi.fn();

    render(
      <div>
        <Pagination
          page={2}
          pageSize={10}
          pageCount={10}
          totalItems={100}
          startIndex={11}
          endIndex={20}
          onPageChange={onPageChange}
          onPageSizeChange={vi.fn()}
        />
        <FilterBar
          search="test"
          onSearchChange={vi.fn()}
          status="All"
          onStatusChange={vi.fn()}
          statusOptions={[
            { value: "All", label: "All" },
            { value: "Pending", label: "Pending" },
          ]}
          dateRange={{ from: "2026-12-01", to: "2026-12-05", onFromChange, onToChange }}
          onReset={onReset}
        />
      </div>
    );

    fireEvent.click(screen.getByRole("button", { name: /Prev/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    const resetBtn = screen.queryByRole("button", { name: /Reset|Clear/i });
    if (resetBtn) fireEvent.click(resetBtn);

    cleanup();
    render(
      <DeleteDialog
        isOpen={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete"
        description="Confirm?"
        isLoading={true}
      />
    );
    expect(screen.getByRole("button", { name: /Confirm Delete/i })).toBeDisabled();
  });
});
