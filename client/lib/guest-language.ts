/**
 * Which languages a guest is offered on the review page, by the business's country.
 * India keeps the full picker; elsewhere the guest gets at most two languages and the
 * first one comes from the phone, so nobody is asked to pick before they start.
 */

const US_STATES =
  /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/i
const CA_PROVINCE_POSTAL = /,\s*(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)\s+[A-Z]\d[A-Z]\s?\d[A-Z]\d\b/i

/** Stored country first, then the address. Unknown stays "IN", the original market. */
export function guestCountry(business: { country?: string | null; location?: string | null } | null | undefined): string {
  const stored = String(business?.country || "").toUpperCase()
  if (stored) return stored === "UK" ? "GB" : stored
  const loc = String(business?.location || "")
  if (/\bCanada\b/i.test(loc) || CA_PROVINCE_POSTAL.test(loc)) return "CA"
  if (/\b(USA|United States)\b/i.test(loc) || US_STATES.test(loc)) return "US"
  if (/\b(United Kingdom|UK|England|Scotland|Wales|Northern Ireland)\b/i.test(loc)) return "GB"
  return "IN"
}

/**
 * Canada: English and French (French is required for Québec consumers). US: English and
 * Spanish. Elsewhere: English, plus the phone's language when it is French or Spanish.
 */
export function guestLanguageOptions(country: string, deviceLang = ""): string[] {
  if (country === "US") return ["english", "spanish"]
  if (country === "CA") return ["english", "french"]
  const extra = /^fr\b/i.test(deviceLang) ? "french" : /^es\b/i.test(deviceLang) ? "spanish" : null
  return extra ? ["english", extra] : ["english"]
}

/** The phone's language when it is one of the options, otherwise English. */
export function guestDefaultLanguage(options: string[], deviceLang = ""): string {
  if (/^fr\b/i.test(deviceLang) && options.includes("french")) return "french"
  if (/^es\b/i.test(deviceLang) && options.includes("spanish")) return "spanish"
  return "english"
}
