import { prisma } from "../config/database";
import { normalizePhoneNumber } from "../utils/phone";

/**
 * SMS opt-out handling.
 *
 * CTIA guidance and carrier filtering both require that a recipient who texts
 * STOP is never messaged again until they text START. Twilio enforces this on its
 * own sender and returns error 21610, but that state is invisible to the owner,
 * is tied to one Twilio sender, and does not survive a provider or number change.
 * We therefore keep the authoritative list ourselves and check it before sending.
 */

/** Keywords the carriers treat as opt-out. Matched after normalisation. */
export const OPT_OUT_KEYWORDS = [
  "stop",
  "stopall",
  "stop all",
  "unsubscribe",
  "cancel",
  "end",
  "quit",
  "optout",
  "opt out",
  "opt-out",
  "revoke",
];

/** Keywords that re-enable messaging. */
export const OPT_IN_KEYWORDS = ["start", "unstop", "yes", "optin", "opt in", "subscribe", "resume"];

/** Keywords that must get a help reply (no state change). */
export const HELP_KEYWORDS = ["help", "info"];

export type SmsKeywordIntent = "OPT_OUT" | "OPT_IN" | "HELP" | "NONE";

/**
 * Normalise an inbound body to a comparable keyword: lowercase, strip
 * punctuation, collapse whitespace. "Stop." and "  opt-out! " both resolve.
 */
export function normalizeSmsKeyword(body: string | null | undefined): string {
  return String(body ?? "")
    .toLowerCase()
    // Keep letters, combining marks, digits and hyphens. Combining marks matter:
    // Devanagari vowels (रोकें) are marks, not letters, so dropping them would
    // silently mangle any Hindi reply before it is compared.
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Opt-out requests written as a sentence. The FCC treats any reasonable
 * request to stop as a revocation of consent (47 CFR 64.1200(a)(10)), and
 * carriers only auto-handle the bare keywords, so "please stop texting me"
 * must count too. Every phrase names texting or the sender directly, so
 * replies like "stop by tomorrow" or "don't stop the offer" stay replies.
 * Matched on the normalised body (apostrophes removed: "don't" -> "dont").
 */
const OPT_OUT_PHRASES =
  /\b(stop (texting|messaging|sending|contacting|txting)|(dont|do not|never) (text|message|contact|txt) me|remove me|take me off|unsubscribe me|opt me out|no more (texts|messages|txts))\b|^(please )?stop( please| it| this| now)?$/;

export function smsKeywordIntent(body: string | null | undefined): SmsKeywordIntent {
  const keyword = normalizeSmsKeyword(body);
  if (!keyword) return "NONE";
  if (OPT_OUT_KEYWORDS.includes(keyword)) return "OPT_OUT";
  if (keyword.length <= 200 && OPT_OUT_PHRASES.test(keyword)) return "OPT_OUT";
  if (OPT_IN_KEYWORDS.includes(keyword)) return "OPT_IN";
  if (HELP_KEYWORDS.includes(keyword)) return "HELP";
  return "NONE";
}

/** Reduce any input to E.164, or "" when it cannot be parsed. */
export function toE164(raw: string, defaultCountry = "US"): string {
  const normalized = normalizePhoneNumber(String(raw ?? ""), defaultCountry);
  return normalized.isValid ? normalized.e164 : "";
}

/** True when this recipient must not receive SMS right now. */
export async function isSmsSuppressed(rawPhone: string, defaultCountry = "US"): Promise<boolean> {
  const e164 = toE164(rawPhone, defaultCountry);
  if (!e164) return false; // let the caller report an invalid-number error instead
  const row = await prisma.smsOptOut.findUnique({ where: { e164 }, select: { status: true } });
  return row?.status === "OPTED_OUT";
}

export async function noteSmsOptOut(
  rawPhone: string,
  opts: { source?: string; businessId?: string | null; keyword?: string | null; reason?: string | null; defaultCountry?: string } = {},
): Promise<{ e164: string; changed: boolean }> {
  const e164 = toE164(rawPhone, opts.defaultCountry ?? "US");
  if (!e164) return { e164: "", changed: false };

  const existing = await prisma.smsOptOut.findUnique({ where: { e164 }, select: { id: true, status: true } });
  await prisma.smsOptOut.upsert({
    where: { e164 },
    create: {
      e164,
      status: "OPTED_OUT",
      source: opts.source ?? "inbound_stop",
      businessId: opts.businessId ?? null,
      keyword: opts.keyword ?? null,
      reason: opts.reason ?? null,
    },
    update: {
      status: "OPTED_OUT",
      source: opts.source ?? "inbound_stop",
      keyword: opts.keyword ?? null,
      reason: opts.reason ?? null,
      ...(opts.businessId ? { businessId: opts.businessId } : {}),
    },
  });
  return { e164, changed: existing?.status !== "OPTED_OUT" };
}

export async function noteSmsOptIn(
  rawPhone: string,
  opts: { source?: string; businessId?: string | null; keyword?: string | null; defaultCountry?: string } = {},
): Promise<{ e164: string; changed: boolean }> {
  const e164 = toE164(rawPhone, opts.defaultCountry ?? "US");
  if (!e164) return { e164: "", changed: false };

  const existing = await prisma.smsOptOut.findUnique({ where: { e164 }, select: { id: true, status: true } });
  await prisma.smsOptOut.upsert({
    where: { e164 },
    create: {
      e164,
      status: "OPTED_IN",
      source: opts.source ?? "inbound_start",
      businessId: opts.businessId ?? null,
      keyword: opts.keyword ?? null,
    },
    update: {
      status: "OPTED_IN",
      source: opts.source ?? "inbound_start",
      keyword: opts.keyword ?? null,
    },
  });
  return { e164, changed: existing?.status === "OPTED_OUT" };
}

/** Total numbers currently suppressed. Shown to the owner so the list is visible. */
export async function countSmsOptOuts(): Promise<number> {
  return prisma.smsOptOut.count({ where: { status: "OPTED_OUT" } });
}

/** Which businesses (if any) this number has opted out of. Used by the owner UI. */export async function smsSuppressionStatus(rawPhone: string, defaultCountry = "US") {
  const e164 = toE164(rawPhone, defaultCountry);
  if (!e164) return { e164: "", status: "UNKNOWN" as const, optedOutAt: null as Date | null };
  const row = await prisma.smsOptOut.findUnique({ where: { e164 } });
  if (!row) return { e164, status: "OK" as const, optedOutAt: null as Date | null };
  return {
    e164,
    status: row.status === "OPTED_OUT" ? ("OPTED_OUT" as const) : ("OK" as const),
    optedOutAt: row.status === "OPTED_OUT" ? row.updatedAt : null,
  };
}
