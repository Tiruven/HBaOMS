// app/customer/booking/new/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { supabase } from "@/lib/supabaseClient";
import { Room, PricingRule } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { getImageUrl } from "@/lib/imageUtils";
import { calculateVat } from "@/lib/pricing";
import { getEffectiveRoomPrice } from "@/lib/searchUtils";
import { getRoomReadiness, RoomReadinessMaintInput } from "@/lib/roomReadiness";
import { StepIndicator } from "@/components/customer/StepIndicator";
import { PricingBadge } from "@/components/customer/PricingBadge";
import { CountryNationalityFields } from "@/components/customer/CountryNationalityFields";
import { isPassportRequired, validateGuestPassport } from "@/lib/countries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  BedDouble,
  Calendar,
  Sparkles,
  CreditCard,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
  AlertCircle,
  ShieldCheck,
  Users,
  Compass,
} from "lucide-react";

import { mauritiusToday, addDaysToMauritiusDate } from "@/lib/time";

const WIZARD_STEPS = [
  "Select Room",
  "Dates & Board",
  "Guest Profile",
  "Review & Pay",
];

function findNextAvailableDates(
  requestedInStr: string,
  durationDays: number,
  stays: { in: string; out: string }[]
) {
  let candInStr = requestedInStr || mauritiusToday();
  let isAvailable = false;
  let loops = 0;

  while (!isAvailable && loops < 100) {
    loops++;
    const candOutStr = addDaysToMauritiusDate(candInStr, durationDays);
    const overlap = stays.find((s) => candInStr < s.out && candOutStr > s.in);

    if (overlap) {
      candInStr = overlap.out;
    } else {
      isAvailable = true;
    }
  }

  const nextOutStr = addDaysToMauritiusDate(candInStr, durationDays);
  return { checkIn: candInStr, checkOut: nextOutStr };
}

// Check next available date range for the selected room

