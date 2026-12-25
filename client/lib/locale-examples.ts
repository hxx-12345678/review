/**
 * Placeholder examples (phone numbers, names) that match the business's
 * country, so a US owner or guest is not shown an Indian number format.
 */

export function isIndiaCountry(country?: string | null): boolean {
  return String(country || "").toUpperCase() === "IN"
}

/** withCode: a full international number, as WhatsApp fields need. */
export function phonePlaceholder(country?: string | null, withCode = false): string {
  switch (String(country || "").toUpperCase()) {
    case "IN":
      return withCode ? "+91 98765 43210" : "e.g. 98200 12345"
    case "GB":
      return withCode ? "+44 7700 900123" : "e.g. 07700 900123"
    case "AU":
      return withCode ? "+61 412 345 678" : "e.g. 0412 345 678"
    default:
      return withCode ? "+1 312 555 0142" : "e.g. (312) 555-0142"
  }
}

export function samplePersonName(country?: string | null): string {
  return isIndiaCountry(country) ? "Priya" : "Maria"
}

/** Before a business exists (onboarding), guess from the browser time zone. Client only. */
export function guessBrowserCountry(): "IN" | "US" {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""
    return /^Asia\/(Kolkata|Calcutta)$/.test(tz) ? "IN" : "US"
  } catch {
    return "US"
  }
}
