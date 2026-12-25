import { Router, Request, Response } from "express";
import crypto from "crypto";
import { getEnv } from "../config/env";
import { smsWebhookLimiter } from "../middleware/rate-limit";
import {
  HELP_KEYWORDS,
  noteSmsOptIn,
  noteSmsOptOut,
  smsKeywordIntent,
  toE164,
} from "../services/sms-optout";
import { prisma } from "../config/database";
import { reviewRequestCooldownStart } from "../utils/review-request-compliance";

/**
 * One platform sender serves every business, so a reply is matched to the
 * business that last sent this number a review request (within the request
 * window). Older or unknown numbers return null and are only logged.
 */
async function businessThatTexted(e164: string): Promise<string | null> {
  if (!e164) return null;
  const hit = await prisma.activityLog.findFirst({
    where: {
      action: "review_request_sms_sent",
      createdAt: { gte: reviewRequestCooldownStart() },
      details: { path: ["toE164"], equals: e164 },
    },
    orderBy: { createdAt: "desc" },
    select: { businessId: true },
  });
  return hit?.businessId ?? null;
}

/**
 * Inbound SMS webhook (Twilio Programmable Messaging).
 *
 * Point the Twilio number's "A message comes in" webhook at
 *   POST {PUBLIC_URL}/api/webhooks/twilio/inbound
 *
 * Without this endpoint a recipient's STOP is only known to Twilio, so the owner
 * keeps trying to send (and gets 21610) with no record of why. Here we capture the
 * keyword, store it in our own suppression list, and reply with the confirmation
 * the carriers expect.
 *
 * Security: Twilio signs webhooks. We verify the signature whenever the canonical
 * public URL is configured (TWILIO_WEBHOOK_BASE_URL), and additionally accept a
 * shared token (TWILIO_WEBHOOK_TOKEN) for setups behind a proxy.
 */

const router = Router();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function twiml(message?: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${message ? `<Message>${escapeXml(message)}</Message>` : ""}</Response>`;
}

/** Twilio: base64(HMAC-SHA1(authToken, url + concat(sorted key+value pairs))). */
export function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const payload = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return crypto.createHmac("sha1", authToken).update(Buffer.from(payload, "utf8")).digest("base64");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

router.post("/twilio/inbound", smsWebhookLimiter, async (req: Request, res: Response) => {
  const env = getEnv();
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.body ?? {})) {
    if (typeof value === "string") params[key] = value;
  }

  // Shared-token guard (works behind proxies where the signed URL is unknown).
  if (env.TWILIO_WEBHOOK_TOKEN) {
    const provided = String(req.query.key ?? req.headers["x-webhook-token"] ?? "");
    if (!safeEqual(provided, env.TWILIO_WEBHOOK_TOKEN)) {
      console.warn("[SMS webhook] rejected: bad token");
      return res.status(403).type("text/plain").send("Forbidden");
    }
  }

  // Signature verification once the canonical URL is known.
  const signature = String(req.headers["x-twilio-signature"] ?? "");
  if (signature && env.TWILIO_AUTH_TOKEN && env.TWILIO_WEBHOOK_BASE_URL) {
    const url = `${env.TWILIO_WEBHOOK_BASE_URL.replace(/\/$/, "")}/api/webhooks/twilio/inbound`;
    const expected = twilioSignature(env.TWILIO_AUTH_TOKEN, url, params);
    if (!safeEqual(signature, expected)) {
      console.warn("[SMS webhook] rejected: signature mismatch");
      return res.status(403).type("text/plain").send("Forbidden");
    }
  }

  const from = params.From || "";
  const body = params.Body || "";
  const intent = smsKeywordIntent(body);

  try {
    if (!from) {
      return res.type("text/xml").send(twiml());
    }

    if (intent === "OPT_OUT") {
      const businessId = await businessThatTexted(toE164(from, "US"));
      const { e164, changed } = await noteSmsOptOut(from, { source: "inbound_stop", keyword: body, businessId });
      console.log(`[SMS webhook] opt-out ${e164 || from} (${changed ? "new" : "repeat"})`);
      return res
        .type("text/xml")
        .send(twiml("You are unsubscribed and will not receive more texts. Reply START to resume."));
    }

    if (intent === "OPT_IN") {
      const { e164, changed } = await noteSmsOptIn(from, { source: "inbound_start", keyword: body });
      console.log(`[SMS webhook] opt-in ${e164 || from} (${changed ? "re-enabled" : "already active"})`);
      return res.type("text/xml").send(twiml("You are subscribed again. Reply STOP to opt out."));
    }

    if (intent === "HELP") {
      return res
        .type("text/xml")
        .send(twiml(`Reply ${HELP_KEYWORDS[0].toUpperCase()} for help, or STOP to unsubscribe. Message and data rates may apply.`));
    }

    // Anything that is not a keyword is a real reply ("the food was cold").
    // Put it in the inbox of the business that texted this number, so the
    // owner can answer; if no business texted it recently, only log it.
    const e164 = toE164(from, "US");
    const businessId = await businessThatTexted(e164);
    if (businessId && body.trim()) {
      await prisma.crossPlatformMessage.create({
        data: {
          businessId,
          platform: "sms",
          externalId: params.MessageSid || null,
          direction: "inbound",
          authorName: e164,
          authorPlatformId: e164,
          content: body.slice(0, 2000),
          contentType: "text",
          status: "unread",
          conversationId: `sms-${e164}`,
        },
      });
      console.log(`[SMS webhook] reply from ${e164} filed to business ${businessId} (${body.length} chars)`);
    } else {
      console.log(`[SMS webhook] inbound message from ${from} with no recent request (${body.length} chars)`);
    }

    res.type("text/xml").send(twiml());
  } catch (err: any) {
    console.error("[SMS webhook] failed:", err?.message || err);
    res.status(200).type("text/xml").send(twiml());
  }
});

export default router;
