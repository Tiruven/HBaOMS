// lib/countries.ts
// Paired Country of Residence & Nationality reference data with bidirectional lookup (v9).

export interface CountryNationalityPair {
  country: string;
  nationality: string;
  code: string;
}

export const COUNTRY_NATIONALITY_LIST: CountryNationalityPair[] = [
  { country: "Mauritius", nationality: "Mauritian", code: "MU" },
  { country: "Réunion", nationality: "Réunionese", code: "RE" },
  { country: "Seychelles", nationality: "Seychellois", code: "SC" },
  { country: "Madagascar", nationality: "Malagasy", code: "MG" },
  { country: "South Africa", nationality: "South African", code: "ZA" },
  { country: "France", nationality: "French", code: "FR" },
  { country: "United Kingdom", nationality: "British", code: "GB" },
  { country: "Germany", nationality: "German", code: "DE" },
  { country: "Italy", nationality: "Italian", code: "IT" },
  { country: "Switzerland", nationality: "Swiss", code: "CH" },
  { country: "India", nationality: "Indian", code: "IN" },
  { country: "Australia", nationality: "Australian", code: "AU" },
  { country: "United States", nationality: "American", code: "US" },
  { country: "Canada", nationality: "Canadian", code: "CA" },
  { country: "United Arab Emirates", nationality: "Emirati", code: "AE" },
  { country: "China", nationality: "Chinese", code: "CN" },
  { country: "Japan", nationality: "Japanese", code: "JP" },
  { country: "Singapore", nationality: "Singaporean", code: "SG" },
  { country: "Malaysia", nationality: "Malaysian", code: "MY" },
  { country: "Russia", nationality: "Russian", code: "RU" },
  { country: "Belgium", nationality: "Belgian", code: "BE" },
  { country: "Netherlands", nationality: "Dutch", code: "NL" },
  { country: "Spain", nationality: "Spanish", code: "ES" },
  { country: "Portugal", nationality: "Portuguese", code: "PT" },
  { country: "Austria", nationality: "Austrian", code: "AT" },
  { country: "Sweden", nationality: "Swedish", code: "SE" },
  { country: "Norway", nationality: "Norwegian", code: "NO" },
  { country: "Denmark", nationality: "Danish", code: "DK" },
  { country: "Finland", nationality: "Finnish", code: "FI" },
  { country: "Ireland", nationality: "Irish", code: "IE" },
  { country: "Poland", nationality: "Polish", code: "PL" },
  { country: "Czech Republic", nationality: "Czech", code: "CZ" },
  { country: "Greece", nationality: "Greek", code: "GR" },
  { country: "Turkey", nationality: "Turkish", code: "TR" },
  { country: "Hungary", nationality: "Hungarian", code: "HU" },
  { country: "Romania", nationality: "Romanian", code: "RO" },
  { country: "Ukraine", nationality: "Ukrainian", code: "UA" },
  { country: "Saudi Arabia", nationality: "Saudi Arabian", code: "SA" },
  { country: "Qatar", nationality: "Qatari", code: "QA" },
  { country: "Oman", nationality: "Omani", code: "OM" },
  { country: "Kuwait", nationality: "Kuwaiti", code: "KW" },
  { country: "Bahrain", nationality: "Bahraini", code: "BH" },
  { country: "Egypt", nationality: "Egyptian", code: "EG" },
  { country: "Morocco", nationality: "Moroccan", code: "MA" },
  { country: "Tunisia", nationality: "Tunisian", code: "TN" },
  { country: "Kenya", nationality: "Kenyan", code: "KE" },
  { country: "Tanzania", nationality: "Tanzanian", code: "TZ" },
  { country: "Nigeria", nationality: "Nigerian", code: "NG" },
  { country: "Ghana", nationality: "Ghanaian", code: "GH" },
  { country: "Ethiopia", nationality: "Ethiopian", code: "ET" },
  { country: "Zimbabwe", nationality: "Zimbabwean", code: "ZW" },
  { country: "Namibia", nationality: "Namibian", code: "NA" },
  { country: "Botswana", nationality: "Botswanan", code: "BW" },
  { country: "Mozambique", nationality: "Mozambican", code: "MZ" },
  { country: "Comoros", nationality: "Comorian", code: "KM" },
  { country: "Pakistan", nationality: "Pakistani", code: "PK" },
  { country: "Sri Lanka", nationality: "Sri Lankan", code: "LK" },
  { country: "Bangladesh", nationality: "Bangladeshi", code: "BD" },
  { country: "Nepal", nationality: "Nepalese", code: "NP" },
  { country: "Maldives", nationality: "Maldivian", code: "MV" },
  { country: "Thailand", nationality: "Thai", code: "TH" },
  { country: "Indonesia", nationality: "Indonesian", code: "ID" },
  { country: "Philippines", nationality: "Filipino", code: "PH" },
  { country: "Vietnam", nationality: "Vietnamese", code: "VN" },
  { country: "South Korea", nationality: "South Korean", code: "KR" },
  { country: "Hong Kong", nationality: "Hong Konger", code: "HK" },
  { country: "Taiwan", nationality: "Taiwanese", code: "TW" },
  { country: "New Zealand", nationality: "New Zealander", code: "NZ" },
  { country: "Brazil", nationality: "Brazilian", code: "BR" },
  { country: "Argentina", nationality: "Argentine", code: "AR" },
  { country: "Chile", nationality: "Chilean", code: "CL" },
  { country: "Colombia", nationality: "Colombian", code: "CO" },
  { country: "Mexico", nationality: "Mexican", code: "MX" },
  { country: "Peru", nationality: "Peruvian", code: "PE" },
  { country: "Israel", nationality: "Israeli", code: "IL" },
  { country: "Jordan", nationality: "Jordanian", code: "JO" },
  { country: "Lebanon", nationality: "Lebanese", code: "LB" },
  { country: "Cyprus", nationality: "Cypriot", code: "CY" },
  { country: "Luxembourg", nationality: "Luxembourgish", code: "LU" },
  { country: "Monaco", nationality: "Monégasque", code: "MC" },
];

export const ALL_COUNTRIES: string[] = COUNTRY_NATIONALITY_LIST.map((entry) => entry.country);
export const ALL_NATIONALITIES: string[] = COUNTRY_NATIONALITY_LIST.map((entry) => entry.nationality);

/**
 * Returns the paired nationality for a given country (case-insensitive), or null if not found.
 */
export function getNationalityForCountry(country?: string | null): string | null {
  const normalized = (country || "").trim().toLowerCase();
  if (!normalized) return null;
  const match = COUNTRY_NATIONALITY_LIST.find((entry) => entry.country.toLowerCase() === normalized);
  return match ? match.nationality : null;
}

/**
 * Returns the paired country of residence for a given nationality (case-insensitive), or null if not found.
 */
export function getCountryForNationality(nationality?: string | null): string | null {
  const normalized = (nationality || "").trim().toLowerCase();
  if (!normalized) return null;
  const match = COUNTRY_NATIONALITY_LIST.find((entry) => entry.nationality.toLowerCase() === normalized);
  return match ? match.country : null;
}
