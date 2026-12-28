// lib/countries.ts
// Complete 249 official ISO 3166-1 alpha-2 countries & territories with demonyms (v9.1).
// Mauritius / Mauritian pinned at the top. One-way Country -> Nationality lookup & passport validation.

export interface CountryNationalityPair {
  country: string;
  nationality: string;
  code: string;
}

export const COUNTRY_NATIONALITY_LIST: CountryNationalityPair[] = [
  { country: "Mauritius", nationality: "Mauritian", code: "MU" },
  { country: "Afghanistan", nationality: "Afghan", code: "AF" },
  { country: "Åland Islands", nationality: "Åland Island", code: "AX" },
  { country: "Albania", nationality: "Albanian", code: "AL" },
  { country: "Algeria", nationality: "Algerian", code: "DZ" },
  { country: "American Samoa", nationality: "American Samoan", code: "AS" },
  { country: "Andorra", nationality: "Andorran", code: "AD" },
  { country: "Angola", nationality: "Angolan", code: "AO" },
  { country: "Anguilla", nationality: "Anguillan", code: "AI" },
  { country: "Antarctica", nationality: "Antarctic", code: "AQ" },
  { country: "Antigua and Barbuda", nationality: "Antiguan or Barbudan", code: "AG" },
  { country: "Argentina", nationality: "Argentine", code: "AR" },
  { country: "Armenia", nationality: "Armenian", code: "AM" },
  { country: "Aruba", nationality: "Aruban", code: "AW" },
  { country: "Australia", nationality: "Australian", code: "AU" },
  { country: "Austria", nationality: "Austrian", code: "AT" },
  { country: "Azerbaijan", nationality: "Azerbaijani", code: "AZ" },
  { country: "Bahamas", nationality: "Bahamian", code: "BS" },
  { country: "Bahrain", nationality: "Bahraini", code: "BH" },
  { country: "Bangladesh", nationality: "Bangladeshi", code: "BD" },
  { country: "Barbados", nationality: "Barbadian", code: "BB" },
  { country: "Belarus", nationality: "Belarusian", code: "BY" },
  { country: "Belgium", nationality: "Belgian", code: "BE" },
  { country: "Belize", nationality: "Belizean", code: "BZ" },
  { country: "Benin", nationality: "Beninese", code: "BJ" },
  { country: "Bermuda", nationality: "Bermudian", code: "BM" },
  { country: "Bhutan", nationality: "Bhutanese", code: "BT" },
  { country: "Bolivia", nationality: "Bolivian", code: "BO" },
  { country: "Bonaire, Sint Eustatius and Saba", nationality: "Dutch", code: "BQ" },
  { country: "Bosnia and Herzegovina", nationality: "Bosnian or Herzegovinian", code: "BA" },
  { country: "Botswana", nationality: "Botswanan", code: "BW" },
  { country: "Bouvet Island", nationality: "Norwegian", code: "BV" },
  { country: "Brazil", nationality: "Brazilian", code: "BR" },
  { country: "British Indian Ocean Territory", nationality: "British", code: "IO" },
  { country: "Brunei Darussalam", nationality: "Bruneian", code: "BN" },
  { country: "Bulgaria", nationality: "Bulgarian", code: "BG" },
  { country: "Burkina Faso", nationality: "Burkinabé", code: "BF" },
  { country: "Burundi", nationality: "Burundian", code: "BI" },
  { country: "Cabo Verde", nationality: "Cape Verdean", code: "CV" },
  { country: "Cambodia", nationality: "Cambodian", code: "KH" },
  { country: "Cameroon", nationality: "Cameroonian", code: "CM" },
  { country: "Canada", nationality: "Canadian", code: "CA" },
  { country: "Cayman Islands", nationality: "Caymanian", code: "KY" },
  { country: "Central African Republic", nationality: "Central African", code: "CF" },
  { country: "Chad", nationality: "Chadian", code: "TD" },
  { country: "Chile", nationality: "Chilean", code: "CL" },
  { country: "China", nationality: "Chinese", code: "CN" },
  { country: "Christmas Island", nationality: "Australian", code: "CX" },
  { country: "Cocos (Keeling) Islands", nationality: "Australian", code: "CC" },
  { country: "Colombia", nationality: "Colombian", code: "CO" },
  { country: "Comoros", nationality: "Comorian", code: "KM" },
  { country: "Congo", nationality: "Congolese", code: "CG" },
  { country: "Congo, Democratic Republic of the", nationality: "Congolese (DRC)", code: "CD" },
  { country: "Cook Islands", nationality: "Cook Islander", code: "CK" },
  { country: "Costa Rica", nationality: "Costa Rican", code: "CR" },
  { country: "Côte d'Ivoire", nationality: "Ivorian", code: "CI" },
  { country: "Croatia", nationality: "Croatian", code: "HR" },
  { country: "Cuba", nationality: "Cuban", code: "CU" },
  { country: "Curaçao", nationality: "Curaçaoan", code: "CW" },
  { country: "Cyprus", nationality: "Cypriot", code: "CY" },
  { country: "Czechia", nationality: "Czech", code: "CZ" },
  { country: "Denmark", nationality: "Danish", code: "DK" },
  { country: "Djibouti", nationality: "Djiboutian", code: "DJ" },
  { country: "Dominica", nationality: "Dominican (Commonwealth)", code: "DM" },
  { country: "Dominican Republic", nationality: "Dominican", code: "DO" },
  { country: "Ecuador", nationality: "Ecuadorian", code: "EC" },
  { country: "Egypt", nationality: "Egyptian", code: "EG" },
  { country: "El Salvador", nationality: "Salvadoran", code: "SV" },
  { country: "Equatorial Guinea", nationality: "Equatorial Guinean", code: "GQ" },
  { country: "Eritrea", nationality: "Eritrean", code: "ER" },
  { country: "Estonia", nationality: "Estonian", code: "EE" },
  { country: "Eswatini", nationality: "Swazi", code: "SZ" },
  { country: "Ethiopia", nationality: "Ethiopian", code: "ET" },
  { country: "Falkland Islands (Malvinas)", nationality: "Falkland Islander", code: "FK" },
  { country: "Faroe Islands", nationality: "Faroese", code: "FO" },
  { country: "Fiji", nationality: "Fijian", code: "FJ" },
  { country: "Finland", nationality: "Finnish", code: "FI" },
  { country: "France", nationality: "French", code: "FR" },
  { country: "French Guiana", nationality: "French", code: "GF" },
  { country: "French Polynesia", nationality: "French Polynesian", code: "PF" },
  { country: "French Southern Territories", nationality: "French", code: "TF" },
  { country: "Gabon", nationality: "Gabonese", code: "GA" },
  { country: "Gambia", nationality: "Gambian", code: "GM" },
  { country: "Georgia", nationality: "Georgian", code: "GE" },
  { country: "Germany", nationality: "German", code: "DE" },
  { country: "Ghana", nationality: "Ghanaian", code: "GH" },
  { country: "Gibraltar", nationality: "Gibraltarian", code: "GI" },
  { country: "Greece", nationality: "Greek", code: "GR" },
  { country: "Greenland", nationality: "Greenlandic", code: "GL" },
  { country: "Grenada", nationality: "Grenadian", code: "GD" },
  { country: "Guadeloupe", nationality: "French", code: "GP" },
  { country: "Guam", nationality: "Guamanian", code: "GU" },
  { country: "Guatemala", nationality: "Guatemalan", code: "GT" },
  { country: "Guernsey", nationality: "British", code: "GG" },
  { country: "Guinea", nationality: "Guinean", code: "GN" },
  { country: "Guinea-Bissau", nationality: "Bissau-Guinean", code: "GW" },
  { country: "Guyana", nationality: "Guyanese", code: "GY" },
  { country: "Haiti", nationality: "Haitian", code: "HT" },
  { country: "Heard Island and McDonald Islands", nationality: "Australian", code: "HM" },
  { country: "Holy See", nationality: "Vatican", code: "VA" },
  { country: "Honduras", nationality: "Honduran", code: "HN" },
  { country: "Hong Kong", nationality: "Hong Konger", code: "HK" },
  { country: "Hungary", nationality: "Hungarian", code: "HU" },
  { country: "Iceland", nationality: "Icelandic", code: "IS" },
  { country: "India", nationality: "Indian", code: "IN" },
  { country: "Indonesia", nationality: "Indonesian", code: "ID" },
  { country: "Iran", nationality: "Iranian", code: "IR" },
  { country: "Iraq", nationality: "Iraqi", code: "IQ" },
  { country: "Ireland", nationality: "Irish", code: "IE" },
  { country: "Isle of Man", nationality: "Manx", code: "IM" },
  { country: "Israel", nationality: "Israeli", code: "IL" },
  { country: "Italy", nationality: "Italian", code: "IT" },
  { country: "Jamaica", nationality: "Jamaican", code: "JM" },
  { country: "Japan", nationality: "Japanese", code: "JP" },
  { country: "Jersey", nationality: "British", code: "JE" },
  { country: "Jordan", nationality: "Jordanian", code: "JO" },
  { country: "Kazakhstan", nationality: "Kazakhstani", code: "KZ" },
  { country: "Kenya", nationality: "Kenyan", code: "KE" },
  { country: "Kiribati", nationality: "I-Kiribati", code: "KI" },
  { country: "Korea, Democratic People's Republic of", nationality: "North Korean", code: "KP" },
  { country: "Korea, Republic of", nationality: "South Korean", code: "KR" },
  { country: "Kuwait", nationality: "Kuwaiti", code: "KW" },
  { country: "Kyrgyzstan", nationality: "Kyrgyzstani", code: "KG" },
  { country: "Lao People's Democratic Republic", nationality: "Lao", code: "LA" },
  { country: "Latvia", nationality: "Latvian", code: "LV" },
  { country: "Lebanon", nationality: "Lebanese", code: "LB" },
  { country: "Lesotho", nationality: "Basotho", code: "LS" },
  { country: "Liberia", nationality: "Liberian", code: "LR" },
  { country: "Libya", nationality: "Libyan", code: "LY" },
  { country: "Liechtenstein", nationality: "Liechtensteiner", code: "LI" },
  { country: "Lithuania", nationality: "Lithuanian", code: "LT" },
  { country: "Luxembourg", nationality: "Luxembourgish", code: "LU" },
  { country: "Macao", nationality: "Macanese", code: "MO" },
  { country: "Madagascar", nationality: "Malagasy", code: "MG" },
  { country: "Malawi", nationality: "Malawian", code: "MW" },
  { country: "Malaysia", nationality: "Malaysian", code: "MY" },
  { country: "Maldives", nationality: "Maldivian", code: "MV" },
  { country: "Mali", nationality: "Malian", code: "ML" },
  { country: "Malta", nationality: "Maltese", code: "MT" },
  { country: "Marshall Islands", nationality: "Marshallese", code: "MH" },
  { country: "Martinique", nationality: "French", code: "MQ" },
  { country: "Mauritania", nationality: "Mauritanian", code: "MR" },
  { country: "Mayotte", nationality: "French", code: "YT" },
  { country: "Mexico", nationality: "Mexican", code: "MX" },
  { country: "Micronesia", nationality: "Micronesian", code: "FM" },
  { country: "Moldova", nationality: "Moldovan", code: "MD" },
  { country: "Monaco", nationality: "Monégasque", code: "MC" },
  { country: "Mongolia", nationality: "Mongolian", code: "MN" },
  { country: "Montenegro", nationality: "Montenegrin", code: "ME" },
  { country: "Montserrat", nationality: "Montserratian", code: "MS" },
  { country: "Morocco", nationality: "Moroccan", code: "MA" },
  { country: "Mozambique", nationality: "Mozambican", code: "MZ" },
  { country: "Myanmar", nationality: "Burmese", code: "MM" },
  { country: "Namibia", nationality: "Namibian", code: "NA" },
  { country: "Nauru", nationality: "Nauruan", code: "NR" },
  { country: "Nepal", nationality: "Nepalese", code: "NP" },
  { country: "Netherlands", nationality: "Dutch", code: "NL" },
  { country: "New Caledonia", nationality: "New Caledonian", code: "NC" },
  { country: "New Zealand", nationality: "New Zealander", code: "NZ" },
  { country: "Nicaragua", nationality: "Nicaraguan", code: "NI" },
  { country: "Niger", nationality: "Nigerien", code: "NE" },
  { country: "Nigeria", nationality: "Nigerian", code: "NG" },
  { country: "Niue", nationality: "Niuean", code: "NU" },
  { country: "Norfolk Island", nationality: "Australian", code: "NF" },
  { country: "North Macedonia", nationality: "Macedonian", code: "MK" },
  { country: "Northern Mariana Islands", nationality: "American", code: "MP" },
  { country: "Norway", nationality: "Norwegian", code: "NO" },
  { country: "Oman", nationality: "Omani", code: "OM" },
  { country: "Pakistan", nationality: "Pakistani", code: "PK" },
  { country: "Palau", nationality: "Palauan", code: "PW" },
  { country: "Palestine, State of", nationality: "Palestinian", code: "PS" },
  { country: "Panama", nationality: "Panamanian", code: "PA" },
  { country: "Papua New Guinea", nationality: "Papua New Guinean", code: "PG" },
  { country: "Paraguay", nationality: "Paraguayan", code: "PY" },
  { country: "Peru", nationality: "Peruvian", code: "PE" },
  { country: "Philippines", nationality: "Filipino", code: "PH" },
  { country: "Pitcairn", nationality: "British", code: "PN" },
  { country: "Poland", nationality: "Polish", code: "PL" },
  { country: "Portugal", nationality: "Portuguese", code: "PT" },
  { country: "Puerto Rico", nationality: "Puerto Rican", code: "PR" },
  { country: "Qatar", nationality: "Qatari", code: "QA" },
  { country: "Réunion", nationality: "Réunionese", code: "RE" },
  { country: "Romania", nationality: "Romanian", code: "RO" },
  { country: "Russian Federation", nationality: "Russian", code: "RU" },
  { country: "Rwanda", nationality: "Rwandan", code: "RW" },
  { country: "Saint Barthélemy", nationality: "French", code: "BL" },
  { country: "Saint Helena, Ascension and Tristan da Cunha", nationality: "British", code: "SH" },
  { country: "Saint Kitts and Nevis", nationality: "Kittitian or Nevisian", code: "KN" },
  { country: "Saint Lucia", nationality: "Saint Lucian", code: "LC" },
  { country: "Saint Martin (French part)", nationality: "French", code: "MF" },
  { country: "Saint Pierre and Miquelon", nationality: "French", code: "PM" },
  { country: "Saint Vincent and the Grenadines", nationality: "Saint Vincentian", code: "VC" },
  { country: "Samoa", nationality: "Samoan", code: "WS" },
  { country: "San Marino", nationality: "Sammarinese", code: "SM" },
  { country: "Sao Tome and Principe", nationality: "São Toméan", code: "ST" },
  { country: "Saudi Arabia", nationality: "Saudi Arabian", code: "SA" },
  { country: "Senegal", nationality: "Senegalese", code: "SN" },
  { country: "Serbia", nationality: "Serbian", code: "RS" },
  { country: "Seychelles", nationality: "Seychellois", code: "SC" },
  { country: "Sierra Leone", nationality: "Sierra Leonean", code: "SL" },
  { country: "Singapore", nationality: "Singaporean", code: "SG" },
  { country: "Sint Maarten (Dutch part)", nationality: "Dutch", code: "SX" },
  { country: "Slovakia", nationality: "Slovak", code: "SK" },
  { country: "Slovenia", nationality: "Slovenian", code: "SI" },
  { country: "Solomon Islands", nationality: "Solomon Islander", code: "SB" },
  { country: "Somalia", nationality: "Somali", code: "SO" },
  { country: "South Africa", nationality: "South African", code: "ZA" },
  { country: "South Georgia and the South Sandwich Islands", nationality: "British", code: "GS" },
  { country: "South Sudan", nationality: "South Sudanese", code: "SS" },
  { country: "Spain", nationality: "Spanish", code: "ES" },
  { country: "Sri Lanka", nationality: "Sri Lankan", code: "LK" },
  { country: "Sudan", nationality: "Sudanese", code: "SD" },
  { country: "Suriname", nationality: "Surinamese", code: "SR" },
  { country: "Svalbard and Jan Mayen", nationality: "Norwegian", code: "SJ" },
  { country: "Sweden", nationality: "Swedish", code: "SE" },
  { country: "Switzerland", nationality: "Swiss", code: "CH" },
  { country: "Syrian Arab Republic", nationality: "Syrian", code: "SY" },
  { country: "Taiwan", nationality: "Taiwanese", code: "TW" },
  { country: "Tajikistan", nationality: "Tajikistani", code: "TJ" },
  { country: "Tanzania", nationality: "Tanzanian", code: "TZ" },
  { country: "Thailand", nationality: "Thai", code: "TH" },
  { country: "Timor-Leste", nationality: "Timorese", code: "TL" },
  { country: "Togo", nationality: "Togolese", code: "TG" },
  { country: "Tokelau", nationality: "Tokelauan", code: "TK" },
  { country: "Tonga", nationality: "Tongan", code: "TO" },
  { country: "Trinidad and Tobago", nationality: "Trinidadian or Tobagonian", code: "TT" },
  { country: "Tunisia", nationality: "Tunisian", code: "TN" },
  { country: "Türkiye", nationality: "Turkish", code: "TR" },
  { country: "Turkmenistan", nationality: "Turkmen", code: "TM" },
  { country: "Turks and Caicos Islands", nationality: "British", code: "TC" },
  { country: "Tuvalu", nationality: "Tuvaluan", code: "TV" },
  { country: "Uganda", nationality: "Ugandan", code: "UG" },
  { country: "Ukraine", nationality: "Ukrainian", code: "UA" },
  { country: "United Arab Emirates", nationality: "Emirati", code: "AE" },
  { country: "United Kingdom", nationality: "British", code: "GB" },
  { country: "United States Minor Outlying Islands", nationality: "American", code: "UM" },
  { country: "United States of America", nationality: "American", code: "US" },
  { country: "Uruguay", nationality: "Uruguayan", code: "UY" },
  { country: "Uzbekistan", nationality: "Uzbekistani", code: "UZ" },
  { country: "Vanuatu", nationality: "Ni-Vanuatu", code: "VU" },
  { country: "Venezuela", nationality: "Venezuelan", code: "VE" },
  { country: "Viet Nam", nationality: "Vietnamese", code: "VN" },
  { country: "Virgin Islands (British)", nationality: "British Virgin Islander", code: "VG" },
  { country: "Virgin Islands (U.S.)", nationality: "U.S. Virgin Islander", code: "VI" },
  { country: "Wallis and Futuna", nationality: "French", code: "WF" },
  { country: "Western Sahara", nationality: "Sahrawi", code: "EH" },
  { country: "Yemen", nationality: "Yemeni", code: "YE" },
  { country: "Zambia", nationality: "Zambian", code: "ZM" },
  { country: "Zimbabwe", nationality: "Zimbabwean", code: "ZW" },
];

