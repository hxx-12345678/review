import { prisma } from "../../config/database";
import { WhatsAppServiceError } from "./whatsapp.errors";
import { isWhatsAppConsentControlMessage, sendTextReply } from "./whatsapp.service";

/**
 * Constrained, deterministic auto-replies.
 *
 * The owner writes every reply. We never generate one. The feature is off by
 * default and only sends:
 *  - inside the 24-hour customer service window,
 *  - to contacts who have not opted out,
 *  - for a keyword that exactly matches an enabled intent,
 *  - at most `maxPerDay` times per contact in 24 hours,
 *  - never for STOP/START/marketing-stop or human-escalation language.
 *
 * Meta requires an escalation path for automated business messages, so every
 * reply carries a "Reply HUMAN" line unless the owner configured a phone/email.
 */

export const AUTO_REPLY_INTENTS = [
  "GREETING",
  "HOURS",
  "LOCATION",
  "BOOKING",
  "PRICING",
  "THANKS",
  "CUSTOM",
] as const;
export type AutoReplyIntent = (typeof AUTO_REPLY_INTENTS)[number];

export interface AutoReplyRule {
  intent: AutoReplyIntent;
  keywords: string[];
  reply: string;
  includeEscalationHint: boolean;
  enabled: boolean;
}

export const DEFAULT_AUTO_REPLY_RULES: AutoReplyRule[] = [
  {
    intent: "GREETING",
    keywords: ["hi", "hello", "hey", "namaste"],
    reply: "",
    includeEscalationHint: true,
    enabled: false,
  },
  {
    intent: "HOURS",
    keywords: ["hours", "open", "opening hours", "timing", "timings", "close", "closed"],
    reply: "",
    includeEscalationHint: true,
    enabled: false,
  },
  {
    intent: "LOCATION",
    keywords: ["location", "address", "where are you", "directions", "map"],
    reply: "",
    includeEscalationHint: true,
    enabled: false,
  },
  {
    intent: "BOOKING",
    keywords: ["book", "booking", "appointment", "reserve", "reservation"],
    reply: "",
    includeEscalationHint: true,
    enabled: false,
  },
  {
    intent: "PRICING",
    keywords: ["price", "pricing", "cost", "how much", "rate"],
    reply: "",
    includeEscalationHint: true,
    enabled: false,
  },
  {
    intent: "THANKS",
    keywords: ["thanks", "thank you", "thankyou"],
    reply: "",
    includeEscalationHint: false,
    enabled: false,
  },
];

/**
 * These are deliberately not auto-answered. A human must read them because a
 * wrong answer can create a financial, medical, legal, or safety problem.
 */
const ESCALATION_KEYWORDS = [
  "human",
  "agent",
  "person",
  "representative",
  "call me",
  "phone me",
  "complaint",
  "complain",
  "refund",
  "return",
  "cancel",
  "order",
  "payment",
  "paid",
  "charge",
  "invoice",
  "medical",
  "medicine",
  "doctor",
  "legal",
  "lawyer",
  "emergency",
  "urgent",
  "chest pain",
  "bleeding",
];

const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_KEYWORDS = 20;
const MAX_REPLY_LENGTH = 1000;

export function normalizeAutoReplyText(value: unknown): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s.!?,;:'"()[\]{}-]+/g, " ")
    .trim();
}

export function hasEscalationLanguage(text: string): boolean {
  const normalized = normalizeAutoReplyText(text);
  return ESCALATION_KEYWORDS.some((keyword) => {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|\\s)${escaped}(\\s|$)`, "i").test(normalized);
  });
}

function matchesKeyword(text: string, keyword: string): boolean {
  const normalized = normalizeAutoReplyText(text);
  const needle = normalizeAutoReplyText(keyword);
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`, "i").test(normalized);
}

