/**
 * Rules for one-to-one review-request messages (SMS and email) sent by a
 * business to its own customers.
 *
 * US texting (TCPA + CTIA Messaging Principles, enforced by carriers through
 * A2P 10DLC) expects every message to name the sender and say how to opt out.
 * CAN-SPAM expects commercial email to say who sent it, where they are, and
 * how to stop further mail. Repeatedly asking the same person for a review is
 * also what gets numbers filtered and businesses reported, so we cap it.
 *
 * Everything here is pure so it can be unit tested without a database.
 */

/** One review request per customer per business per window. */
export const REVIEW_REQUEST_COOLDOWN_DAYS = 30;

/** Longest SMS we send: two GSM-7 segments. */
export const MAX_SMS_LENGTH = 306;

const OPT_OUT_FOOTER = "Reply STOP to opt out.";

/**
 * Build the final SMS body. The sender is named first (CTIA) and, for
 * NANP destinations (US/Canada), an opt-out line is appended unless the body
 * already contains one. The body is shortened before the footer so the
 * opt-out language is never cut off.
 */
export function buildReviewRequestSms(params: {
  body: string;
  businessName: string;
  nanpDestination: boolean;
}): string {
  const businessName = params.businessName.trim();
  let body = params.body.replace(/\s+/g, " ").trim();

  if (businessName && !body.toLowerCase().includes(businessName.toLowerCase())) {
    body = `${businessName}: ${body}`;
  }

  const needsFooter = params.nanpDestination && !/\bstop\b/i.test(body);
  const footer = needsFooter ? ` ${OPT_OUT_FOOTER}` : "";
  const room = MAX_SMS_LENGTH - footer.length;
  if (body.length > room) {
    body = `${body.slice(0, Math.max(0, room - 3)).trimEnd()}...`;
  }
  return `${body}${footer}`;
}

/** Earliest send time that still falls inside the cooldown window. */
export function reviewRequestCooldownStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - REVIEW_REQUEST_COOLDOWN_DAYS * 86400000);
}

/** Lower-case and trim an email so the cooldown matches regardless of case. */
export function normalizeEmailAddress(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Plain-text footer for review-request email: why the customer is getting
 * it, who sent it and where they are, and how to stop.
 */
export function reviewRequestEmailFooter(params: {
  businessName: string;
  businessLocation?: string | null;
}): string {
  const where = params.businessLocation?.trim() ? `, ${params.businessLocation.trim()}` : "";
  return [
    `You received this one-time request because you recently visited ${params.businessName}${where}.`,
    `We will not ask again for at least ${REVIEW_REQUEST_COOLDOWN_DAYS} days. To stop review requests from ${params.businessName}, reply "unsubscribe".`,
  ].join("\n");
}

/** Twilio error 21610: the recipient replied STOP to this sender. */
export const TWILIO_OPTED_OUT_ERROR = 21610;