export const ALL_COUNTRIES: string[] = COUNTRY_NATIONALITY_LIST.map((entry) => entry.country);

// Deduplicated unique demonyms with "Mauritian" pinned at the very top
const UNIQUE_OTHER_NATIONALITIES = Array.from(
  new Set(
    COUNTRY_NATIONALITY_LIST.map((entry) => entry.nationality).filter(
      (n) => n !== "Mauritian"
    )
  )
).sort((a, b) => a.localeCompare(b));

export const ALL_NATIONALITIES: string[] = ["Mauritian", ...UNIQUE_OTHER_NATIONALITIES];

/**
 * One-way lookup: returns the default nationality for a given country (case-insensitive), or null.
 */
export function getNationalityForCountry(country?: string | null): string | null {
  const normalized = (country || "").trim().toLowerCase();
  if (!normalized) return null;
  const match = COUNTRY_NATIONALITY_LIST.find((entry) => entry.country.toLowerCase() === normalized);
  return match ? match.nationality : null;
}

/**
 * Passport requirement rule: Mauritian citizens are exempt; all other nationalities must provide one.
 */
export function isPassportRequired(nationality?: string | null): boolean {
  return (nationality || "").trim().toLowerCase() !== "mauritian";
}

/**
 * Validates guest passport number based on nationality.
 */
export function validateGuestPassport(
  nationality?: string | null,
  passportNumber?: string | null
): { valid: boolean; error?: string } {
  if (!isPassportRequired(nationality)) {
    return { valid: true };
  }

  const trimmed = (passportNumber || "").trim();
  if (trimmed.length < 5) {
    return {
      valid: false,
      error: "Passport number is required for non-Mauritian guests (minimum 5 characters).",
    };
  }
  if (trimmed.length > 30) {
    return {
      valid: false,
      error: "Passport number cannot exceed 30 characters.",
    };
  }

  return { valid: true };
}
