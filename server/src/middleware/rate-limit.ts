import rateLimit from "express-rate-limit";
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../config/database";

// ── General API limiter (catch-all for non-AI routes) ──
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Auth limiter (strict — prevent brute force) ──
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Too many auth attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
});

// ── AI endpoint rate limiters ──
// Each endpoint gets its OWN instance so limits are independent.
// An attacker flooding generate-review can't block talking-points.

// Burst protection: max 3 AI requests per 10 seconds per IP
// Prevents rapid-fire clicking from a single client
export const aiBurstLimiter = rateLimit({
  windowMs: 10 * 1000,
  max: 3,
  message: { error: "Too many AI requests in quick succession. Please slow down." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── The public guest flow (talking points + review draft) ──
// Guests at one restaurant often share ONE address: the venue's Wi-Fi, or a mobile carrier's
// CGNAT. Measured (Dec 2026): with 3 per 10 s and 5 drafts per minute, 5 of 6 guests finishing
// together got the offline fallback instead of a real draft. A draft costs about $0.0001, so
// these limits are sized for a dinner rush, not a single phone. Requests that arrive through
// the Cloudflare front end carry the guest's own address in CF-Connecting-IP; without it,
// every guest of every business would share the proxy's address.
const guestKey = (req: Request) => String(req.headers["cf-connecting-ip"] || req.ip || "unknown");

export const guestBurstLimiter = rateLimit({
  windowMs: 10 * 1000,
  max: 12,
  keyGenerator: guestKey,
  message: { error: "Too many AI requests in quick succession. Please slow down." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Talking points: one per guest visit
export const talkingPointsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: guestKey,
  message: { error: "Talking points request limit reached. Please wait a minute." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Generate review: a draft plus the odd "try different wording" per guest
export const generateReviewLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: guestKey,
  message: { error: "Review generation limit reached. Please wait a minute." },
  standardHeaders: true,
  legacyHeaders: false,
});

// A busy venue on one Wi-Fi can pass 200 guest drafts in a day; owner routes keep aiDailyLimiter
export const guestDailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 1500,
  keyGenerator: guestKey,
  message: { error: "Daily AI request limit reached. Please try again tomorrow." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Generate reply: 10 requests per minute per IP (business owner replying)
// Authenticated + subscription-gated, so moderate limit
export const generateReplyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: "Reply generation limit reached. Please wait a minute." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Insights: 5 requests per minute per IP (expensive — aggregates many reviews)
export const insightsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { error: "Insights request limit reached. Please wait a minute." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Hard daily ceiling per IP for all AI endpoints combined ──
// Safety net: no single IP can exceed 200 AI calls per day
export const aiDailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  max: 200,
  message: { error: "Daily AI request limit reached. Please try again tomorrow." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Public Places limiter (free Health Check — no auth) ──
// 15 requests/min per IP: generous for a human running 2-3 checks, tight
// enough to bound Places API quota burn (300 QPM shared). Combined with the
// global apiLimiter (100/min) and 1h health-check cache below.
export const publicPlacesLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  message: { error: "Too many lookups. Please wait a minute and try again." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Public WhatsApp opt-in limiter (no auth) ──
// The opt-in form is shared at the counter/QR code. Limit abusive sign-ups
// without making a normal customer retry.
export const publicWhatsAppLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: { error: "Too many opt-in attempts. Please wait a few minutes and try again." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Signed external events are server-to-server. Each event does a source lookup
// and an HMAC check before any work, so cap abusive floods without throttling a
// normal order/booking integration.
export const whatsAppEventLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: { error: "Too many event requests. Please retry shortly." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Inbound SMS (Twilio). Carrier retries are bursty and must not be throttled,
// but the endpoint is public and each STOP writes a row, so cap a flood only.
export const smsWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  message: { error: "Too many inbound messages. Please retry shortly." },
  standardHeaders: true,
  legacyHeaders: false,
});

// A spreadsheet import can queue up to 200 events. Keep it owner-driven and
// prevent accidental double-clicks from multiplying the work.
export const whatsAppImportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: { error: "Too many import attempts. Wait a few minutes and try again." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Per-(IP + Business) Cooldown ──
// Prevents the same IP from repeatedly hitting an expensive endpoint for the same
// business within a short time window. Uses the database for persistence so it
// survives server restarts and works across multiple server instances.
// Particularly useful for public endpoints (generate-review) where auth is not
// required and the in-memory burst limiter alone is insufficient.
//
// Usage: router.post("/generate-review", checkBusinessCooldown("generate-review", 60_000), handler)
export function checkBusinessCooldown(endpoint: string, cooldownMs = 60_000) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      const businessSlug = req.body?.businessSlug as string | undefined;

      // Without a business slug we can't do per-business tracking — skip
      if (!businessSlug) {
        return next();
      }

      const business = await prisma.business.findUnique({ where: { slug: businessSlug } });
      if (!business) {
        return next();
      }

      const recent = await prisma.aiRequestLog.findFirst({
        where: {
          ip,
          businessId: business.id,
          endpoint,
          createdAt: { gte: new Date(Date.now() - cooldownMs) },
        },
        orderBy: { createdAt: "desc" },
      });

      if (recent) {
        const elapsed = Date.now() - recent.createdAt.getTime();
        const retryAfter = Math.ceil((cooldownMs - elapsed) / 1000);
        return res.status(429).json({
          error: `Please wait ${retryAfter} second(s) before generating again for this business.`,
          retryAfter,
        });
      }

      await prisma.aiRequestLog.create({
        data: { ip, businessId: business.id, endpoint },
      });

      next();
    } catch (err) {
      // If DB is unreachable, degrade gracefully — allow the request through
      console.error("Business cooldown check error:", err);
      next();
    }
  };
}

// ── Periodic cleanup of old AiRequestLog entries ──
// Every 10 minutes, delete rows older than 24 hours to prevent unbounded growth.
// This is safe because cooldown windows are at most a few minutes.
let cleanupInitialized = false;
if (!cleanupInitialized) {
  cleanupInitialized = true;
  setInterval(async () => {
    try {
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const { count } = await prisma.aiRequestLog.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      if (count > 0) {
        console.log(`Cleaned up ${count} old AiRequestLog entries`);
      }
    } catch (err) {
      console.error("AiRequestLog cleanup error:", err);
    }
  }, 10 * 60 * 1000).unref(); // the HTTP server keeps the process alive; scripts/tests that import this must still exit
}
