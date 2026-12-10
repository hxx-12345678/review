/**
 * Phone number normaliser. India/US rules are documented below; other
 * countries (UK, Canada, Australia, UAE, …) are handled by normalizePhoneNumber at the end of this file.
 * 
 * Rules:
 * 1. Clean digits by stripping non-numeric characters.
 * 2. If cleaned is 11 digits and starts with "1", it's a US number: e164 = "+1...", digits = "1...".
 * 3. If cleaned is 12 digits and starts with "91", it's an Indian number: e164 = "+91...", digits = "91...".
 * 4. If cleaned is 11 digits and starts with "0":
 *    - In India, leading 0 is standard trunk prefix for 10-digit mobile (e.g., 09876543210 -> 919876543210).
 * 5. If cleaned is 10 digits:
 *    - If defaultCountry is "US" OR if first digit is 2-5 (US NANP area code, impossible in India where mobile is 6-9):
 *      -> US number: digits = `1${cleaned}`, e164 = `+1${cleaned}`
 *    - Otherwise (defaultCountry is "IN" and mobile starts with 6-9):
 *      -> India number: digits = `91${cleaned}`, e164 = `+91${cleaned}`
 * 
 * Never prepends 91 to US numbers!
 */

import { COUNTRY_CODES, REGIONS, toCountryCode, type CountryCode } from "./regions";

export interface NormalizedPhone {
  raw: string;
  cleaned: string;
  country: CountryCode | "UNKNOWN";
  digits: string; // e.g. "15125550199" or "919876543210" without plus
  e164: string;   // e.g. "+15125550199" or "+919876543210"
  isValid: boolean;
}

/** Original India/US rules, unchanged so existing numbers keep normalising identically. */
function normalizeIndiaUs(
  raw: string,
  defaultCountry: "IN" | "US" = "IN"
): NormalizedPhone {
  if (!raw) {
    return { raw: "", cleaned: "", country: "UNKNOWN", digits: "", e164: "", isValid: false };
  }

  const cleaned = raw.replace(/\D/g, "");

  // 1. Explicit US / NANP: 11 digits starting with 1
  if (cleaned.length === 11 && cleaned.startsWith("1")) {
    const areaCodeFirstDigit = cleaned[1];
    const isValidNanp = /^[2-9]/.test(areaCodeFirstDigit);
    return {
      raw,
      cleaned,
      country: "US",
      digits: cleaned,
      e164: `+${cleaned}`,
      isValid: isValidNanp,
    };
  }

  // 2. Explicit India: 12 digits starting with 91
  if (cleaned.length === 12 && cleaned.startsWith("91")) {
    const mobileFirstDigit = cleaned[2];
    const isValidIndianMobile = /^[6-9]/.test(mobileFirstDigit);
    return {
      raw,
      cleaned,
      country: "IN",
      digits: cleaned,
      e164: `+${cleaned}`,
      isValid: isValidIndianMobile,
    };
  }

  // 3. India trunk prefix: 11 digits starting with 0 followed by [6-9]
  if (cleaned.length === 11 && cleaned.startsWith("0")) {
    const sliced = cleaned.slice(1);
    if (/^[6-9]/.test(sliced[0])) {
      return {
        raw,
        cleaned,
        country: "IN",
        digits: `91${sliced}`,
        e164: `+91${sliced}`,
        isValid: true,
      };
    }
  }

  // 4. Standard 10-digit number
  if (cleaned.length === 10) {
    const firstDigit = cleaned[0];

    // In India, mobile numbers strictly start with 6, 7, 8, or 9.
    // Numbers starting with 2, 3, 4, 5 in India are landlines or invalid mobile.
    // In US / NANP, area codes start with 2 through 9.
    // If defaultCountry is US, OR if firstDigit is [2-5], it is a US number.
    const isLikelyUS = defaultCountry === "US" || /^[2-5]/.test(firstDigit);

    if (isLikelyUS) {
      const isValidNanp = /^[2-9]/.test(firstDigit);
      return {
        raw,
        cleaned,
        country: "US",
        digits: `1${cleaned}`,
        e164: `+1${cleaned}`,
        isValid: isValidNanp,
      };
    } else {
      // Indian mobile (starts with 6-9)
      const isValidIndian = /^[6-9]/.test(firstDigit);
      return {
        raw,
        cleaned,
        country: "IN",
        digits: `91${cleaned}`,
        e164: `+91${cleaned}`,
        isValid: isValidIndian,
      };
    }
  }

  // Unrecognized format
  return {
    raw,
    cleaned,
    country: "UNKNOWN",
    digits: cleaned,
    e164: cleaned ? `+${cleaned}` : "",
    isValid: false,
  };
}

