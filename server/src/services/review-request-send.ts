import { prisma } from "../config/database";
import { getEnv } from "../config/env";
import { normalizePhoneNumber } from "../utils/phone";
import { toCountryCode } from "../utils/regions";
import {
  REVIEW_REQUEST_COOLDOWN_DAYS,
  TWILIO_OPTED_OUT_ERROR,
  buildReviewRequestSms,
  normalizeEmailAddress,
  reviewRequestCooldownStart,
} from "../utils/review-request-compliance";
import { sendReviewRequestEmail } from "./email";
import { sendSms } from "./sms";

/**
 * The one way to send a review request by text or email.
 *
 * Every screen that asks a customer for a review (the QR page, the
 * multi-platform sender, future automations) goes through here, so the
 * rules cannot drift apart: the business's own country decides how the
 * number is read, a customer is asked at most once per cooldown window per
 * channel, US/international texts name the sender and carry STOP wording,
 * STOP replies block the send, and every send is logged for the cooldown.
 */

type BusinessForSend = {
  id: string;
  name: string;
  slug: string;
  country: string | null;
  location?: string | null;
  smsTemplate?: string | null;
  emailTemplate?: string | null;
};

export type SendOutcome =
  | { ok: true; messageId?: string; to: string; body?: string; warning?: string }
  | { ok: false; status: number; error: string; code?: string };

export function cooldownMessage(channel: "email" | "text"): string {
  return `This customer already got a review request ${channel} in the last ${REVIEW_REQUEST_COOLDOWN_DAYS} days. Asking again too soon gets messages reported as spam.`;
}

/** Was a review request already sent to this recipient inside the cooldown? */
export async function recentlyRequested(
  businessId: string,
  action: "review_request_email_sent" | "review_request_sms_sent",
  key: "toEmailNormalized" | "toE164",
  value: string,
): Promise<boolean> {
  const hit = await prisma.activityLog.findFirst({
    where: {
      businessId,
      action,
      createdAt: { gte: reviewRequestCooldownStart() },
      details: { path: [key], equals: value },
    },
    select: { id: true },
  });
  return Boolean(hit);
}

function reviewLink(slug: string, touchpoint: "sms" | "email"): string {
  const env = getEnv();
  return `${env.FRONTEND_URL.split(",")[0].trim()}/r/${slug}?touchpoint=${touchpoint}`;
}

function fillTemplate(text: string, business: BusinessForSend, url: string): string {
  return text.replace(/\{\{business_name\}\}/g, business.name).replace(/\{\{review_url\}\}/g, url);
}

export async function sendReviewRequestText(params: {
  business: BusinessForSend;
  userId: string;
  toPhone: string;
  customMessage?: string;
}): Promise<SendOutcome> {
  const { business } = params;
  const env = getEnv();
  const defaultCountry = toCountryCode(business.country) ?? "IN";
  const phone = normalizePhoneNumber(params.toPhone, defaultCountry);
  if (!phone.isValid) {
    return { ok: false, status: 400, error: "Enter a valid mobile number with country code." };
  }
  if (await recentlyRequested(business.id, "review_request_sms_sent", "toE164", phone.e164)) {
    return { ok: false, status: 429, error: cooldownMessage("text"), code: "REVIEW_REQUEST_COOLDOWN" };
  }

  const url = reviewLink(business.slug, "sms");
  let message = params.customMessage
    ? fillTemplate(params.customMessage, business, url)
    : business.smsTemplate
      ? fillTemplate(business.smsTemplate, business, url)
      : // Sender first (CTIA), one plain ask, same words for every guest, one SMS segment with the STOP line.
        `${business.name}: thanks for visiting! Would you share how it went? ${url}`;

  // Name the sender and add opt-out language everywhere except India
  // (CTIA/10DLC in the US, CASL in Canada, PECR in the UK, Spam Act in Australia).
  // India DLT messages must match a registered template, so they are sent unchanged.
  if (phone.country !== "IN") {
    message = buildReviewRequestSms({ body: message, businessName: business.name, nanpDestination: true });
  } else if (message.length > 300) {
    message = message.substring(0, 297) + "...";
  }

  const result = await sendSms(phone.e164, message, env.SMS_REVIEW_TEMPLATE_ID || undefined, defaultCountry);
  if (!result.success) {
    if (result.errorCode === TWILIO_OPTED_OUT_ERROR) {
      return {
        ok: false,
        status: 409,
        error: "This customer replied STOP and has opted out of texts from this number. Use QR or email instead.",
        code: "RECIPIENT_OPTED_OUT",
      };
    }
    return { ok: false, status: 502, error: result.error || "Failed to send SMS" };
  }

  await prisma.activityLog.create({
    data: {
      userId: params.userId,
      businessId: business.id,
      action: "review_request_sms_sent",
      details: { toPhone: params.toPhone, toE164: phone.e164, messageId: result.messageId, consentConfirmed: true },
    },
  });
  return { ok: true, messageId: result.messageId, to: phone.e164, body: message, warning: result.warning };
}

export async function sendReviewRequestByEmail(params: {
  business: BusinessForSend;
  userId: string;
  toEmail: string;
  customMessage?: string;
}): Promise<SendOutcome> {
  const { business } = params;
  const toEmailNormalized = normalizeEmailAddress(params.toEmail);
  if (await recentlyRequested(business.id, "review_request_email_sent", "toEmailNormalized", toEmailNormalized)) {
    return { ok: false, status: 429, error: cooldownMessage("email"), code: "REVIEW_REQUEST_COOLDOWN" };
  }

  const owner = await prisma.user.findUnique({ where: { id: params.userId }, select: { email: true } });
  const result = await sendReviewRequestEmail({
    toEmail: params.toEmail,
    businessName: business.name,
    reviewUrl: reviewLink(business.slug, "email"),
    customTemplate: params.customMessage || business.emailTemplate || undefined,
    businessLocation: business.location,
    replyTo: owner?.email ?? null,
  });
  if (!result.success) {
    return { ok: false, status: 502, error: result.error || "Failed to send email" };
  }

  await prisma.activityLog.create({
    data: {
      userId: params.userId,
      businessId: business.id,
      action: "review_request_email_sent",
      details: { toEmail: params.toEmail, toEmailNormalized, consentConfirmed: true },
    },
  });
  return { ok: true, to: params.toEmail };
}