function normalizeRules(value: unknown): AutoReplyRule[] {
  if (value == null) return DEFAULT_AUTO_REPLY_RULES;
  if (!Array.isArray(value)) {
    throw new WhatsAppServiceError(
      "Auto-reply rules must be an array.",
      400,
      "INVALID_AUTO_REPLY_RULES",
    );
  }
  if (value.length > AUTO_REPLY_INTENTS.length) {
    throw new WhatsAppServiceError(
      `At most ${AUTO_REPLY_INTENTS.length} auto-reply intents are supported.`,
      400,
      "INVALID_AUTO_REPLY_RULES",
    );
  }

  const seen = new Set<string>();
  const rules: AutoReplyRule[] = [];
  for (const entry of value) {
    const intent = String((entry as any)?.intent || "").toUpperCase() as AutoReplyIntent;
    if (!AUTO_REPLY_INTENTS.includes(intent)) {
      throw new WhatsAppServiceError(
        "Choose a valid auto-reply intent.",
        400,
        "INVALID_AUTO_REPLY_INTENT",
      );
    }
    if (seen.has(intent)) {
      throw new WhatsAppServiceError(
        "Each auto-reply intent can only appear once.",
        400,
        "DUPLICATE_AUTO_REPLY_INTENT",
      );
    }
    seen.add(intent);

    const keywords = Array.isArray((entry as any)?.keywords)
      ? (entry as any).keywords
          .map((keyword: unknown) => String(keyword || "").trim().toLowerCase())
          .filter(Boolean)
          .slice(0, MAX_KEYWORDS)
      : [];
    if (!keywords.length) {
      throw new WhatsAppServiceError(
        `Add at least one keyword for ${intent.toLowerCase()}.`,
        400,
        "AUTO_REPLY_KEYWORDS_REQUIRED",
      );
    }
    const reply = String((entry as any)?.reply || "").trim().slice(0, MAX_REPLY_LENGTH);
    const enabled = Boolean((entry as any)?.enabled);
    if (enabled && !reply) {
      throw new WhatsAppServiceError(
        `Write the reply for ${intent.toLowerCase()} before enabling it.`,
        400,
        "AUTO_REPLY_TEXT_REQUIRED",
      );
    }
    rules.push({
      intent,
      keywords,
      reply,
      includeEscalationHint: (entry as any)?.includeEscalationHint !== false,
      enabled,
    });
  }
  return rules;
}

export async function getAutoReplySettings(businessId: string) {
  const row = await prisma.whatsAppAutoReplySetting.findUnique({
    where: { businessId },
  });
  if (!row) {
    return {
      businessId,
      enabled: false,
      configured: false,
      intents: DEFAULT_AUTO_REPLY_RULES,
      maxPerDay: 3,
      escalationPhone: null,
      escalationEmail: null,
    };
  }
  return {
    businessId,
    enabled: row.enabled,
    configured: true,
    intents:
      row.intents == null
        ? DEFAULT_AUTO_REPLY_RULES
        : (normalizeRules(row.intents) as AutoReplyRule[]),
    maxPerDay: row.maxPerDay,
    escalationPhone: row.escalationPhone,
    escalationEmail: row.escalationEmail,
  };
}

export async function updateAutoReplySettings(input: {
  businessId: string;
  enabled: boolean;
  intents: unknown;
  maxPerDay?: number;
  escalationPhone?: string | null;
  escalationEmail?: string | null;
}) {
  const rules = normalizeRules(input.intents);
  if (input.enabled && !rules.some((rule) => rule.enabled && rule.reply.trim())) {
    throw new WhatsAppServiceError(
      "Enable at least one intent with a reply before turning auto-replies on.",
      400,
      "AUTO_REPLY_NOT_READY",
    );
  }
  const maxPerDay = Math.max(1, Math.min(20, Number(input.maxPerDay || 3)));
  const escalationPhone = String(input.escalationPhone || "").trim().slice(0, 40) || null;
  const escalationEmail = String(input.escalationEmail || "").trim().slice(0, 200) || null;
  if (escalationEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(escalationEmail)) {
    throw new WhatsAppServiceError(
      "Enter a valid escalation email, or leave it blank.",
      400,
      "INVALID_ESCALATION_EMAIL",
    );
  }

  return prisma.whatsAppAutoReplySetting.upsert({
    where: { businessId: input.businessId },
    create: {
      businessId: input.businessId,
      enabled: input.enabled,
      intents: rules as any,
      maxPerDay,
      escalationPhone,
      escalationEmail,
    },
    update: {
      enabled: input.enabled,
      intents: rules as any,
      maxPerDay,
      escalationPhone,
      escalationEmail,
    },
  });
}

function fillReplyTemplate(template: string, context: { businessName: string; customerName: string }) {
  return template
    .split("{business_name}").join(context.businessName)
    .split("{customer_name}").join(context.customerName || "there")
    .trim();
}

