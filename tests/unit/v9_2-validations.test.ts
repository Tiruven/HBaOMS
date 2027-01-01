// @vitest-environment happy-dom
// tests/unit/v9_2-validations.test.ts
// Focused BVA & EP unit tests for v9.2.2 validation bounds (Tour duration & Pricing rule override %).

import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { validatePricingRateOverride } from "../../lib/staffValidation";
import { TourModal } from "../../components/modals/TourModal";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {} }));
vi.mock("../../components/shared/ImageUpload", () => ({
  ImageUpload: () => React.createElement("div", { "data-testid": "mock-image-upload" }),
}));

describe("v9.2.2 Validation Bounds (BVA & EP)", () => {
  it("[BVA] validatePricingRateOverride enforces strictly (-100%, 100%) excluding 0% and rejects malformed input", () => {
    // Empty & non-numeric invalid partitions
    expect(validatePricingRateOverride("").valid).toBe(false);
    expect(validatePricingRateOverride("   ").valid).toBe(false);
    expect(validatePricingRateOverride("abc").valid).toBe(false);
    expect(validatePricingRateOverride("20abc").valid).toBe(false);
    expect(validatePricingRateOverride("20abc").error).toMatch(/valid numeric/i);

    // Zero & outer boundaries rejected
    expect(validatePricingRateOverride("0")).toEqual({
      valid: false,
      error: "Rate override percentage cannot be zero.",
    });
    expect(validatePricingRateOverride("100").error).toMatch(/less than 100%/i);
    expect(validatePricingRateOverride("101").valid).toBe(false);
    expect(validatePricingRateOverride("-100").error).toMatch(/greater than -100%/i);
    expect(validatePricingRateOverride("-101").valid).toBe(false);

    // Valid inner boundaries
    expect(validatePricingRateOverride("-99")).toEqual({ valid: true, value: -99, error: null });
    expect(validatePricingRateOverride("-1")).toEqual({ valid: true, value: -1, error: null });
    expect(validatePricingRateOverride("1")).toEqual({ valid: true, value: 1, error: null });
    expect(validatePricingRateOverride("99")).toEqual({ valid: true, value: 99, error: null });
  });

  it("[BVA] TourModal enforces durations between 1 and 24 whole hours", async () => {
    const onSubmit = vi.fn(async () => ({ success: true }));
    const onClose = vi.fn();

    render(
      React.createElement(TourModal, {
        isOpen: true,
        onClose,
        onSubmit,
      })
    );

    const nameInput = screen.getByLabelText(/Tour Name/i);
    const durationInput = screen.getByLabelText(/Duration \(Hours/i);
    const form = durationInput.closest("form")!;

    fireEvent.change(nameInput, { target: { value: "Lagoon Tour" } });

    // Just below min (0 < 1) -> rejected
    fireEvent.change(durationInput, { target: { value: "0" } });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(screen.getByText(/Duration must be at least 1 hour/i)).toBeTruthy();
    });
    expect(onSubmit).not.toHaveBeenCalled();

    // At exact min (1) -> accepted
    fireEvent.change(durationInput, { target: { value: "1" } });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    // Just above max (25 > 24) -> rejected
    fireEvent.change(durationInput, { target: { value: "25" } });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(screen.getByText(/Duration cannot exceed 24 hours/i)).toBeTruthy();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // At exact max (24) -> accepted
    fireEvent.change(durationInput, { target: { value: "24" } });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(2);
    });
  });
});
