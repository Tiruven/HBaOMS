// components/customer/CountryNationalityFields.tsx
"use client";

import React, { useState } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ALL_COUNTRIES,
  ALL_NATIONALITIES,
  getCountryForNationality,
  getNationalityForCountry,
} from "@/lib/countries";

interface CountryNationalityFieldsProps {
  country: string;
  nationality: string;
  onCountryChange: (value: string) => void;
  onNationalityChange: (value: string) => void;
  triggerClassName?: string;
}

export const CountryNationalityFields: React.FC<CountryNationalityFieldsProps> = ({
  country,
  nationality,
  onCountryChange,
  onNationalityChange,
  triggerClassName = "bg-[#F8F7F4] border-[#E5E2DC]",
}) => {
  const [autoFilledField, setAutoFilledField] = useState<"country" | "nationality" | null>(null);

  const countryOptions =
    country && !ALL_COUNTRIES.includes(country)
      ? [country, ...ALL_COUNTRIES]
      : ALL_COUNTRIES;

  const nationalityOptions =
    nationality && !ALL_NATIONALITIES.includes(nationality)
      ? [nationality, ...ALL_NATIONALITIES]
      : ALL_NATIONALITIES;

  const handleCountryChange = (nextCountry: string) => {
    onCountryChange(nextCountry);
    const pairedNationality = getNationalityForCountry(nextCountry);
    if (pairedNationality) {
      onNationalityChange(pairedNationality);
      setAutoFilledField("nationality");
    } else {
      setAutoFilledField(null);
    }
  };

  const handleNationalityChange = (nextNationality: string) => {
    onNationalityChange(nextNationality);
    const pairedCountry = getCountryForNationality(nextNationality);
    if (pairedCountry) {
      onCountryChange(pairedCountry);
      setAutoFilledField("country");
    } else {
      setAutoFilledField(null);
    }
  };

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="font-bold text-slate-700">Country of Residence</Label>
          {autoFilledField === "country" && (
            <span className="text-[10px] font-medium text-[#A37836]">
              Auto-filled • editable
            </span>
          )}
        </div>
        <Select value={country || ""} onValueChange={handleCountryChange}>
          <SelectTrigger className={triggerClassName} aria-label="Country of Residence">
            <SelectValue placeholder="Select country..." />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {countryOptions.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="font-bold text-slate-700">Nationality</Label>
          {autoFilledField === "nationality" && (
            <span className="text-[10px] font-medium text-[#A37836]">
              Auto-filled • editable
            </span>
          )}
        </div>
        <Select value={nationality || ""} onValueChange={handleNationalityChange}>
          <SelectTrigger className={triggerClassName} aria-label="Nationality">
            <SelectValue placeholder="Select nationality..." />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {nationalityOptions.map((n) => (
              <SelectItem key={n} value={n}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
};