// Longest dial codes first so +971 is not read as +97…, and +1 is tried last.
const DIAL_CODES = [...COUNTRY_CODES]
  .filter((c) => c !== "CA") // shares +1 with US; resolved by default country
  .map((c) => ({ code: c, dial: REGIONS[c].dialCode }))
  .sort((a, b) => b.dial.length - a.dial.length);

function result(raw: string, cleaned: string, country: CountryCode | "UNKNOWN", dial: string, nsn: string, isValid: boolean): NormalizedPhone {
  return { raw, cleaned, country, digits: `${dial}${nsn}`, e164: `+${dial}${nsn}`, isValid };
}

function parseInternational(raw: string, cleaned: string, intl: string, def: CountryCode): NormalizedPhone | null {
  for (const { code, dial } of DIAL_CODES) {
    if (!intl.startsWith(dial)) continue;
    let nsn = intl.slice(dial.length);
    if (code === "US") {
      const country: CountryCode = def === "CA" ? "CA" : "US";
      return result(raw, cleaned, country, dial, nsn, nsn.length === 10 && /^[2-9]/.test(nsn));
    }
    if (code === "IN") {
      return result(raw, cleaned, "IN", dial, nsn, nsn.length === 10 && /^[6-9]/.test(nsn));
    }
    // "+44 (0)20 …" style: drop a stray trunk prefix written after the country code.
    const region = REGIONS[code];
    if (region.trunkPrefix && nsn.startsWith(region.trunkPrefix) && !region.nsnLengths.includes(nsn.length)) {
      nsn = nsn.slice(region.trunkPrefix.length);
    }
    return result(raw, cleaned, code, dial, nsn, region.nsnLengths.includes(nsn.length));
  }
  // Valid E.164 shape for a country we don't model: keep it, flag the country unknown.
  if (intl.length >= 8 && intl.length <= 15) {
    return { raw, cleaned, country: "UNKNOWN", digits: intl, e164: `+${intl}`, isValid: true };
  }
  return null;
}

function parseNational(raw: string, cleaned: string, def: CountryCode): NormalizedPhone {
  const region = REGIONS[def];
  // Already includes the country code without "+" (e.g. 447700900123).
  if (cleaned.startsWith(region.dialCode) && region.nsnLengths.includes(cleaned.length - region.dialCode.length)) {
    return result(raw, cleaned, def, region.dialCode, cleaned.slice(region.dialCode.length), true);
  }
  let nsn = cleaned;
  if (region.trunkPrefix && nsn.startsWith(region.trunkPrefix)) nsn = nsn.slice(region.trunkPrefix.length);
  return result(raw, cleaned, def, region.dialCode, nsn, region.nsnLengths.includes(nsn.length));
}

/**
 * Normalise a phone number for any supported country.
 *  - "+CC…" / "00CC…" is parsed internationally (works whatever the business country).
 *  - National numbers use the business's country: India/US keep their original rules,
 *    Canada uses NANP rules, other countries drop the trunk prefix and check length.
 */
export function normalizePhoneNumber(raw: string, defaultCountry: CountryCode | string = "IN"): NormalizedPhone {
  const def = toCountryCode(defaultCountry) ?? "IN";
  if (!raw) {
    return { raw: "", cleaned: "", country: "UNKNOWN", digits: "", e164: "", isValid: false };
  }
  const cleaned = raw.replace(/\D/g, "");
  const trimmed = raw.trim();
  if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
    const intl = trimmed.startsWith("00") ? cleaned.slice(2) : cleaned;
    const parsed = parseInternational(raw, cleaned, intl, def);
    if (parsed) return parsed;
  }
  if (def === "IN" || def === "US") return normalizeIndiaUs(raw, def);
  if (def === "CA") {
    const nanp = normalizeIndiaUs(raw, "US");
    return nanp.country === "US" ? { ...nanp, country: "CA" } : nanp;
  }
  return parseNational(raw, cleaned, def);
}

/** Convenience helper returning the dialing string (without +) */
export function cleanPhoneNumber(raw: string, defaultCountry: CountryCode | string = "IN"): string {
  return normalizePhoneNumber(raw, defaultCountry).digits;
}
