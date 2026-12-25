/**
 * "Text from my phone": opens the owner's own Messages app with the review
 * request already written. Sent person to person from the owner's number, it
 * arrives as an iMessage on iPhones (blue bubble, a number the guest knows),
 * needs no Twilio keys or carrier registration, and costs nothing.
 *
 * The wording asks every guest the same way: no rating ask, no incentive.
 */

export function ownPhoneReviewText(p: { businessName: string; reviewUrl: string; customerName?: string }): string {
  const name = (p.customerName || "").trim().split(/\s+/)[0]
  const hi = name ? `Hi ${name}, thanks` : "Hi, thanks"
  return `${hi} for coming in to ${p.businessName.trim()}! Would you share how your visit went? It takes a minute: ${p.reviewUrl}`
}

/**
 * sms: link that works on iPhone and Android. "?&body=" is the form both
 * parse; the number keeps a leading "+" and digits only.
 */
export function smsComposeHref(phone: string, body: string): string {
  const raw = (phone || "").trim()
  const digits = raw.replace(/\D/g, "")
  const to = digits ? `${raw.startsWith("+") ? "+" : ""}${digits}` : ""
  return `sms:${to}?&body=${encodeURIComponent(body)}`
}
