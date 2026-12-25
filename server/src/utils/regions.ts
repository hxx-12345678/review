/**
 * Countries BEYONDVYU serves, and what each one means for billing, phone
 * numbers, dates and messaging rules.
 *
 * Billing: India is billed in INR, Canada in CAD, the UK in GBP, and every
 * other country in USD. Each currency has its own plan rows, priced against
 * that market's competitors (docs/REGIONAL-PRICING-2026-12-25.md), not
 * converted from USD. Razorpay can only charge INR until international
 * payments are enabled; checkout returns CURRENCY_NOT_ENABLED until then.
 *
 * Before this table existed, any business that was not clearly American was
 * stored as India/INR — a UK café would have been shown rupee prices and had
 * its phone numbers rewritten with +91.
 */

export const COUNTRY_CODES = ["IN", "US", "CA", "GB", "AU", "AE", "NZ", "IE", "SG", "SA", "QA"] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];
export const BILLING_CURRENCIES = ["INR", "USD", "CAD", "GBP"] as const;
export type BillingCurrency = (typeof BILLING_CURRENCIES)[number];

interface RegionInfo {
  name: string;
  dialCode: string;
  /** Allowed lengths of the national significant number (no trunk prefix). */
  nsnLengths: number[];
  /** Domestic trunk prefix dropped in international format, if any. */
  trunkPrefix: string | null;
  locale: string;
  /** Names / tokens that identify the country at the end of an address. */
  addressNames: string[];
}

export const REGIONS: Record<CountryCode, RegionInfo> = {
  IN: { name: "India", dialCode: "91", nsnLengths: [10], trunkPrefix: "0", locale: "en-IN", addressNames: ["INDIA", "BHARAT"] },
  US: { name: "United States", dialCode: "1", nsnLengths: [10], trunkPrefix: null, locale: "en-US", addressNames: ["USA", "UNITED STATES", "UNITED STATES OF AMERICA", "U.S.A."] },
  CA: { name: "Canada", dialCode: "1", nsnLengths: [10], trunkPrefix: null, locale: "en-CA", addressNames: ["CANADA"] },
  GB: { name: "United Kingdom", dialCode: "44", nsnLengths: [9, 10], trunkPrefix: "0", locale: "en-GB", addressNames: ["UK", "UNITED KINGDOM", "ENGLAND", "SCOTLAND", "WALES", "NORTHERN IRELAND", "GREAT BRITAIN"] },
  AU: { name: "Australia", dialCode: "61", nsnLengths: [9], trunkPrefix: "0", locale: "en-AU", addressNames: ["AUSTRALIA"] },
  AE: { name: "United Arab Emirates", dialCode: "971", nsnLengths: [8, 9], trunkPrefix: "0", locale: "en-AE", addressNames: ["UNITED ARAB EMIRATES", "UAE", "DUBAI", "ABU DHABI", "SHARJAH", "AJMAN"] },
  NZ: { name: "New Zealand", dialCode: "64", nsnLengths: [8, 9, 10], trunkPrefix: "0", locale: "en-NZ", addressNames: ["NEW ZEALAND"] },
  IE: { name: "Ireland", dialCode: "353", nsnLengths: [7, 8, 9], trunkPrefix: "0", locale: "en-IE", addressNames: ["IRELAND"] },
  SG: { name: "Singapore", dialCode: "65", nsnLengths: [8], trunkPrefix: null, locale: "en-SG", addressNames: ["SINGAPORE"] },
  SA: { name: "Saudi Arabia", dialCode: "966", nsnLengths: [9], trunkPrefix: "0", locale: "en-SA", addressNames: ["SAUDI ARABIA", "KSA"] },
  QA: { name: "Qatar", dialCode: "974", nsnLengths: [8], trunkPrefix: null, locale: "en-QA", addressNames: ["QATAR"] },
};

export function isCountryCode(value: unknown): value is CountryCode {
  return typeof value === "string" && (COUNTRY_CODES as readonly string[]).includes(value.toUpperCase());
}

/** Normalise any stored value ("us", "GB", null, legacy "UK") to a supported code or null. */
export function toCountryCode(value: unknown): CountryCode | null {
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase();
  if (upper === "UK") return "GB";
  return isCountryCode(upper) ? (upper as CountryCode) : null;
}

export function billingCurrency(country: CountryCode | string | null | undefined): BillingCurrency {
  const code = toCountryCode(country);
  if (code === "IN") return "INR";
  if (code === "CA") return "CAD";
  if (code === "GB") return "GBP";
  return "USD";
}

export function localeFor(country: CountryCode | string | null | undefined): string {
  const code = toCountryCode(country);
  return code ? REGIONS[code].locale : "en-IN";
}

/** NANP destinations (US and Canada) share +1 and the US texting rules (CTIA/10DLC, CASL for CA). */
export function isNanp(country: CountryCode | string | null | undefined): boolean {
  const code = toCountryCode(country);
  return code === "US" || code === "CA";
}

const US_STATE = /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\s+\d{5}(-\d{4})?\b/i;
const CA_PROVINCE_POSTAL = /,\s*(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)\s+[A-Z]\d[A-Z]\s?\d[A-Z]\d\b/i;
const GB_POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}\b/i;
const AU_STATE_POSTCODE = /\b(NSW|VIC|QLD|WA|SA|TAS|ACT|NT)\s+\d{4}\b/;
const IN_PIN = /\b\d{6}\b/;

/**
 * Infer a business's country from a free-text / Google formatted address.
 * Google formatted addresses end with the country name for every country
 * except the US ("USA") — that last segment is checked first.
 * Returns null when nothing matches; callers decide the fallback.
 */
export function inferCountryFromLocation(location?: string | null): CountryCode | null {
  if (!location || !location.trim()) return null;
  const upper = location.toUpperCase();
  const lastSegment = upper.split(/[,\-–]/).map((s) => s.trim()).filter(Boolean).pop() ?? "";

  for (const code of COUNTRY_CODES) {
    if (REGIONS[code].addressNames.includes(lastSegment)) return code;
  }
  // Country name anywhere (e.g. "Dubai Marina, Dubai").
  for (const code of COUNTRY_CODES) {
    if (REGIONS[code].addressNames.some((n) => n.length > 3 && new RegExp(`\\b${n.replace(/\./g, "\\.")}\\b`).test(upper))) {
      return code;
    }
  }
  if (CA_PROVINCE_POSTAL.test(location)) return "CA";
  if (US_STATE.test(location)) return "US";
  // Looser US check: ", TX" style without ZIP (kept from the original behaviour).
  if (/,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WV|WI|WY|DC)\b/i.test(location)) return "US";
  if (AU_STATE_POSTCODE.test(location)) return "AU";
  if (GB_POSTCODE.test(location) && !IN_PIN.test(location)) return "GB";
  if (IN_PIN.test(location)) return "IN";
  return null;
}
