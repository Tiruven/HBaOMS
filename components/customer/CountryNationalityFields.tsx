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
  triggerClassName = "bg-[#F8F7F4] border-[#E5E2DC] h-10",
}) => {
  const [autoFilledNationality, setAutoFilledNationality] = useState(false);

  const countryOptions =
    country && !ALL_COUNTRIES.includes(country)
      ? [country, ...ALL_COUNTRIES]
      : ALL_COUNTRIES;

  const nationalityOptions =
    nationality && !ALL_NATIONALITIES.includes(nationality)
      ? [nationality, ...ALL_NATIONALITIES]
      : ALL_NATIONALITIES;

  // One-way sync: selecting Country auto-fills Nationality
  const handleCountryChange = (nextCountry: string) => {
    onCountryChange(nextCountry);
    const pairedNationality = getNationalityForCountry(nextCountry);
    if (pairedNationality) {
      onNationalityChange(pairedNationality);
      setAutoFilledNationality(true);
    } else {
      setAutoFilledNationality(false);
    }
  };

  // No reverse sync: selecting Nationality never overwrites Country of Residence
  const handleNationalityChange = (nextNationality: string) => {
    onNationalityChange(nextNationality);
    setAutoFilledNationality(false);
  };

  return (
    <>
      <div className="space-y-2 min-w-0">
        <Label className="font-bold text-slate-700 dark:text-slate-200 leading-5 block min-h-[20px]">
          Country of Residence
        </Label>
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

      <div className="space-y-2 min-w-0">
        <Label className="font-bold text-slate-700 dark:text-slate-200 leading-5 block min-h-[20px]">
          Nationality
        </Label>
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
        {autoFilledNationality && (
          <p className="text-[11px] font-medium text-[#A37836] dark:text-[#EAD38A]">
            Auto-filled from country (editable)
          </p>
        )}
      </div>
    </>
  );
};