export default function BookingWizardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedRoomId = searchParams.get("roomId");
  const { user } = useUser();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [loadingData, setLoadingData] = useState<boolean>(true);

  // Database Catalog Data
  const [rooms, setRooms] = useState<Room[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);

  // Wizard Selections
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [checkInDate, setCheckInDate] = useState<string>("");
  const [checkOutDate, setCheckOutDate] = useState<string>("");
  const [boardType, setBoardType] = useState<"RO" | "HB" | "FB">("RO");
  const [numAdults, setNumAdults] = useState<number>(1);
  const [numChildren, setNumChildren] = useState<number>(0);

  // Guest Details Form
  const [fname, setFname] = useState<string>("");
  const [lname, setLname] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [contactInfo, setContactInfo] = useState<string>("");
  const [nationality, setNationality] = useState<string>("Mauritian");
  const [passportNumber, setPassportNumber] = useState<string>("");
  const [country, setCountry] = useState<string>("Mauritius");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [suggestedDates, setSuggestedDates] = useState<{ checkIn: string; checkOut: string } | null>(null);

  // Payment Processing State
  const [isRedirectingToStripe, setIsRedirectingToStripe] = useState<boolean>(false);
  const [occupiedStays, setOccupiedStays] = useState<{ in: string; out: string }[]>([]);

  useEffect(() => {
    async function fetchOccupiedStays() {
      if (!selectedRoom) return;
      try {
        const todayStr = mauritiusToday();
        const { data } = await supabase
          .from("check_in_out")
          .select("check_in_date, check_out_date, booking!inner(booking_status)")
          .eq("room_room_id", selectedRoom.room_id)
          .in("booking.booking_status", ["Confirmed", "Checked In"])
          .gte("check_out_date", todayStr);

        if (data) {
          setOccupiedStays(
            data
              .map((d) => ({
                in: d.check_in_date.split("T")[0],
                out: d.check_out_date.split("T")[0],
              }))
              .filter((stay) => stay.out >= todayStr)
          );
        }
      } catch (e) {
        console.error("Error fetching occupied stays:", e);
      }
    }
    fetchOccupiedStays();
  }, [selectedRoom]);

  useEffect(() => {
    async function loadCatalog() {
      setLoadingData(true);
      try {
        const [rRes, prRes, mrRes] = await Promise.all([
          supabase.from("room").select("*, room_type(*), room_feature(feature(*))"),
          supabase.from("pricing_rule").select("*"),
          supabase
            .from("maintenance_request")
            .select("maintenance_id, room_room_id, priority, request_status, mr_desc")
            .in("request_status", ["Pending", "In Progress", "Open"]),
        ]);

        if (rRes.data) {
          const allMaint = mrRes.data || [];
          const nowDate = new Date();
          const availableRooms = (rRes.data as Room[]).filter((r) => {
            const roomMaint: RoomReadinessMaintInput[] = allMaint
              .filter((m: any) => m.room_room_id === r.room_id)
              .map((m: any) => ({
                maintenanceId: m.maintenance_id,
                priority: m.priority,
                status: m.request_status,
                description: m.mr_desc,
              }));
            const readiness = getRoomReadiness({
              roomId: r.room_id,
              storedRoomStatus: r.room_status === "Maintenance" ? "Maintenance" : "Available",
              cleaningMinutes: Number(r.room_type?.cleaning_minutes) || 45,
              now: nowDate,
              activeOrLastStay: null,
              openHousekeepingRequests: [],
              openMaintenanceTickets: roomMaint,
            });
            // Routine post-checkout Cleaning never blocks the booking wizard;
            // only Maintenance (stored or High/Urgent ticket) and date overlap block.
            return !readiness.isBlockedForWizard;
          });

          setRooms(availableRooms);
          if (preselectedRoomId) {
            const found = availableRooms.find((r) => r.room_id === Number(preselectedRoomId));
            if (found) setSelectedRoom(found);
          } else if (availableRooms.length > 0) {
            setSelectedRoom(availableRooms[0]);
          }
        }
        if (prRes.data) setPricingRules(prRes.data);

        // Pre-fill dates using search params if provided, or default to Mauritius calendar
        const paramCheckIn = searchParams.get("checkIn");
        const paramCheckOut = searchParams.get("checkOut");
        const paramAdults = searchParams.get("adults");
        const paramChildren = searchParams.get("children");

        const todayStr = mauritiusToday();
        const tomorrowStr = addDaysToMauritiusDate(todayStr, 3);
        setCheckInDate(paramCheckIn || todayStr);
        setCheckOutDate(paramCheckOut || tomorrowStr);

        if (paramAdults) {
          const a = Number(paramAdults);
          if (!isNaN(a) && a >= 1) setNumAdults(a);
        }
        if (paramChildren) {
          const c = Number(paramChildren);
          if (!isNaN(c) && c >= 0) setNumChildren(c);
        }

        // Pre-fill user profile from Clerk & saved customer DB record
        if (user) {
          const userEmail = user.primaryEmailAddress?.emailAddress || "";
          setFname(user.firstName || "");
          setLname(user.lastName || "");
          setEmail(userEmail);

          if (userEmail) {
            const { data: savedCust } = await supabase
              .from("customer")
              .select("contact_info, nationality, passport_number, country")
              .ilike("email", userEmail.trim())
              .maybeSingle();

            if (savedCust) {
              if (savedCust.contact_info && savedCust.contact_info !== "N/A") {
                setContactInfo(savedCust.contact_info);
              }
              if (savedCust.nationality) setNationality(savedCust.nationality);
              if (savedCust.passport_number) setPassportNumber(savedCust.passport_number);
              if (savedCust.country) setCountry(savedCust.country);
            }
          }
        }
      } catch (err) {
        console.error("Error loading catalog:", err);
      } finally {
        setLoadingData(false);
      }
    }

    loadCatalog();
  }, [user, preselectedRoomId]);

  useEffect(() => {
    if (preselectedRoomId) {
      setCurrentStep(2);
    }
  }, [preselectedRoomId]);

  // Helper to match active pricing rule with room and stay dates (shared with /customer/rooms and /)
  const getRuleForRoom = (room: Room | null, inDate?: string, outDate?: string) => {
    if (!room) return null;
    return (
      getEffectiveRoomPrice(
        room,
        inDate || checkInDate,
        outDate || checkOutDate,
        pricingRules
      ).activeRule ?? null
    );
  };

  // Calculations with dynamic Pricing Rules
  const calculateNights = () => {
    if (!checkInDate || !checkOutDate) return 1;
    const [y1, m1, d1] = checkInDate.split("-").map(Number);
    const [y2, m2, d2] = checkOutDate.split("-").map(Number);
    const diff = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
    return diff > 0 ? diff : 1;
  };

  const nights = calculateNights();
  const roomBasePrice = selectedRoom?.room_type?.price || 5000;
  const activePricingRule = getRuleForRoom(selectedRoom, checkInDate, checkOutDate);
  const rateOverridePercent = activePricingRule ? activePricingRule.rate_override : 0;
  const effectiveRoomRate = activePricingRule
    ? Math.round(roomBasePrice * (1 + rateOverridePercent / 100))
    : roomBasePrice;

  // Board Surcharges per night
  const boardSurchargePerNight = boardType === "HB" ? 1500 : boardType === "FB" ? 3000 : 0;
  const totalRoomCost = (effectiveRoomRate + boardSurchargePerNight) * nights;

  const subtotal = Math.max(0, totalRoomCost);
  const vatAmount = calculateVat(subtotal);
  const grandTotal = subtotal + vatAmount;

  // Max occupancy limits from room_type
  const maxAdultsAllowed = selectedRoom?.room_type?.max_adults || 2;
  const maxChildrenAllowed = selectedRoom?.room_type?.max_children ?? 2;

  // Navigation handlers
  const handleNextStep = async () => {
    setErrorMsg("");
    setSuggestedDates(null);

    if (currentStep === 1) {
      if (!selectedRoom) {
        setErrorMsg("Please select a room to proceed.");
        return;
      }
    }

    if (currentStep === 2) {
      if (!checkInDate || !checkOutDate) {
        setErrorMsg("Please select check-in and check-out dates.");
        return;
      }
      if (checkOutDate <= checkInDate) {
        setErrorMsg("Check-out date must be after check-in date.");
        return;
      }

      const todayStr = mauritiusToday();
      if (checkInDate < todayStr) {
        setErrorMsg("Check-in date cannot be in the past.");
        return;
      }

      // Validate Occupancy against room_type limits
      if (numAdults < 1) {
        setErrorMsg("At least 1 adult is required for the reservation.");
        return;
      }
      if (numAdults > maxAdultsAllowed) {
        setErrorMsg(`Selected room accommodates a maximum of ${maxAdultsAllowed} adults.`);
        return;
      }
      if (numChildren > maxChildrenAllowed) {
        setErrorMsg(`Selected room accommodates a maximum of ${maxChildrenAllowed} children (under 12).`);
        return;
      }

      if (selectedRoom) {
        const { data: stays, error } = await supabase
          .from("check_in_out")
          .select("check_in_date, check_out_date, booking!inner(booking_status)")
          .eq("room_room_id", selectedRoom.room_id)
          .eq("booking.booking_status", "Confirmed")
          .gte("check_out_date", todayStr);

        if (error) {
          console.error("Error checking availability:", error);
        } else if (stays) {
          const conflicting = stays.some((stay) => {
            const stayIn = stay.check_in_date.split("T")[0];
            const stayOut = stay.check_out_date.split("T")[0];
            return checkInDate < stayOut && checkOutDate > stayIn;
          });

          if (conflicting) {
            const activeStays = stays.map((s) => ({
              in: s.check_in_date.split("T")[0],
              out: s.check_out_date.split("T")[0],
            }));
            const nextDates = findNextAvailableDates(checkInDate, nights, activeStays);
            setSuggestedDates(nextDates);
            setErrorMsg("This room is already reserved for the selected dates. Please review the occupied ranges.");
            return;
          }
        }
      }
    }

    if (currentStep === 3) {
      if (!fname.trim() || !lname.trim() || !email.trim()) {
        setErrorMsg("Please provide your first name, last name, and contact email.");
        return;
      }

      const passportCheck = validateGuestPassport(nationality, passportNumber);
      if (!passportCheck.valid) {
        setErrorMsg(passportCheck.error || "Passport number is required for non-Mauritian guests.");
        return;
      }

      // Persist guest residence/nationality/contact/passport to customer table for future bookings
      try {
        const cleanEmail = email.trim();
        const { data: existingCust } = await supabase
          .from("customer")
          .select("cust_id")
          .ilike("email", cleanEmail)
          .maybeSingle();

        const profileUpdate = {
          cust_fname: fname.trim(),
          cust_lname: lname.trim(),
          contact_info: contactInfo.trim() || "N/A",
          nationality: nationality.trim() || "Mauritian",
          passport_number: passportNumber.trim() || null,
          country: country.trim() || "Mauritius",
        };

        if (existingCust) {
          await supabase.from("customer").update(profileUpdate).eq("cust_id", existingCust.cust_id);
        }
      } catch (saveErr) {
        console.warn("Could not save guest profile preferences:", saveErr);
      }
    }

    setCurrentStep((prev) => Math.min(prev + 1, 4));
  };

  const handlePrevStep = () => {
    setErrorMsg("");
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  // Stripe Checkout Session Trigger (Flow 1: Room Booking only)
  const handleProceedToStripe = async () => {
    setIsRedirectingToStripe(true);
    setErrorMsg("");

    try {
      const response = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutType: "booking",
          roomId: selectedRoom?.room_id,
          roomTypeName: selectedRoom?.room_type?.type,
          checkInDate,
          checkOutDate,
          boardType,
          numAdults,
          numChildren,
          selectedPackage: null,
          totalAmount: grandTotal,
          guestInfo: {
            fname,
            lname,
            email,
            contactInfo,
            nationality,
            passportNumber,
            country,
          },
          pricingRule: activePricingRule
            ? {
                pr_id: activePricingRule.pr_id,
                reason: activePricingRule.reason,
                rate_override: activePricingRule.rate_override,
                basePrice: roomBasePrice,
                effectivePrice: effectiveRoomRate,
              }
            : null,
        }),
      });

      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      } else if (data.sessionId) {
        router.push(`/customer/bookings`);
      } else {
        throw new Error(data.error || "Failed to initialize Stripe Checkout session.");
      }
    } catch (err: any) {
      console.error("Stripe Checkout Error:", err);
      setErrorMsg(err.message || "Checkout connection issue. Redirecting to bookings confirmation...");
      setTimeout(() => {
        router.push("/customer/bookings");
      }, 2000);
    } finally {
      setIsRedirectingToStripe(false);
    }
  };

  if (loadingData) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#A37836]" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Step Indicator Header */}
      <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-2xl border border-[#E5E2DC] dark:border-slate-700 shadow-sm">
        <h1 className="text-2xl font-extrabold text-[#1A202C] text-center mb-2">Reservation Wizard</h1>
        <StepIndicator currentStep={currentStep} steps={WIZARD_STEPS} />
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex flex-col gap-2 text-sm font-semibold">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {suggestedDates && (
            <div className="mt-2 pl-7 space-y-2">
              <p className="text-xs text-slate-600 font-medium">
                Suggested Next Available Dates: <strong>{formatDate(suggestedDates.checkIn)}</strong> to <strong>{formatDate(suggestedDates.checkOut)}</strong>
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCheckInDate(suggestedDates.checkIn);
                  setCheckOutDate(suggestedDates.checkOut);
                  setErrorMsg("");
                  setSuggestedDates(null);
                }}
                className="text-xs bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50 h-8"
              >
                Apply Suggested Dates
              </Button>
            </div>
          )}
        </div>
      )}

      {/* STEP 1: Room Selection */}
      {currentStep === 1 && (
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-2xl border border-[#E5E2DC] dark:border-slate-700 shadow-sm space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-[#1A202C] dark:text-slate-100">Step 1: Select Your Room</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">{rooms.length} Available Rooms</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {rooms.map((room) => {
              const isSelected = selectedRoom?.room_id === room.room_id;
              const rule = getRuleForRoom(room);
              const price = room.room_type?.price || 5000;

              return (
                <div
                  key={room.room_id}
                  onClick={() => setSelectedRoom(room)}
                  className={`h-full rounded-2xl border cursor-pointer transition-all flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-md ${
                    isSelected
                      ? "border-[#A37836] bg-[#F4EFE6] dark:bg-amber-950/30 ring-2 ring-[#A37836]"
                      : "border-[#E5E2DC] dark:border-slate-700 hover:border-[#A37836]/60 bg-white dark:bg-slate-900"
                  }`}
                >
                  <div className="flex flex-col flex-1">
                    <div className="h-40 w-full shrink-0 bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                      <img
                        src={getImageUrl(room.image_path || room.room_type?.image_path, "room")}
                        alt={room.room_type?.type || "Room"}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 bg-[#1A202C]/80 backdrop-blur-sm text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                        Room #{room.room_id}
                      </div>
                    </div>

                    <div className="p-4 flex flex-col flex-1 gap-3">
                      <div className="space-y-1">
                        <h3 className="font-bold text-base text-[#1A202C] dark:text-slate-100">
                          {room.room_type?.type}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2 min-h-[2rem]">
                          {room.room_desc || "Luxurious suite with private ocean terrace and king bed."}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Max {room.room_type?.max_adults || 2} Adults</span>
                        <span>•</span>
                        <span>Max {room.room_type?.max_children ?? 2} Children</span>
                      </div>
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 mt-auto">
                        <PricingBadge
                          basePrice={price}
                          rateOverride={rule?.rate_override}
                          reason={rule?.reason}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-800/70 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#A37836] dark:text-[#EAD38A]">
                      {isSelected ? "✓ Currently Selected" : "Click to Select"}
                    </span>
                    <input
                      type="radio"
                      name="selectedRoom"
                      checked={isSelected}
                      onChange={() => setSelectedRoom(room)}
                      className="accent-[#A37836] h-4 w-4"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 2: Dates, Board & Occupancy */}
      {currentStep === 2 && (
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-2xl border border-[#E5E2DC] dark:border-slate-700 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-[#1A202C]">Step 2: Dates, Board Plan & Occupancy</h2>
            <span className="text-xs text-slate-500 font-medium">
              Selected Room #{selectedRoom?.room_id} ({selectedRoom?.room_type?.type})
            </span>
          </div>

          {/* Reserved Dates Warning */}
          {occupiedStays.length > 0 ? (
            <div className="bg-red-50 border border-red-200 p-4 rounded-2xl space-y-2">
              <div className="text-xs font-bold text-red-800 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-red-600" /> Currently Reserved Date Ranges for Room #{selectedRoom?.room_id}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {occupiedStays.map((stay, idx) => (
                  <Badge key={idx} className="bg-red-600 text-white text-xs font-semibold px-2.5 py-1 rounded-lg">
                    Occupied: {formatDate(stay.in)} to {formatDate(stay.out)}
                  </Badge>
                ))}
              </div>
              <p className="text-[11px] text-red-700">
                Please pick check-in/out dates outside of these reserved ranges.
              </p>
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-2xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-600" />
              Room #{selectedRoom?.room_id} has no existing reservations for upcoming dates!
            </div>
          )}

          {/* Active Pricing Rule Callout */}
          {activePricingRule && (
            <div className="bg-amber-50/80 border border-amber-200 p-4 rounded-2xl flex items-center justify-between text-xs gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-amber-600 shrink-0" />
                <div>
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <span>{activePricingRule.reason || "Special Rate Applied"}</span>
                    <Badge className="bg-amber-600 text-white text-[10px] font-bold py-0">
                      {activePricingRule.rate_override > 0 ? `+${activePricingRule.rate_override}% Surcharge` : `${activePricingRule.rate_override}% Discount`}
                    </Badge>
                  </div>
                  <span className="text-amber-800 text-[11px] block mt-0.5">
                    Seasonal rate override applies: <strong>{formatCurrency(effectiveRoomRate)}</strong> / night (Standard: <span className="line-through">{formatCurrency(roomBasePrice)}</span>).
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label className="font-bold text-slate-700">Check-In Date *</Label>
              <Input
                type="date"
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="bg-[#F8F7F4] border-[#E5E2DC]"
                required
              />
            </div>

            <div className="space-y-2">
              <Label className="font-bold text-slate-700">Check-Out Date *</Label>
              <Input
                type="date"
                value={checkOutDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                className="bg-[#F8F7F4] border-[#E5E2DC]"
                required
              />
            </div>
          </div>

          {/* Occupancy selection validated against room limits */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <Label className="font-bold text-slate-700 flex items-center gap-2">
                <Users className="h-4 w-4 text-[#A37836]" /> Guests & Occupancy *
              </Label>
              <span className="text-xs text-slate-500">
                Room #{selectedRoom?.room_id} limit: Max {maxAdultsAllowed} Adults, {maxChildrenAllowed} Children
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 bg-[#F8F7F4] p-4 rounded-2xl border border-[#E5E2DC]">
                <div className="flex justify-between items-center">
                  <Label htmlFor="numAdults" className="text-xs font-bold text-[#1A202C]">Adults (Age 12+)</Label>
                  <span className="text-[11px] text-slate-400">Max {maxAdultsAllowed}</span>
                </div>
                <Input
                  id="numAdults"
                  type="number"
                  min="1"
                  max={maxAdultsAllowed}
                  value={numAdults}
                  onChange={(e) => setNumAdults(Math.max(1, Number(e.target.value)))}
                  className="bg-white border-[#E5E2DC]"
                  required
                />
              </div>

              <div className="space-y-1.5 bg-[#F8F7F4] p-4 rounded-2xl border border-[#E5E2DC]">
                <div className="flex justify-between items-center">
                  <Label htmlFor="numChildren" className="text-xs font-bold text-[#1A202C]">Children (Under 12 years)</Label>
                  <span className="text-[11px] text-slate-400">Max {maxChildrenAllowed}</span>
                </div>
                <Input
                  id="numChildren"
                  type="number"
                  min="0"
                  max={maxChildrenAllowed}
                  value={numChildren}
                  onChange={(e) => setNumChildren(Math.max(0, Number(e.target.value)))}
                  className="bg-white border-[#E5E2DC]"
                />
                <p className="text-[10px] text-slate-500">Child means under 12 years old.</p>
              </div>
            </div>
          </div>

          {/* Board Plan selection */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <Label className="font-bold text-slate-700">Select Board Basis *</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div
                onClick={() => setBoardType("RO")}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  boardType === "RO"
                    ? "border-[#A37836] bg-[#F4EFE6] ring-1 ring-[#A37836]"
                    : "border-[#E5E2DC] bg-[#F8F7F4]"
                }`}
              >
                <div className="font-bold text-sm text-[#1A202C]">RO (Room Only)</div>
                <div className="text-xs text-slate-500 mt-1">Standard night rate</div>
                <div className="text-xs font-semibold text-[#A37836] mt-2">+ MUR 0.00 / night</div>
              </div>

              <div
                onClick={() => setBoardType("HB")}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  boardType === "HB"
                    ? "border-[#A37836] bg-[#F4EFE6] ring-1 ring-[#A37836]"
                    : "border-[#E5E2DC] bg-[#F8F7F4]"
                }`}
              >
                <div className="font-bold text-sm text-[#1A202C]">HB (Half Board)</div>
                <div className="text-xs text-slate-500 mt-1">Breakfast & Dinner included</div>
                <div className="text-xs font-semibold text-[#A37836] mt-2">+ MUR 1,500.00 / night</div>
              </div>

              <div
                onClick={() => setBoardType("FB")}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  boardType === "FB"
                    ? "border-[#A37836] bg-[#F4EFE6] ring-1 ring-[#A37836]"
                    : "border-[#E5E2DC] bg-[#F8F7F4]"
                }`}
              >
                <div className="font-bold text-sm text-[#1A202C]">FB (Full Board)</div>
                <div className="text-xs text-slate-500 mt-1">Breakfast, Lunch & Dinner</div>
                <div className="text-xs font-semibold text-[#A37836] mt-2">+ MUR 3,000.00 / night</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Guest Details */}
      {currentStep === 3 && (
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-2xl border border-[#E5E2DC] dark:border-slate-700 shadow-sm space-y-6">
          <h2 className="text-xl font-bold text-[#1A202C]">Step 3: Guest Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="font-bold text-slate-700">First Name *</Label>
              <Input
                value={fname}
                onChange={(e) => setFname(e.target.value)}
                className="bg-[#F8F7F4] border-[#E5E2DC]"
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold text-slate-700">Last Name *</Label>
              <Input
                value={lname}
                onChange={(e) => setLname(e.target.value)}
                className="bg-[#F8F7F4] border-[#E5E2DC]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="font-bold text-slate-700">Email Address *</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-[#F8F7F4] border-[#E5E2DC]"
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="font-bold text-slate-700">Phone Contact</Label>
              <Input
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="+230 5700 0000"
                className="bg-[#F8F7F4] border-[#E5E2DC]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <CountryNationalityFields
              country={country}
              nationality={nationality}
              onCountryChange={setCountry}
              onNationalityChange={setNationality}
            />
            <div className="space-y-2 min-w-0">
              <Label className="font-bold text-slate-700 dark:text-slate-200 leading-5 block min-h-[20px]">
                Passport Number
                {isPassportRequired(nationality) && (
                  <span className="text-red-500 ml-0.5">*</span>
                )}
              </Label>
              <Input
                value={passportNumber}
                onChange={(e) => setPassportNumber(e.target.value)}
                placeholder={
                  isPassportRequired(nationality)
                    ? "e.g. N12345678"
                    : "Optional (e.g. N12345678)"
                }
                required={isPassportRequired(nationality)}
                className="bg-[#F8F7F4] border-[#E5E2DC] h-10"
              />
              {isPassportRequired(nationality) && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium leading-snug">
                  Required for non-Mauritian guests (min. 5 characters).
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Review & Checkout */}
      {currentStep === 4 && (
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-2xl border border-[#E5E2DC] dark:border-slate-700 shadow-sm space-y-6">
          <h2 className="text-xl font-bold text-[#1A202C]">Step 4: Review & Stripe Checkout</h2>

          {/* Itemized Receipt */}
          <div className="space-y-4 bg-[#F8F7F4] p-6 rounded-2xl border border-[#E5E2DC]">
            <h3 className="font-extrabold text-sm text-[#1A202C] uppercase tracking-wider">
              Reservation Summary
            </h3>

            <div className="space-y-2 text-sm border-b border-slate-200 pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-slate-600 block">
                    {selectedRoom?.room_type?.type} Room #{selectedRoom?.room_id} ({nights} {nights === 1 ? "night" : "nights"} @ {formatCurrency(effectiveRoomRate)}/nt)
                  </span>
                  <span className="text-xs text-slate-500 block">
                    {numAdults} Adult{numAdults > 1 ? "s" : ""}{numChildren > 0 ? `, ${numChildren} Child${numChildren > 1 ? "ren" : ""}` : ""}
                  </span>
                  {activePricingRule && (
                    <span className="text-[11px] text-amber-700 font-semibold block">
                      Seasonal {activePricingRule.rate_override > 0 ? `+${activePricingRule.rate_override}%` : `${activePricingRule.rate_override}%`} ({activePricingRule.reason || "Pricing Rule"}) applied to base rate ({formatCurrency(roomBasePrice)}/nt)
                    </span>
                  )}
                </div>
                <span className="font-bold text-[#1A202C]">
                  {formatCurrency(effectiveRoomRate * nights)}
                </span>
              </div>

              {boardSurchargePerNight > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">Board Supplement ({boardType})</span>
                  <span className="font-bold text-[#1A202C]">
                    {formatCurrency(boardSurchargePerNight * nights)}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-1 text-sm pt-2">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>VAT (15% Mauritius)</span>
                <span>{formatCurrency(vatAmount)}</span>
              </div>
              <div className="flex justify-between text-lg font-extrabold text-[#1A202C] pt-2 border-t border-slate-300">
                <span>Total Amount Due (MUR)</span>
                <span className="text-[#A37836]">{formatCurrency(grandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Add-ons Guidance */}
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-xs text-amber-900">
            <Compass className="h-5 w-5 text-amber-700 shrink-0" />
            <span>
              After completing your reservation, you can customize your itinerary with Spa sessions, airport shuttles, and scheduled catamaran trips directly in your <strong>Client Portal</strong>.
            </span>
          </div>

          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-xs text-emerald-800">
            <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>
              Transactions processed via encrypted Stripe Payment Gateway. Instant confirmation will be dispatched upon payment completion.
            </span>
          </div>

          <Button
            onClick={handleProceedToStripe}
            disabled={isRedirectingToStripe}
            className="w-full bg-[#A37836] hover:bg-[#8B6327] text-white py-6 rounded-2xl text-base font-bold shadow-xl gap-2"
          >
            <CreditCard className="h-5 w-5" />
            {isRedirectingToStripe ? "Connecting to Stripe..." : `Pay ${formatCurrency(grandTotal)} with Stripe`}
          </Button>
        </div>
      )}

      {/* Wizard Footer Navigation Buttons */}
      <div className="flex items-center justify-between pt-4">
        {currentStep > 1 ? (
          <Button variant="outline" onClick={handlePrevStep} className="border-[#E5E2DC] text-slate-600 gap-1">
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
        ) : (
          <div />
        )}

        {currentStep < 4 && (
          <Button onClick={handleNextStep} className="bg-[#A37836] hover:bg-[#8B6327] text-white rounded-xl gap-1">
            Next Step <ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
