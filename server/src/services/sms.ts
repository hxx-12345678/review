import { getEnv } from "../config/env";
import { normalizePhoneNumber } from "../utils/phone";
import { isSmsSuppressed } from "./sms-optout";
import { TWILIO_OPTED_OUT_ERROR } from "../utils/review-request-compliance";
import type { CountryCode } from "../utils/regions";

interface SmsResult {
  success: boolean;
  messageId?: string;
  error?: string;
  /** Provider error code, e.g. Twilio 21610 when the recipient replied STOP. */
  errorCode?: number;
  /** Non-fatal compliance or deliverability notice shown to the owner. */
  warning?: string;
}

export async function sendSms(
  phoneNumber: string,
  message: string,
  templateId?: string,
  defaultCountry: CountryCode | string = "IN"
): Promise<SmsResult> {
  const normalized = normalizePhoneNumber(phoneNumber, defaultCountry);
  if (!normalized.isValid) {
    return { success: false, error: "Invalid phone number format" };
  }

  const env = getEnv();

  // Hard stop: a recipient who replied STOP must never be messaged again until
  // they reply START. Enforced here (not only in the route) so no future caller
  // can bypass it, and returned as Twilio's own 21610 so existing handling and
  // owner messaging stay consistent.
  if (await isSmsSuppressed(normalized.e164, defaultCountry as string)) {
    return {
      success: false,
      error: "This number replied STOP and has opted out of texts. Ask them to reply START before sending again.",
      errorCode: TWILIO_OPTED_OUT_ERROR,
    };
  }

  // Every destination outside India -> Twilio (US/CA need A2P 10DLC registration;
  // UK/AU/UAE use Twilio's international routes and sender rules).
  if (normalized.country !== "IN") {
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN) {
      console.warn(`[SMS] Twilio credentials not configured for ${normalized.country} destination ${normalized.e164}`);
      return {
        success: false,
        error: "Twilio SMS not configured for numbers outside India (TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN required in server/.env)",
      };
    }

    // A2P 10DLC: US carriers require a registered Brand + Campaign for traffic
    // sent from a 10DLC number. Unregistered traffic still goes out but is more
    // heavily filtered and billed extra carrier fees, so warn instead of failing
    // silently or pretending the send is fully compliant.
    const nanp = normalized.country === "US" || normalized.country === "CA";
    const a2pApproved = String(env.TWILIO_A2P_10DLC_STATUS || "").toLowerCase() === "approved";
    // Shown to the owner, so plain words; the operator detail goes to the log.
    const a2pWarning =
      nanp && !a2pApproved
        ? "US and Canadian carriers may filter texts until carrier registration for your business is finished. QR codes and email are not affected."
        : undefined;
    if (a2pWarning) {
      console.warn("[SMS] A2P 10DLC not approved: register Brand + Campaign in Twilio, then set TWILIO_A2P_10DLC_STATUS=approved.");
    }

    try {
      const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64");
      const bodyParams = new URLSearchParams();
      bodyParams.append("To", normalized.e164);
      bodyParams.append("Body", message);

      if (env.TWILIO_MESSAGING_SERVICE_SID) {
        bodyParams.append("MessagingServiceSid", env.TWILIO_MESSAGING_SERVICE_SID);
      } else if (env.TWILIO_PHONE_NUMBER) {
        bodyParams.append("From", env.TWILIO_PHONE_NUMBER);
      }

      const base = (env.TWILIO_API_BASE || "https://api.twilio.com").replace(/\/$/, "");
      const res = await fetch(`${base}/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: bodyParams.toString(),
        signal: AbortSignal.timeout(15000),
      });

      const data: any = await res.json();
      if (res.ok && data.sid) {
        return { success: true, messageId: data.sid, warning: a2pWarning };
      }
      return {
        success: false,
        error: data.message || "Twilio SMS send failed",
        errorCode: typeof data.code === "number" ? data.code : undefined,
        warning: a2pWarning,
      };
    } catch (err: any) {
      console.error("Twilio SMS send error:", err);
      return { success: false, error: err.message || "Twilio SMS send failed" };
    }
  }

  // India destination -> Indian DLT gateway
  if (!env.SMS_API_KEY) {
    console.warn("SMS not sent: SMS_API_KEY not configured");
    return { success: false, error: "SMS not configured" };
  }

  const fullNumber = normalized.digits;
  const encodedMessage = encodeURIComponent(message);

  let url = `${env.SMS_BASE_URL}?apikey=${env.SMS_API_KEY}&senderid=${env.SMS_SENDER_ID}&number=${fullNumber}&message=${encodedMessage}&format=json`;

  // TRAI DLT: every commercial SMS must carry its registered Template ID or
  // carriers block it at scrubbing. Never mix categories — an OTP template ID
  // on a review-request message is a category mismatch (block + violation).
  const resolvedTemplateId = templateId || (message.includes("OTP") ? env.SMS_TEMPLATE_ID : undefined);
  if (resolvedTemplateId) {
    url += `&template_id=${resolvedTemplateId}`;
  }

  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(15000) });
    const data: any = await res.json();

    if (data.status === "OK" || data.status === "SUBMITTED") {
      return { success: true, messageId: data.msgid || data.data?.[0]?.id };
    }

    return { success: false, error: data.message || "SMS send failed" };
  } catch (err: any) {
    console.error("SMS send error:", err);
    return { success: false, error: err.message || "SMS send failed" };
  }
}