export function pickRule(text: string, rules: AutoReplyRule[]): AutoReplyRule | null {
  const matches: Array<{ rule: AutoReplyRule; keyword: string }> = [];
  for (const rule of rules) {
    if (!rule.enabled || !rule.reply.trim()) continue;
    for (const keyword of rule.keywords) {
      if (matchesKeyword(text, keyword)) {
        matches.push({ rule, keyword });
        break;
      }
    }
  }
  if (!matches.length) return null;
  // Prefer the most specific match. A message like "hi, what are your hours?"
  // should answer hours, not the greeting.
  matches.sort((a, b) => {
    const aGreeting = a.rule.intent === "GREETING" ? 0 : 1;
    const bGreeting = b.rule.intent === "GREETING" ? 0 : 1;
    if (aGreeting !== bGreeting) return bGreeting - aGreeting;
    return b.keyword.length - a.keyword.length;
  });
  return matches[0].rule;
}

/**
 * Called from the webhook after inbound consent handling. Never throws to the
 * caller: a failed auto-reply must not fail Meta's webhook.
 */
export async function maybeSendAutoReply(input: {
  businessId: string;
  contactId: string;
  text: string;
  messageType: string;
}): Promise<{ sent: boolean; intent?: string; reason?: string }> {
  try {
    if (String(input.messageType || "").toUpperCase() !== "TEXT") {
      return { sent: false, reason: "NOT_TEXT" };
    }
    const text = String(input.text || "").trim();
    if (!text) return { sent: false, reason: "EMPTY_TEXT" };
    if (isWhatsAppConsentControlMessage(text)) {
      return { sent: false, reason: "CONSENT_CONTROL" };
    }
    if (hasEscalationLanguage(text)) {
      return { sent: false, reason: "ESCALATION" };
    }

    const setting = await prisma.whatsAppAutoReplySetting.findUnique({
      where: { businessId: input.businessId },
    });
    if (!setting?.enabled) return { sent: false, reason: "DISABLED" };

    const [contact, business] = await Promise.all([
      prisma.whatsAppContact.findFirst({
        where: { id: input.contactId, businessId: input.businessId },
        select: {
          id: true,
          name: true,
          consentStatus: true,
          lastInboundAt: true,
        },
      }),
      prisma.business.findUnique({
        where: { id: input.businessId },
        select: { name: true },
      }),
    ]);
    if (!contact || !business) return { sent: false, reason: "CONTACT_NOT_FOUND" };
    if (contact.consentStatus === "OPTED_OUT") {
      return { sent: false, reason: "OPTED_OUT" };
    }
    const lastInbound = contact.lastInboundAt?.getTime() ?? 0;
    if (!lastInbound || Date.now() - lastInbound > SERVICE_WINDOW_MS) {
      return { sent: false, reason: "WINDOW_CLOSED" };
    }

    const rules = normalizeRules(setting.intents);
    const rule = pickRule(text, rules);
    if (!rule) return { sent: false, reason: "NO_MATCH" };

    const since = new Date(Date.now() - SERVICE_WINDOW_MS);
    const sentToday = await prisma.whatsAppMessage.count({
      where: {
        businessId: input.businessId,
        contactId: contact.id,
        direction: "OUTBOUND",
        messageType: "TEXT",
        createdAt: { gte: since },
        metadata: { path: ["autoReply"], equals: true },
      },
    });
    if (sentToday >= Math.max(1, Math.min(20, setting.maxPerDay || 3))) {
      return { sent: false, reason: "DAILY_LIMIT" };
    }

    let reply = fillReplyTemplate(rule.reply, {
      businessName: business.name,
      customerName: contact.name || "there",
    });
    if (rule.includeEscalationHint) {
      const escalation = setting.escalationEmail
        ? `Need a person? Reply HUMAN or email ${setting.escalationEmail}.`
        : setting.escalationPhone
          ? `Need a person? Reply HUMAN or call ${setting.escalationPhone}.`
          : "Need a person? Reply HUMAN and our team will follow up.";
      reply = `${reply}\n\n${escalation}`;
    }
    reply = reply.slice(0, 4000);

    await sendTextReply({
      businessId: input.businessId,
      contactId: contact.id,
      text: reply,
      metadata: {
        autoReply: true,
        intent: rule.intent,
        keyword: rule.keywords.find((keyword) => matchesKeyword(text, keyword)) || null,
      },
    });
    return { sent: true, intent: rule.intent };
  } catch (error: any) {
    // Never log the customer's phone number or message text.
    console.warn("WhatsApp auto-reply failed:", error?.code || error?.message || "unknown");
    return { sent: false, reason: "SEND_FAILED" };
  }
}
