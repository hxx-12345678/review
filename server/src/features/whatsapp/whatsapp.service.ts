import { randomUUID } from "crypto";
import { prisma } from "../../config/database";
import { getEnv } from "../../config/env";
import { decrypt, encrypt } from "../../utils/encryption";
import { normalizePhoneNumber } from "../../utils/phone";
import {
  createMessageTemplate,
  exchangeEmbeddedSignupCode,
  getBusinessPhoneNumber,
  getMessagingLimit,
  getWaba,
  listMessageTemplates,
  listWabaPhoneNumbers,
  registerBusinessPhoneNumber,
  sendTemplateMessage,
  sendTextMessage,
  subscribeAppToWaba,
  syncSmbAppContacts,
  updateMessageTemplate,
  uploadMediaToMeta,
} from "./whatsapp.meta";
import { getWhatsAppMediaAsset, uploadStoredAssetToMeta } from "./whatsapp.media";

import { WhatsAppServiceError } from "./whatsapp.errors";
import { localeFor, toCountryCode, type CountryCode } from "../../utils/regions";

export { WhatsAppServiceError } from "./whatsapp.errors";

const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
/**
 * A single campaign batch stays small enough to finish in a few hours at the
 * 30-second spacing used below. Meta's own 24-hour unique-recipient limit is
 * applied on top of this cap.
 */
const CAMPAIGN_BATCH_LIMIT = 500;

const STOP_KEYWORDS = ["stop", "stop all", "unsubscribe", "opt out"];
const START_KEYWORDS = ["start", "unstop", "resume", "opt in"];
const MARKETING_STOP_KEYWORDS = ["stop promotions", "stop marketing", "stop offers", "stop ads"];

/** Normalize punctuation and spacing so "STOP." and "opt-out" behave like "stop". */
export function normalizeWhatsAppKeyword(text: unknown): string {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[\s.!?,;:'"()[\]{}-]+/g, " ")
    .trim();
}

export function isWhatsAppStopKeyword(text: unknown): boolean {
  return STOP_KEYWORDS.includes(normalizeWhatsAppKeyword(text));
}

export function isWhatsAppStartKeyword(text: unknown): boolean {
  return START_KEYWORDS.includes(normalizeWhatsAppKeyword(text));
}

export function isWhatsAppMarketingStopKeyword(text: unknown): boolean {
  return MARKETING_STOP_KEYWORDS.includes(normalizeWhatsAppKeyword(text));
}

export function isWhatsAppConsentControlMessage(text: unknown): boolean {
  const keyword = normalizeWhatsAppKeyword(text);
  return (
    STOP_KEYWORDS.includes(keyword) ||
    START_KEYWORDS.includes(keyword) ||
    MARKETING_STOP_KEYWORDS.includes(keyword)
  );
}

/** Parse Meta's `TIER_250`, `TIER_1K`, `TIER_10K`, `TIER_100K` values. */
export function parseMessagingLimitTier(tier?: string | null): number | null {
  const match = String(tier || "")
    .trim()
    .toUpperCase()
    .match(/^TIER_(\d+)(K)?$/);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base) || base <= 0) return null;
  return match[2] ? base * 1000 : base;
}

/**
 * How many recipients a new campaign can safely queue right now. Meta limits
 * unique recipients messaged outside the customer service window in a moving
 * 24-hour period at the portfolio level. We cannot see other numbers in the
 * portfolio, so this is deliberately conservative and is labelled as such in
 * the API response.
 */
export async function getCampaignQueueCapacity(businessId: string): Promise<{
  messagingLimitTier: string | null;
  messagingLimit: number | null;
  usedLast24h: number;
  remainingLast24h: number | null;
  batchLimit: number;
  queueCapacity: number;
}> {
  const connection = await prisma.whatsAppConnection.findUnique({
    where: { businessId },
    select: { messagingLimitTier: true },
  });
  const messagingLimit = parseMessagingLimitTier(connection?.messagingLimitTier);
  const now = Date.now();
  const since = new Date(now - SERVICE_WINDOW_MS);
  const through = new Date(now + SERVICE_WINDOW_MS);
  const [recent, pending] = await Promise.all([
    prisma.whatsAppMessage.findMany({
      where: {
        businessId,
        direction: "OUTBOUND",
        messageType: "TEMPLATE",
        status: { in: ["SENT", "DELIVERED", "READ"] },
        contactId: { not: null },
        createdAt: { gte: since },
      },
      distinct: ["contactId"],
      select: { contactId: true },
      take: 100000,
    }),
    // Queued campaigns have not created message rows yet. Count their
    // recipients too, otherwise two back-to-back campaigns can both queue
    // past Meta's 24-hour unique-recipient limit.
    prisma.whatsAppAutomation.findMany({
      where: {
        businessId,
        status: { in: ["SCHEDULED", "PROCESSING", "RETRYING"] },
        scheduledAt: { lte: through },
      },
      distinct: ["contactId"],
      select: { contactId: true },
      take: 100000,
    }),
  ]);
  const usedContacts = new Set<string>();
  for (const row of recent) if (row.contactId) usedContacts.add(row.contactId);
  for (const row of pending) if (row.contactId) usedContacts.add(row.contactId);
  const usedLast24h = usedContacts.size;
  const remainingLast24h =
    messagingLimit == null ? null : Math.max(0, messagingLimit - usedLast24h);
  const queueCapacity =
    remainingLast24h == null
      ? CAMPAIGN_BATCH_LIMIT
      : Math.min(CAMPAIGN_BATCH_LIMIT, remainingLast24h);

  return {
    messagingLimitTier: connection?.messagingLimitTier || null,
    messagingLimit,
    usedLast24h,
    remainingLast24h,
    batchLimit: CAMPAIGN_BATCH_LIMIT,
    queueCapacity,
  };
}

const META_PAYMENT_ERROR_MESSAGE =
  "Meta payment issue: add or top up your payment method in Meta Billing to resume WhatsApp messages (error 131042).";

function isPaymentEligibilityError(err: any): boolean {
  return (
    String(err?.code ?? "") === "131042" ||
    String(err?.metaCode ?? "") === "131042" ||
    String(err?.subcode ?? "") === "131042" ||
    /\b131042\b/.test(String(err?.message ?? ""))
  );
}

function isPaymentErrorText(value?: string | null): boolean {
  return /\b131042\b|payment eligibility|payment method/i.test(String(value ?? ""));
}

const USE_CASES = [
  "REVIEW_REQUEST",
  "PAYMENT_REMINDER",
  "OFFER",
  "FEEDBACK",
  "OWNER_REPORT",
  "CUSTOM",
] as const;

export type WhatsAppUseCase = (typeof USE_CASES)[number];

/**
 * Only events that are actually emitted by the application belong here.
 * Appointment, prescription and order events are not wired to this system yet;
 * exposing them would create rules that never run.
 */
export const AUTOMATION_TRIGGERS = ["FEEDBACK_RECEIVED", "OPT_IN_RECEIVED"] as const;
export type WhatsAppAutomationTrigger = (typeof AUTOMATION_TRIGGERS)[number];

/**
 * Tokens that can be derived from real data. Never add a token here unless the
 * caller always supplies a real value — placeholder order IDs, ₹0 amounts and
 * review links masquerading as PDFs have caused customer-visible false data.
 */
export const AUTOMATION_TOKENS = [
  "CUSTOMER_NAME",
  "BUSINESS_NAME",
  "REVIEW_URL",
  "RATING",
  "DATE",
] as const;

export type WhatsAppVariableMapping = { type: "TOKEN" | "TEXT"; value: string };

type AutomationContext = {
  customerName?: string | null;
  rating?: number | null;
  feedbackId?: string | null;
};

export const WHATSAPP_PRICING = {
  india: {
    currency: "INR",
    effectiveFrom: "2026-10-01",
    verifiedOn: "2026-12-05",
    freeServiceMessagesPerMonth: 1000,
    perDeliveredMessage: {
      MARKETING: 0.8631,
      UTILITY: 0.1150,
      AUTHENTICATION: 0.1150,
      SERVICE: 0.1150,
      AUTHENTICATION_INTERNATIONAL: 2.4971,
    },
    source: "https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/",
  },
  unitedStates: {
    currency: "USD",
    effectiveFrom: "2026-10-01",
    verifiedOn: "2026-12-05",
    freeServiceMessagesPerMonth: 1000,
    perDeliveredMessage: {
      MARKETING: 0.025,
      UTILITY: 0.0034,
      AUTHENTICATION: 0.0034,
      SERVICE: 0.0034,
      AUTHENTICATION_INTERNATIONAL: 0.0304,
    },
    source: "https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/",
  },
  other: {
    currency: null,
    effectiveFrom: null,
    verifiedOn: null,
    freeServiceMessagesPerMonth: 1000,
    perDeliveredMessage: {} as Record<string, number>,
    source: "https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/",
  },
} as const;

export type WhatsAppPricingProfile = (typeof WHATSAPP_PRICING)[keyof typeof WHATSAPP_PRICING];

/**
 * Meta prices by recipient country, but we do not store each recipient's
 * country. The estimate therefore uses the business's country as a planning
 * proxy; the API response says international recipients can cost more.
 */
export function getWhatsAppPricing(country?: string | null): WhatsAppPricingProfile {
  return String(country || "").toUpperCase() === "IN"
    ? WHATSAPP_PRICING.india
    : String(country || "").toUpperCase() === "US"
      ? WHATSAPP_PRICING.unitedStates
      : WHATSAPP_PRICING.other;
}

/**
 * Meta charges per delivered message. A queued send is therefore only a
 * planning estimate based on the business country's published rate. Taxes,
 * volume tiers, recipient-country pricing and free-entry-point windows live in
 * Meta Billing Hub and are never added by BEYONDVYU.
 */
export function estimateDeliveredMessageCost(input: {
  country?: string | null;
  category: string;
  recipientCount: number;
}): {
  currency: string | null;
  ratePerDeliveredMessage: number | null;
  estimatedMaximum: number | null;
  billableRecipientCount: number;
} {
  const pricing = getWhatsAppPricing(input.country);
  const category = String(input.category || "").toUpperCase();
  const rate = (pricing.perDeliveredMessage as Record<string, number>)[category];
  const count = Math.max(0, Math.min(1_000_000, Math.floor(input.recipientCount || 0)));
  return {
    currency: pricing.currency,
    ratePerDeliveredMessage: typeof rate === "number" ? rate : null,
    estimatedMaximum:
      typeof rate === "number" ? Number((rate * count).toFixed(4)) : null,
    billableRecipientCount: count,
  };
}

function serializeConnection(connection: any) {
  if (!connection) return null;
  return {
    id: connection.id,
    businessId: connection.businessId,
    wabaId: connection.wabaId,
    phoneNumberId: connection.phoneNumberId,
    businessPortfolioId: connection.businessPortfolioId,
    displayPhoneNumber: connection.displayPhoneNumber,
    verifiedName: connection.verifiedName,
    status: connection.status,
    tokenExpiresAt: connection.tokenExpiresAt,
    webhookSubscribed: connection.webhookSubscribed,
    numberRegistered: connection.numberRegistered,
    paymentMethodConfirmedAt: connection.paymentMethodConfirmedAt,
    qualityRating: connection.qualityRating,
    messagingLimitTier: connection.messagingLimitTier,
    messagingLimit: parseMessagingLimitTier(connection.messagingLimitTier),
    lastSyncedAt: connection.lastSyncedAt,
    lastError: connection.lastError,
    connectedAt: connection.connectedAt,
  };
}

export function getConnectionToken(connection: {
  accessTokenCiphertext: string;
  accessTokenIv: string;
  accessTokenTag: string;
}): string {
  return decrypt({
    encrypted: connection.accessTokenCiphertext,
    iv: connection.accessTokenIv,
    tag: connection.accessTokenTag,
  });
}

export async function getBusinessConnection(businessId: string) {
  return prisma.whatsAppConnection.findUnique({ where: { businessId } });
}

async function requireBusinessConnection(businessId: string) {
  const connection = await getBusinessConnection(businessId);
  if (!connection) {
    throw new WhatsAppServiceError(
      "This business has not connected a WhatsApp Business number yet.",
      409,
      "WHATSAPP_NOT_CONNECTED",
    );
  }
  return { connection, token: getConnectionToken(connection) };
}

function digitsOnly(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

function assertMetaId(value: string, label: string): string {
  const id = String(value || "").trim();
  if (!/^\d{5,}$/.test(id)) {
    throw new WhatsAppServiceError(`Invalid ${label} returned by Meta.`, 400, "INVALID_META_ID");
  }
  return id;
}

export async function connectBusinessWhatsApp(input: {
  businessId: string;
  code: string;
  wabaId: string;
  phoneNumberId?: string | null;
  businessPortfolioId?: string | null;
  coexistence?: boolean;
}): Promise<{ connection: ReturnType<typeof serializeConnection>; warnings: string[] }> {
  const wabaId = assertMetaId(input.wabaId, "WhatsApp Business Account ID");
  const businessPortfolioId = input.businessPortfolioId
    ? assertMetaId(input.businessPortfolioId, "business portfolio ID")
    : null;

  const exchanged = await exchangeEmbeddedSignupCode(input.code);
  const token = exchanged.accessToken;

  // Coexistence can return only the Messaging account ID. In that case resolve
  // the number from the WABA instead of forcing the owner to type it.
  let phoneNumberId = input.phoneNumberId
    ? assertMetaId(input.phoneNumberId, "phone number ID")
    : null;
  if (!phoneNumberId) {
    const numbers = await listWabaPhoneNumbers(wabaId, token);
    const first =
      numbers.find((number) => number.id && number.is_on_biz_app) ||
      numbers.find((number) => number.id);
    if (!first?.id) {
      throw new WhatsAppServiceError(
        "Meta did not return a WhatsApp business phone number for this account. Reconnect and choose a number.",
        409,
        "PHONE_NUMBER_MISSING",
      );
    }
    phoneNumberId = String(first.id);
  }

  const [phone, waba, messagingLimitTier] = await Promise.all([
    getBusinessPhoneNumber(phoneNumberId, token),
    getWaba(wabaId, token).catch(() => null),
    getMessagingLimit(phoneNumberId, token),
  ]);

  // A coexistence number is already registered for Cloud API by Meta. We must
  // not ask for a PIN or call the register endpoint for it.
  const isCoexistence = Boolean(phone.is_on_biz_app) || Boolean(input.coexistence);

  const warnings: string[] = [];
  let webhookSubscribed = false;
  try {
    await subscribeAppToWaba(wabaId, token);
    webhookSubscribed = true;
  } catch (err: any) {
    warnings.push(
      `Connected, but webhook subscription failed: ${err?.message || "unknown error"}. Retry Sync after checking the Meta app webhook.`,
    );
  }

  if (isCoexistence && webhookSubscribed) {
    try {
      // Imports the owner's existing WhatsApp Business app contacts as UNKNOWN
      // consent so they do not have to type numbers one by one. Messaging still
      // requires each contact to opt in.
      await syncSmbAppContacts(phoneNumberId, token);
    } catch (err: any) {
      warnings.push(
        `Number connected, but existing WhatsApp Business contacts could not be synced yet: ${err?.message || "unknown error"}. You can still collect opt-ins with the sign-up link.`,
      );
    }
  }

  const secret = encrypt(token);
  const tokenExpiresAt = exchanged.expiresIn
    ? new Date(Date.now() + exchanged.expiresIn * 1000)
    : null;
  const connectionStatus =
    !phone.status || phone.status === "CONNECTED" ? "CONNECTED" : "NEEDS_ATTENTION";

  const existingForPhone = await prisma.whatsAppConnection.findUnique({
    where: { phoneNumberId },
    select: { businessId: true },
  });
  if (existingForPhone && existingForPhone.businessId !== input.businessId) {
    throw new WhatsAppServiceError(
      "This WhatsApp business number is already connected to another business in BEYONDVYU.",
      409,
      "PHONE_ALREADY_CONNECTED",
    );
  }

  const connection = await prisma.whatsAppConnection.upsert({
    where: { businessId: input.businessId },
    create: {
      businessId: input.businessId,
      wabaId,
      phoneNumberId,
      businessPortfolioId,
      displayPhoneNumber: phone.display_phone_number || null,
      verifiedName: phone.verified_name || null,
      status: connectionStatus,
      accessTokenCiphertext: secret.encrypted,
      accessTokenIv: secret.iv,
      accessTokenTag: secret.tag,
      tokenExpiresAt,
      webhookSubscribed,
      numberRegistered: isCoexistence,
      qualityRating: phone.quality_rating || null,
      messagingLimitTier: messagingLimitTier || null,
      lastSyncedAt: new Date(),
      lastError: warnings.length ? warnings.join(" ") : null,
    },
    update: {
      wabaId,
      phoneNumberId,
      businessPortfolioId,
      displayPhoneNumber: phone.display_phone_number || null,
      verifiedName: phone.verified_name || null,
      status: connectionStatus,
      accessTokenCiphertext: secret.encrypted,
      accessTokenIv: secret.iv,
      accessTokenTag: secret.tag,
      tokenExpiresAt,
      webhookSubscribed,
      numberRegistered: isCoexistence,
      qualityRating: phone.quality_rating || null,
      messagingLimitTier: messagingLimitTier || null,
      lastSyncedAt: new Date(),
      lastError: warnings.length ? warnings.join(" ") : null,
    },
  });

  // Pull templates immediately so the owner can see approval status.
  try {
    await syncBusinessTemplates(input.businessId);
  } catch (err: any) {
    warnings.push(`Templates could not be synced yet: ${err?.message || "unknown error"}`);
  }

  return { connection: serializeConnection(connection), warnings };
}

export async function syncBusinessConnection(businessId: string): Promise<{
  connection: ReturnType<typeof serializeConnection>;
  templateCount: number;
  warnings: string[];
}> {
  const { connection, token } = await requireBusinessConnection(businessId);
  const warnings: string[] = [];

  const [phone, waba, messagingLimitTier] = await Promise.all([
    getBusinessPhoneNumber(connection.phoneNumberId, token),
    getWaba(connection.wabaId, token).catch(() => null),
    getMessagingLimit(connection.phoneNumberId, token),
  ]);

  const connectionStatus =
    !phone.status || phone.status === "CONNECTED" ? "CONNECTED" : "NEEDS_ATTENTION";

  const updated = await prisma.whatsAppConnection.update({
    where: { id: connection.id },
    data: {
      displayPhoneNumber: phone.display_phone_number || connection.displayPhoneNumber,
      verifiedName: phone.verified_name || connection.verifiedName,
      qualityRating: phone.quality_rating || connection.qualityRating,
      messagingLimitTier: messagingLimitTier || connection.messagingLimitTier,
      status: connectionStatus,
      lastSyncedAt: new Date(),
      lastError: null,
    },
  });

  let templateCount = 0;
  try {
    const result = await syncBusinessTemplates(businessId);
    templateCount = result.synced;
  } catch (err: any) {
    warnings.push(err?.message || "Template sync failed");
  }

  if (waba?.currency) {
    warnings.push(`Meta billing currency for this account: ${waba.currency}.`);
  }

  return {
    connection: serializeConnection(updated),
    templateCount,
    warnings,
  };
}

export async function registerConnectedPhoneNumber(
  businessId: string,
  pin: string,
): Promise<{ numberRegistered: boolean }> {
  if (!/^\d{6}$/.test(pin)) {
    throw new WhatsAppServiceError(
      "Enter the 6-digit two-step verification PIN for this WhatsApp number.",
      400,
      "INVALID_PIN",
    );
  }

  const { connection, token } = await requireBusinessConnection(businessId);

  try {
    await registerBusinessPhoneNumber(connection.phoneNumberId, token, pin);
  } catch (err: any) {
    const message = String(err?.message || "").toLowerCase();
    if (message.includes("already registered") || message.includes("already been registered")) {
      await prisma.whatsAppConnection.update({
        where: { id: connection.id },
        data: { numberRegistered: true, lastError: null },
      });
      return { numberRegistered: true };
    }
    throw new WhatsAppServiceError(
      `Meta could not register this number: ${err?.message || "unknown error"}`,
      502,
      "REGISTER_FAILED",
    );
  }

  await prisma.whatsAppConnection.update({
    where: { id: connection.id },
    data: { numberRegistered: true, lastError: null },
  });
  return { numberRegistered: true };
}

export async function confirmPaymentMethod(businessId: string): Promise<void> {
  await prisma.whatsAppConnection.update({
    where: { businessId },
    data: {
      paymentMethodConfirmedAt: new Date(),
      lastError: null,
    },
  });
}

/* -------------------------------------------------------------------------- */
/* Templates                                                                  */
/* -------------------------------------------------------------------------- */

export function countPlaceholders(text: string): { count: number; error?: string } {
  const matches = [...String(text || "").matchAll(/\{\{\s*(\d+)\s*\}\}/g)];
  if (matches.length === 0) return { count: 0 };

  const numbers = matches.map((m) => Number(m[1])).sort((a, b) => a - b);
  const unique = [...new Set(numbers)];
  for (let i = 0; i < unique.length; i++) {
    if (unique[i] !== i + 1) {
      return {
        count: unique.length,
        error: "Template variables must be numbered continuously starting at {{1}} (for example {{1}}, {{2}}).",
      };
    }
  }
  return { count: unique.length };
}

export function validateTemplatePolicy(input: {
  category: string;
  useCase?: string | null;
  bodyText: string;
}): void {
  const category = String(input.category || "").toUpperCase();
  const useCase = String(input.useCase || "CUSTOM").toUpperCase();

  if (!["MARKETING", "UTILITY", "AUTHENTICATION"].includes(category)) {
    throw new WhatsAppServiceError("Choose a valid Meta template category.", 400, "INVALID_CATEGORY");
  }

  if (useCase === "OFFER" && category !== "MARKETING") {
    throw new WhatsAppServiceError(
      "Offers and promotions must use the Marketing category. Meta rejects promotional content submitted as Utility.",
      400,
      "CATEGORY_MISMATCH",
    );
  }
  if (["PAYMENT_REMINDER", "OWNER_REPORT"].includes(useCase) && category !== "UTILITY") {
    throw new WhatsAppServiceError(
      "Payment reminders and owner reports must use the Utility category and must be non-promotional.",
      400,
      "CATEGORY_MISMATCH",
    );
  }
  if (useCase === "AUTHENTICATION" && category !== "AUTHENTICATION") {
    throw new WhatsAppServiceError(
      "Authentication templates must use the Authentication category.",
      400,
      "CATEGORY_MISMATCH",
    );
  }

  // Meta may reclassify a generic review ask or survey as Marketing. Rather than
  // pretending every review request is a Utility message, allow either category
  // and let the business pay the correct rate. Marketing sends still require
  // separate marketing opt-in at send time.
  if (useCase === "REVIEW_REQUEST") {
    const incentivePattern =
      /\b(discount|coupon|voucher|cashback|incentive|reward|gift|freebie|five[\s-]?star|5[\s-]?star|positive review|only if you had a good experience)\b/i;
    if (incentivePattern.test(input.bodyText)) {
      throw new WhatsAppServiceError(
        "Review-request templates cannot offer incentives or ask only for positive reviews. Google and Meta policies prohibit gating or rewarding reviews.",
        400,
        "REVIEW_POLICY_VIOLATION",
      );
    }
  }

  if (category === "UTILITY" && ["REVIEW_REQUEST", "FEEDBACK"].includes(useCase)) {
    if (countPlaceholders(input.bodyText).count === 0) {
      throw new WhatsAppServiceError(
        "A Utility review or feedback template must reference the specific visit, order, or request with at least one variable. Otherwise Meta may treat it as Marketing.",
        400,
        "CATEGORY_MISMATCH",
      );
    }
  }
}

function assertNoEdgePlaceholders(text: string, label: string): void {
  const trimmed = text.trim();
  if (/^\{\{\s*\d+\s*\}\}/.test(trimmed) || /\{\{\s*\d+\s*\}\}$/.test(trimmed)) {
    throw new WhatsAppServiceError(
      `${label} cannot start or end with a variable. Add fixed text before the first variable and after the last one. Meta rejects this with error 2388299.`,
      400,
      "INVALID_TEMPLATE",
    );
  }
}

export function buildTemplateComponents(input: {
  headerText?: string | null;
  bodyText: string;
  footerText?: string | null;
  bodyExamples?: string[];
  headerExample?: string;
  headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT";
}): {
  components: unknown[];
  parameterCount: number;
  headerParameterCount: number;
} {
  const bodyText = String(input.bodyText || "").trim();
  if (!bodyText) {
    throw new WhatsAppServiceError("Template body text is required.", 400, "INVALID_TEMPLATE");
  }
  assertNoEdgePlaceholders(bodyText, "Template body");
  if (bodyText.length > 1024) {
    throw new WhatsAppServiceError("Template body text must be 1024 characters or fewer.", 400, "INVALID_TEMPLATE");
  }

  const body = countPlaceholders(bodyText);
  if (body.error) throw new WhatsAppServiceError(body.error, 400, "INVALID_TEMPLATE");

  const headerFormat = input.headerFormat || "TEXT";
  const headerText = String(input.headerText || "").trim();
  if (headerFormat === "TEXT" && headerText.length > 60) {
    throw new WhatsAppServiceError("Template header must be 60 characters or fewer.", 400, "INVALID_TEMPLATE");
  }
  const header = headerFormat === "TEXT" ? countPlaceholders(headerText) : { count: 0, error: null };
  if (header.error) throw new WhatsAppServiceError(header.error, 400, "INVALID_TEMPLATE");
  if (header.count > 1) {
    throw new WhatsAppServiceError("A text header supports only one variable.", 400, "INVALID_TEMPLATE");
  }

  const footerText = String(input.footerText || "").trim();
  if (footerText.length > 60) {
    throw new WhatsAppServiceError("Template footer must be 60 characters or fewer.", 400, "INVALID_TEMPLATE");
  }

  const bodyExamples = (input.bodyExamples || []).map((v) => String(v || "").trim()).filter(Boolean);
  if (body.count > 0 && bodyExamples.length < body.count) {
    throw new WhatsAppServiceError(
      `Provide ${body.count} example value(s) for the body variables. Meta requires examples before it will review the template.`,
      400,
      "MISSING_EXAMPLES",
    );
  }

  const components: unknown[] = [];
  if (headerFormat === "DOCUMENT") {
    components.push({
      type: "HEADER",
      format: "DOCUMENT",
    });
  } else if (headerFormat === "IMAGE") {
    components.push({
      type: "HEADER",
      format: "IMAGE",
    });
  } else if (headerText) {
    components.push({
      type: "HEADER",
      format: "TEXT",
      text: headerText,
      ...(header.count > 0
        ? { example: { header_text: [String(input.headerExample || "Example")] } }
        : {}),
    });
  }

  components.push({
    type: "BODY",
    text: bodyText,
    ...(body.count > 0 ? { example: { body_text: [bodyExamples.slice(0, body.count)] } } : {}),
  });

  if (footerText) {
    components.push({ type: "FOOTER", text: footerText });
  }

  return {
    components,
    parameterCount: body.count,
    headerParameterCount: header.count,
  };
}

function getMetaComponent(components: unknown[] | undefined, type: string): any {
  if (!Array.isArray(components)) return null;
  return components.find((c: any) => String(c?.type || "").toUpperCase() === type) || null;
}

export function templateHeaderFormat(components: unknown[] | undefined): string | null {
  const header = getMetaComponent(components, "HEADER");
  return header?.format ? String(header.format).toUpperCase() : null;
}

export function templateHasCarousel(components: unknown[] | undefined): boolean {
  return Boolean(getMetaComponent(components, "CAROUSEL"));
}

/**
 * Meta requires a real sample media handle (from its Resumable Upload API)
 * when a template with an IMAGE or DOCUMENT header is created or edited.
 * The app only has the normal Media API upload, so creating those templates
 * in-app would always fail with an opaque Meta error. Until sample-handle
 * upload is implemented, direct owners to WhatsApp Manager and sync back.
 */
function assertMediaHeaderIsNotManagedInApp(headerFormat: string | null | undefined): void {
  if (headerFormat === "IMAGE" || headerFormat === "DOCUMENT") {
    throw new WhatsAppServiceError(
      "Meta requires a sample image/PDF when a media-header template is created or edited. Create or edit this template in WhatsApp Manager, then click Sync Status here. In-app media template management is not enabled yet.",
      409,
      "MEDIA_TEMPLATE_MANAGER_ONLY",
    );
  }
}

function inferUseCaseFromName(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes("review")) return "REVIEW_REQUEST";
  if (n.includes("payment") || n.includes("reminder")) return "PAYMENT_REMINDER";
  if (n.includes("offer") || n.includes("promo")) return "OFFER";
  if (n.includes("feedback")) return "FEEDBACK";
  if (n.includes("owner") || n.includes("digest") || n.includes("report")) return "OWNER_REPORT";
  return null;
}

export async function syncBusinessTemplates(businessId: string): Promise<{ synced: number }> {
  const { connection, token } = await requireBusinessConnection(businessId);
  const remote = await listMessageTemplates(connection.wabaId, token);

  let synced = 0;
  for (const template of remote) {
    if (!template?.id || !template?.name || !template?.language) continue;

    const byMeta = await prisma.whatsAppTemplate.findUnique({
      where: { metaTemplateId: template.id },
    });
    if (byMeta && byMeta.businessId !== businessId) continue;

    const existing =
      byMeta ||
      (await prisma.whatsAppTemplate.findFirst({
        where: {
          businessId,
          name: template.name,
          language: template.language,
        },
      }));

    const components = Array.isArray(template.components) ? template.components : [];
    const bodyComponent = getMetaComponent(components, "BODY");
    const headerComponent = getMetaComponent(components, "HEADER");
    const footerComponent = getMetaComponent(components, "FOOTER");
    const bodyText = typeof bodyComponent?.text === "string" ? bodyComponent.text : null;
    const headerText =
      String(headerComponent?.format || "").toUpperCase() === "TEXT" &&
      typeof headerComponent?.text === "string"
        ? headerComponent.text
        : null;
    const footerText = typeof footerComponent?.text === "string" ? footerComponent.text : null;

    const bodyCount = bodyText ? countPlaceholders(bodyText).count : 0;
    const headerCount = headerText ? countPlaceholders(headerText).count : 0;

    const data = {
      metaTemplateId: template.id,
      name: template.name,
      language: template.language,
      category: String(template.category || "MARKETING").toUpperCase(),
      status: String(template.status || "PENDING").toUpperCase(),
      useCase: existing?.useCase ?? inferUseCaseFromName(template.name),
      headerText,
      bodyText,
      footerText,
      parameterFormat: "POSITIONAL",
      parameterCount: bodyCount,
      headerParameterCount: headerCount,
      components: components as any,
      rejectedReason: template.rejected_reason || null,
      qualityScore: (template.quality_score as any) ?? null,
      lastSyncedAt: new Date(),
    };

    if (existing) {
      await prisma.whatsAppTemplate.update({ where: { id: existing.id }, data });
    } else {
      await prisma.whatsAppTemplate.create({ data: { businessId, ...data } });
    }
    synced++;
  }

  // Deactivate any template in the database that is no longer on Meta for this WABA
  const remoteMetaIds = remote.map((t) => String(t.id)).filter(Boolean);
  if (remoteMetaIds.length > 0) {
    await prisma.whatsAppTemplate.updateMany({
      where: {
        businessId,
        metaTemplateId: { notIn: remoteMetaIds },
        status: { not: "DISABLED" },
      },
      data: {
        status: "DISABLED",
      },
    });
  }

  return { synced };
}

export async function createBusinessTemplate(
  businessId: string,
  input: {
    name: string;
    language?: string;
    category: string;
    useCase?: string;
    headerText?: string;
    headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT";
    bodyText: string;
    footerText?: string;
    bodyExamples?: string[];
    headerExample?: string;
  },
) {
  const { connection, token } = await requireBusinessConnection(businessId);

  const name = String(input.name || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{1,512}$/.test(name)) {
    throw new WhatsAppServiceError(
      "Template name must use lowercase letters, numbers, and underscores only.",
      400,
      "INVALID_TEMPLATE_NAME",
    );
  }
  const language = String(input.language || "en").trim() || "en";
  const category = String(input.category || "").toUpperCase();
  const useCase = String(input.useCase || "CUSTOM").toUpperCase();
  if (!USE_CASES.includes(useCase as WhatsAppUseCase)) {
    throw new WhatsAppServiceError("Choose a valid template purpose.", 400, "INVALID_USE_CASE");
  }

  assertMediaHeaderIsNotManagedInApp(input.headerFormat);
  validateTemplatePolicy({ category, useCase, bodyText: input.bodyText });
  const built = buildTemplateComponents(input);

  let created: { id: string; status: string; category?: string };
  try {
    created = await createMessageTemplate(connection.wabaId, token, {
      name,
      language,
      category,
      parameter_format: "POSITIONAL",
      components: built.components,
    });
  } catch (err: any) {
    const metaDetail = [
      err?.code != null ? `code ${err.code}` : null,
      err?.subcode != null ? `subcode ${err.subcode}` : null,
      err?.fbtraceId ? `trace ${err.fbtraceId}` : null,
    ]
      .filter(Boolean)
      .join(", ");
    throw new WhatsAppServiceError(
      `Meta rejected the template request: ${err?.message || "unknown error"}${
        metaDetail ? ` (${metaDetail})` : ""
      }`,
      502,
      "TEMPLATE_CREATE_FAILED",
    );
  }

  const savedHeaderText =
    input.headerFormat === "DOCUMENT"
      ? (input.headerText?.trim() || "[Document PDF Header]")
      : input.headerFormat === "IMAGE"
      ? (input.headerText?.trim() || "[Image Header]")
      : (input.headerText?.trim() || null);

  const template = await prisma.whatsAppTemplate.create({
    data: {
      businessId,
      metaTemplateId: created.id,
      name,
      language,
      category,
      status: String(created.status || "PENDING").toUpperCase(),
      useCase,
      headerText: savedHeaderText,
      bodyText: input.bodyText.trim(),
      footerText: input.footerText?.trim() || null,
      parameterFormat: "POSITIONAL",
      parameterCount: built.parameterCount,
      headerParameterCount: built.headerParameterCount,
      components: built.components as any,
      lastSyncedAt: new Date(),
    },
  });

  return template;
}

export async function updateBusinessTemplate(
  businessId: string,
  templateId: string,
  input: {
    category?: string;
    useCase?: string;
    headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT";
    headerText?: string;
    bodyText: string;
    footerText?: string;
    bodyExamples?: string[];
    headerExample?: string;
  },
) {
  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: templateId, businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");
  if (!template.metaTemplateId) {
    throw new WhatsAppServiceError(
      "This template has not been submitted to Meta yet.",
      409,
      "TEMPLATE_NOT_SUBMITTED",
    );
  }
  if (!["APPROVED", "REJECTED", "PAUSED"].includes(template.status)) {
    throw new WhatsAppServiceError(
      "Meta only allows edits to approved, rejected, or paused templates. Sync the template status first.",
      409,
      "TEMPLATE_NOT_EDITABLE",
    );
  }

  const category = String(input.category || template.category).toUpperCase();
  if (template.status === "APPROVED" && category !== template.category) {
    throw new WhatsAppServiceError(
      "Meta does not allow the category of an approved template to be changed. Create a new template instead.",
      400,
      "CATEGORY_CHANGE_NOT_ALLOWED",
    );
  }
  const useCase = String(input.useCase || template.useCase || "CUSTOM").toUpperCase();
  if (!USE_CASES.includes(useCase as WhatsAppUseCase)) {
    throw new WhatsAppServiceError("Choose a valid template purpose.", 400, "INVALID_USE_CASE");
  }

  // Preserve the existing Meta header type when the edit payload omits it.
  // Otherwise a media template would silently be rebuilt as a text template.
  const existingHeaderFormat = templateHeaderFormat(template.components as unknown[]);
  const headerFormat =
    input.headerFormat ||
    (existingHeaderFormat === "IMAGE" || existingHeaderFormat === "DOCUMENT" || existingHeaderFormat === "TEXT"
      ? (existingHeaderFormat as "TEXT" | "IMAGE" | "DOCUMENT")
      : undefined);
  assertMediaHeaderIsNotManagedInApp(headerFormat);

  validateTemplatePolicy({ category, useCase, bodyText: input.bodyText });
  const built = buildTemplateComponents({ ...input, headerFormat });
  const { token } = await requireBusinessConnection(businessId);

  try {
    await updateMessageTemplate(template.metaTemplateId, token, {
      ...(template.status === "APPROVED" ? {} : { category }),
      parameter_format: "POSITIONAL",
      components: built.components,
    });
  } catch (err: any) {
    const metaDetail = [
      err?.code != null ? `code ${err.code}` : null,
      err?.subcode != null ? `subcode ${err.subcode}` : null,
      err?.fbtraceId ? `trace ${err.fbtraceId}` : null,
    ]
      .filter(Boolean)
      .join(", ");
    throw new WhatsAppServiceError(
      `Meta rejected the template edit: ${err?.message || "unknown error"}${
        metaDetail ? ` (${metaDetail})` : ""
      }`,
      502,
      "TEMPLATE_UPDATE_FAILED",
    );
  }

  // Re-review is asynchronous. Treat the template as pending so a stale
  // APPROVED row cannot be used to send content Meta has not re-approved.
  return prisma.whatsAppTemplate.update({
    where: { id: template.id },
    data: {
      category,
      useCase,
      headerText: input.headerText?.trim() || null,
      bodyText: input.bodyText.trim(),
      footerText: input.footerText?.trim() || null,
      parameterFormat: "POSITIONAL",
      parameterCount: built.parameterCount,
      headerParameterCount: built.headerParameterCount,
      components: built.components as any,
      status: "PENDING",
      rejectedReason: null,
      lastSyncedAt: new Date(),
    },
  });
}

/* -------------------------------------------------------------------------- */
/* Contacts and consent                                                       */
/* -------------------------------------------------------------------------- */

async function businessDefaultCountry(businessId: string): Promise<CountryCode> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { country: true },
  });
  return toCountryCode(business?.country) ?? "IN";
}

export function normalizeWhatsAppPhone(raw: string, country: CountryCode): string {
  const normalized = normalizePhoneNumber(raw, country);
  if (!normalized.isValid) {
    throw new WhatsAppServiceError("Enter a valid mobile number with country code.", 400, "INVALID_PHONE");
  }
  return normalized.digits;
}

/**
 * Tags are owner labels, never a consent substitute. Keep them short and
 * deterministic so broadcast segments cannot be silently widened by casing.
 */
export function normalizeContactTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of value.slice(0, 30)) {
    const tag = String(raw ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 32);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= 10) break;
  }
  return result;
}

export async function updateContactTags(
  businessId: string,
  contactId: string,
  tags: unknown,
) {
  const contact = await prisma.whatsAppContact.findFirst({
    where: { id: contactId, businessId },
    select: { id: true },
  });
  if (!contact) throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");
  return prisma.whatsAppContact.update({
    where: { id: contact.id },
    data: { tags: normalizeContactTags(tags) },
  });
}

export async function upsertContactWithConsent(input: {
  businessId: string;
  phone: string;
  name?: string | null;
  source?: string;
  note?: string | null;
  tags?: unknown;
  consentConfirmed: boolean;
  marketingConsent?: boolean;
  /** Only a customer-initiated opt-in (public form, START) may override STOP. */
  allowOptOutOverride?: boolean;
}) {
  if (!input.consentConfirmed) {
    throw new WhatsAppServiceError(
      "You must confirm that this customer gave permission to receive WhatsApp messages from this business.",
      400,
      "CONSENT_REQUIRED",
    );
  }

  const country = await businessDefaultCountry(input.businessId);
  const phone = normalizeWhatsAppPhone(input.phone, country);
  const now = new Date();
  const marketingConsent = input.marketingConsent === true;
  const tags = normalizeContactTags(input.tags);

  // An owner attestation or bulk import must never override a customer's STOP.
  // Let the customer opt back in themselves through the sign-up page or by
  // sending START, which is recorded as a customer-initiated consent event.
  if (!input.allowOptOutOverride) {
    const existing = await prisma.whatsAppContact.findUnique({
      where: { businessId_phone: { businessId: input.businessId, phone } },
      select: { consentStatus: true },
    });
    if (existing?.consentStatus === "OPTED_OUT") {
      throw new WhatsAppServiceError(
        "This customer previously opted out. Only the customer can opt back in via the sign-up link or by sending START.",
        409,
        "CONSENT_REQUIRED",
      );
    }
  }

  const contact = await prisma.whatsAppContact.upsert({
    where: { businessId_phone: { businessId: input.businessId, phone } },
    create: {
      businessId: input.businessId,
      phone,
      name: input.name?.trim() || null,
      consentStatus: "OPTED_IN",
      consentSource: input.source || "owner_attested",
      consentAt: now,
      marketingOptIn: marketingConsent,
      marketingOptInAt: marketingConsent ? now : null,
      tags,
    },
    update: {
      name: input.name?.trim() || undefined,
      consentStatus: "OPTED_IN",
      consentSource: input.source || "owner_attested",
      consentAt: now,
      optOutAt: null,
      ...(input.tags === undefined ? {} : { tags }),
      // Never infer marketing consent from a service opt-in. Only an explicit
      // marketing checkbox or Meta's user_preferences event turns it on.
      ...(marketingConsent
        ? { marketingOptIn: true, marketingOptInAt: now, marketingOptOut: false, marketingOptOutAt: null }
        : {}),
    },
  });

  await prisma.whatsAppConsentEvent.create({
    data: {
      businessId: input.businessId,
      contactId: contact.id,
      type: "OPT_IN",
      source: input.source || "owner_attested",
      note: input.note || "Customer confirmed WhatsApp opt-in",
    },
  });

  if (marketingConsent) {
    await prisma.whatsAppConsentEvent.create({
      data: {
        businessId: input.businessId,
        contactId: contact.id,
        type: "MARKETING_OPT_IN",
        source: input.source || "owner_attested",
        note: "Customer separately consented to offers and promotions",
      },
    });
  }

  return contact;
}

export async function bulkUpsertContactsWithConsent(input: {
  businessId: string;
  contacts: Array<{
    phone: string;
    name?: string | null;
    marketingConsent?: boolean;
    note?: string | null;
    tags?: unknown;
  }>;
  consentConfirmed: boolean;
  source?: string;
}) {
  if (!input.consentConfirmed) {
    throw new WhatsAppServiceError(
      "You must confirm that these customers gave permission to receive WhatsApp messages from this business.",
      400,
      "CONSENT_REQUIRED",
    );
  }
  let added = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const item of input.contacts) {
    try {
      if (!item.phone || item.phone.trim().length < 5) {
        skipped++;
        continue;
      }
      await upsertContactWithConsent({
        businessId: input.businessId,
        phone: item.phone,
        name: item.name || null,
        source: input.source || "bulk_import",
        note: item.note || "Imported in bulk by business owner",
        tags: item.tags,
        consentConfirmed: true,
        marketingConsent: item.marketingConsent ?? false,
      });
      added++;
    } catch (err: any) {
      skipped++;
      if (errors.length < 5) {
        errors.push(`${item.phone}: ${err?.message || "Invalid"}`);
      }
    }
  }

  return { added, skipped, total: input.contacts.length, errors };
}

export async function setContactOptOut(businessId: string, contactId: string, note?: string) {
  const contact = await prisma.whatsAppContact.findFirst({
    where: { id: contactId, businessId },
  });
  if (!contact) throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");

  const updated = await prisma.whatsAppContact.update({
    where: { id: contact.id },
    data: {
      consentStatus: "OPTED_OUT",
      optOutAt: new Date(),
      marketingOptIn: false,
      marketingOptOut: true,
      marketingOptOutAt: new Date(),
    },
  });
  await prisma.whatsAppConsentEvent.create({
    data: {
      businessId,
      contactId: contact.id,
      type: "OPT_OUT",
      source: "owner",
      note: note || "Opted out by business owner",
    },
  });
  return updated;
}

/* -------------------------------------------------------------------------- */
/* Sending                                                                    */
/* -------------------------------------------------------------------------- */

export function buildCarouselSendComponents(
  template: { parameterCount: number; components?: unknown },
  variables: string[],
  carouselMedia: Array<{
    mediaId?: string;
    mediaUrl?: string;
    mediaType?: "IMAGE" | "VIDEO";
  }>,
): unknown[] {
  const carousel = getMetaComponent(template.components as unknown[], "CAROUSEL");
  const cards = Array.isArray(carousel?.cards) ? carousel.cards : [];
  if (cards.length < 2 || cards.length > 10) {
    throw new WhatsAppServiceError(
      "This carousel template has an invalid card count. Meta carousels support 2 to 10 cards.",
      409,
      "INVALID_CAROUSEL_TEMPLATE",
    );
  }
  if (!Array.isArray(carouselMedia) || carouselMedia.length !== cards.length) {
    throw new WhatsAppServiceError(
      `This carousel has ${cards.length} cards. Provide exactly one image per card, in order.`,
      400,
      "CAROUSEL_MEDIA_COUNT_MISMATCH",
    );
  }

  const bodyVariables = (variables || []).map((v) => String(v ?? "").trim());
  const components: unknown[] = [];

  // The top-level body is the message text above the cards. Card bodies are
  // separate; this first slice only sends cards whose body has no variables.
  if (template.parameterCount > 0) {
    if (bodyVariables.length !== template.parameterCount) {
      throw new WhatsAppServiceError(
        `This carousel needs ${template.parameterCount} body variable value(s).`,
        400,
        "VARIABLE_COUNT_MISMATCH",
      );
    }
    if (bodyVariables.some((value) => !value)) {
      throw new WhatsAppServiceError(
        "Fill in every body variable value before sending.",
        400,
        "VARIABLE_COUNT_MISMATCH",
      );
    }
    components.push({
      type: "body",
      parameters: bodyVariables.map((text) => ({ type: "text", text })),
    });
  }

  const payloadCards = cards.map((card: any, cardIndex: number) => {
    const cardComponents = Array.isArray(card?.components) ? card.components : [];
    const header = getMetaComponent(cardComponents, "HEADER");
    const format = String(header?.format || "").toUpperCase();
    if (format === "VIDEO") {
      throw new WhatsAppServiceError(
        "Video carousel cards are not supported yet. Use an approved image carousel, or send it from WhatsApp Manager.",
        409,
        "CAROUSEL_VIDEO_NOT_SUPPORTED",
      );
    }
    if (format !== "IMAGE") {
      throw new WhatsAppServiceError(
        "This carousel card has no image header. Only image card carousels can be sent here.",
        409,
        "CAROUSEL_IMAGE_REQUIRED",
      );
    }

    const media = carouselMedia[cardIndex] || {};
    const mediaId = String(media.mediaId || "").trim();
    const mediaUrl = String(media.mediaUrl || "").trim();
    if (!mediaId && !mediaUrl) {
      throw new WhatsAppServiceError(
        `Upload an image for carousel card ${cardIndex + 1}.`,
        400,
        "MEDIA_REQUIRED",
      );
    }
    if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) {
      throw new WhatsAppServiceError(
        "Hosted carousel images must be public HTTPS URLs that Meta can download.",
        400,
        "INVALID_MEDIA_URL",
      );
    }
    if (media.mediaType && media.mediaType !== "IMAGE") {
      throw new WhatsAppServiceError(
        `Carousel card ${cardIndex + 1} needs an image, but a ${media.mediaType.toLowerCase()} was supplied.`,
        400,
        "MEDIA_TYPE_MISMATCH",
      );
    }

    const cardPayload: any[] = [
      {
        type: "header",
        parameters: [
          {
            type: "image",
            image: mediaId ? { id: mediaId } : { link: mediaUrl },
          },
        ],
      },
    ];

    const cardBody = getMetaComponent(cardComponents, "BODY");
    if (cardBody?.text && countPlaceholders(String(cardBody.text)).count > 0) {
      throw new WhatsAppServiceError(
        "Carousel cards with body variables are not supported yet. Use a card body without variables, or send it from WhatsApp Manager.",
        409,
        "CAROUSEL_CARD_VARIABLES_NOT_SUPPORTED",
      );
    }

    const buttonsComponent = getMetaComponent(cardComponents, "BUTTONS");
    const buttons = Array.isArray(buttonsComponent?.buttons) ? buttonsComponent.buttons : [];
    buttons.forEach((button: any, buttonIndex: number) => {
      const type = String(button?.type || "").toUpperCase();
      if (type === "QUICK_REPLY") {
        const payload = String(button?.payload || button?.text || `card_${cardIndex}_button_${buttonIndex}`)
          .trim()
          .slice(0, 256);
        cardPayload.push({
          type: "button",
          sub_type: "quick_reply",
          index: buttonIndex,
          parameters: [{ type: "payload", payload }],
        });
      } else if (type === "URL" && /\{\{\s*\d+\s*\}\}/.test(String(button?.url || ""))) {
        throw new WhatsAppServiceError(
          "Carousel URL buttons with variables are not supported yet. Use a static URL button, or send it from WhatsApp Manager.",
          409,
          "CAROUSEL_URL_VARIABLE_NOT_SUPPORTED",
        );
      }
    });

    return { card_index: cardIndex, components: cardPayload };
  });

  components.push({ type: "carousel", cards: payloadCards });
  return components;
}

export function buildSendComponents(
  template: { parameterCount: number; headerParameterCount: number; components?: unknown },
  variables: string[],
  headerVariables: string[],
  media?: {
    mediaId?: string;
    mediaType?: "DOCUMENT" | "IMAGE";
    mediaUrl?: string;
    documentFilename?: string;
  },
  carouselMedia?: Array<{
    mediaId?: string;
    mediaUrl?: string;
    mediaType?: "IMAGE" | "VIDEO";
  }>,
): unknown[] {
  if (templateHasCarousel(template.components as unknown[])) {
    return buildCarouselSendComponents(template, variables, carouselMedia || []);
  }

  const headerFormat = templateHeaderFormat(template.components as unknown[]);

  const bodyVariables = (variables || []).map((v) => String(v ?? "").trim());
  const headVariables = (headerVariables || []).map((v) => String(v ?? "").trim());

  const components: unknown[] = [];
  const mediaId = String(media?.mediaId || "").trim();
  const mediaUrl = String(media?.mediaUrl || "").trim();
  const hasMedia = Boolean(mediaId || mediaUrl);
  const hasMediaIntent = hasMedia || Boolean(media?.mediaType);

  // 1. Media header. The template's Meta components are authoritative: never
  // attach media to a text template just because the UI has a stale file.
  if (headerFormat === "DOCUMENT" || headerFormat === "IMAGE") {
    if (!hasMedia) {
      throw new WhatsAppServiceError(
        `This template has a ${headerFormat.toLowerCase()} header. Attach a ${headerFormat === "DOCUMENT" ? "PDF" : "JPG/PNG image"} before sending.`,
        400,
        "MEDIA_REQUIRED",
      );
    }
    if (media?.mediaType && media.mediaType !== headerFormat) {
      throw new WhatsAppServiceError(
        `This template needs a ${headerFormat.toLowerCase()} header, but a ${media.mediaType.toLowerCase()} was supplied.`,
        400,
        "MEDIA_TYPE_MISMATCH",
      );
    }
    if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) {
      throw new WhatsAppServiceError(
        "Hosted media links must be public HTTPS URLs that Meta can download.",
        400,
        "INVALID_MEDIA_URL",
      );
    }

    if (headerFormat === "DOCUMENT") {
      components.push({
        type: "header",
        parameters: [
          {
            type: "document",
            document: {
              ...(mediaId ? { id: mediaId } : { link: mediaUrl }),
              filename: media?.documentFilename || "Document.pdf",
            },
          },
        ],
      });
    } else {
      components.push({
        type: "header",
        parameters: [
          {
            type: "image",
            image: mediaId ? { id: mediaId } : { link: mediaUrl },
          },
        ],
      });
    }
  } else if (headerFormat === "TEXT" || !headerFormat) {
    if (hasMediaIntent) {
      throw new WhatsAppServiceError(
        "This template has no image or document header. Remove the attachment or choose a media template.",
        400,
        "TEMPLATE_HAS_NO_MEDIA_HEADER",
      );
    }
    if (template.headerParameterCount > 0) {
      if (headVariables.length !== template.headerParameterCount) {
        throw new WhatsAppServiceError(
          "This template needs a header variable value.",
          400,
          "VARIABLE_COUNT_MISMATCH",
        );
      }
      if (headVariables.some((value) => !value)) {
        throw new WhatsAppServiceError(
          "Fill in the header variable value before sending.",
          400,
          "VARIABLE_COUNT_MISMATCH",
        );
      }
      components.push({
        type: "header",
        parameters: headVariables.map((text) => ({ type: "text", text })),
      });
    }
  } else {
    throw new WhatsAppServiceError(
      `This template uses an unsupported header format (${headerFormat}).`,
      400,
      "UNSUPPORTED_HEADER_FORMAT",
    );
  }

  // 2. Body parameters
  if (template.parameterCount > 0) {
    if (bodyVariables.length !== template.parameterCount) {
      throw new WhatsAppServiceError(
        `This template needs ${template.parameterCount} body variable value(s).`,
        400,
        "VARIABLE_COUNT_MISMATCH",
      );
    }
    if (bodyVariables.some((value) => !value)) {
      throw new WhatsAppServiceError(
        "Fill in every body variable value before sending.",
        400,
        "VARIABLE_COUNT_MISMATCH",
      );
    }
    components.push({
      type: "body",
      parameters: bodyVariables.map((text) => ({ type: "text", text })),
    });
  }

  return components;
}

function renderPreview(
  bodyText: string | null | undefined,
  variables: string[],
): string {
  let text = String(bodyText || "");
  (variables || []).forEach((value, index) => {
    text = text.split(`{{${index + 1}}}`).join(String(value || ""));
  });
  return text.slice(0, 500);
}

export type WhatsAppSendFailureAction = "SKIP" | "RETRY" | "FAIL" | "ACTION_REQUIRED";

/**
 * Meta distinguishes transport/rate-limit problems from permanent template,
 * recipient, consent and payment problems. Retrying a terminal error just
 * burns send attempts and can look like spam; retrying a 429/5xx is safe.
 */
export function classifyWhatsAppSendError(err: any): {
  action: WhatsAppSendFailureAction;
  code: string | null;
  terminalReason: string | null;
} {
  const code = String(err?.metaCode ?? err?.code ?? "").trim() || null;
  const serviceCode = String(err?.code || "").toUpperCase();
  const message = String(err?.message || "");
  const numeric = Number(code);

  if (["CONSENT_REQUIRED", "MARKETING_OPT_OUT", "TEMPLATE_NOT_APPROVED", "MEDIA_REQUIRED"].includes(serviceCode)) {
    return { action: "SKIP", code, terminalReason: serviceCode };
  }
  if (
    serviceCode === "META_PAYMENT_REQUIRED" ||
    code === "131042" ||
    /payment eligibility|payment method/i.test(message)
  ) {
    return { action: "ACTION_REQUIRED", code: code || "131042", terminalReason: "PAYMENT_OR_ELIGIBILITY" };
  }
  if (
    ["SERVICE_WINDOW_CLOSED", "CAROUSEL_NOT_SUPPORTED", "NOT_FOUND", "INVALID_INPUT"].includes(serviceCode) ||
    [131026, 131031, 131047, 131051, 131053, 368].includes(numeric) ||
    (numeric >= 132000 && numeric <= 132999)
  ) {
    return { action: "FAIL", code, terminalReason: "MESSAGE_NOT_SENDABLE" };
  }
  if (numeric === 190 || /access token|session has expired|OAuth/i.test(message)) {
    return { action: "ACTION_REQUIRED", code, terminalReason: "RECONNECT_REQUIRED" };
  }
  if (
    numeric === 1 ||
    numeric === 2 ||
    numeric === 4 ||
    numeric === 17 ||
    numeric === 32 ||
    numeric === 613 ||
    numeric === 80007 ||
    numeric === 130429 ||
    numeric === 131048 ||
    numeric === 131056 ||
    /rate limit|too many requests|temporar|timeout|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN|socket hang up|network/i.test(
      message,
    ) ||
    (numeric >= 500 && numeric <= 599)
  ) {
    return { action: "RETRY", code, terminalReason: null };
  }

  // Unknown Meta errors are treated as terminal. The owner can inspect the
  // message and retry deliberately instead of the scheduler guessing.
  return { action: "FAIL", code, terminalReason: "META_SEND_ERROR" };
}

export function retryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(1, Math.min(10, Math.floor(attempt || 1)));
  return [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000][Math.min(safeAttempt - 1, 3)];
}

export async function sendTemplateToContact(input: {
  businessId: string;
  contactId: string;
  templateId: string;
  variables?: string[];
  headerVariables?: string[];
  mediaId?: string;
  mediaType?: "DOCUMENT" | "IMAGE";
  mediaUrl?: string;
  documentFilename?: string;
  /**
   * Durable media asset. When set, the worker uploads the stored bytes to Meta
   * for a fresh media ID, so the send does not depend on a 30-day-old ID.
   */
  mediaAssetId?: string;
  /** Direct Meta media IDs for a carousel, in card order. */
  carouselMediaIds?: string[];
  /** Durable media asset IDs for a carousel, in card order. */
  carouselMediaAssetIds?: string[];
  attribution?: {
    campaignBatchId?: string | null;
    automationRuleId?: string | null;
    automationId?: string | null;
  };
}) {
  const [contact, template] = await Promise.all([
    prisma.whatsAppContact.findFirst({
      where: { id: input.contactId, businessId: input.businessId },
    }),
    prisma.whatsAppTemplate.findFirst({
      where: { id: input.templateId, businessId: input.businessId },
    }),
  ]);

  if (!contact) throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");

  if (contact.consentStatus !== "OPTED_IN") {
    throw new WhatsAppServiceError(
      "This customer has not opted in to WhatsApp messages from this business.",
      409,
      "CONSENT_REQUIRED",
    );
  }
  if (template.category === "MARKETING" && (!contact.marketingOptIn || contact.marketingOptOut)) {
    throw new WhatsAppServiceError(
      "This customer has not opted in to marketing messages from this business. Use a Utility or service message instead.",
      409,
      "MARKETING_OPT_OUT",
    );
  }
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError(
      `This template is ${template.status.toLowerCase()} at Meta. Only approved templates can be sent.`,
      409,
      "TEMPLATE_NOT_APPROVED",
    );
  }

  const variables = input.variables || [];
  const headerVariables = input.headerVariables || [];

  // Resolve durable assets to fresh Meta media IDs before building the payload.
  // Meta media IDs expire after 30 days; the original bytes are the source of
  // truth, so every send uploads again.
  let mediaId = input.mediaId;
  let mediaType = input.mediaType;
  let mediaUrl = input.mediaUrl;
  let documentFilename = input.documentFilename;
  if (input.mediaAssetId) {
    if (input.mediaId || input.mediaUrl) {
      throw new WhatsAppServiceError(
        "Choose either a stored media file or a one-off media upload, not both.",
        400,
        "MULTIPLE_MEDIA_SOURCES",
      );
    }
    const headerFormat = templateHeaderFormat(template.components as unknown[]);
    const expectedKind =
      headerFormat === "DOCUMENT" ? "DOCUMENT" : headerFormat === "IMAGE" ? "IMAGE" : null;
    if (!expectedKind) {
      throw new WhatsAppServiceError(
        "This template has no image or document header. Remove the stored media file.",
        400,
        "TEMPLATE_HAS_NO_MEDIA_HEADER",
      );
    }
    const uploaded = await uploadStoredAssetToMeta({
      businessId: input.businessId,
      assetId: input.mediaAssetId,
      expectedKind,
      upload: uploadWhatsAppMedia,
    });
    mediaId = uploaded.mediaId;
    mediaType = uploaded.mediaType;
    documentFilename = uploaded.filename;
  }

  let carouselMedia:
    | Array<{ mediaId?: string; mediaUrl?: string; mediaType?: "IMAGE" | "VIDEO" }>
    | undefined;
  const assetIds = (input.carouselMediaAssetIds || []).filter(Boolean);
  const directIds = (input.carouselMediaIds || []).filter(Boolean);
  if (assetIds.length && directIds.length) {
    throw new WhatsAppServiceError(
      "Choose either stored carousel files or one-off carousel uploads, not both.",
      400,
      "MULTIPLE_MEDIA_SOURCES",
    );
  }
  if (assetIds.length) {
    carouselMedia = [];
    for (const assetId of assetIds) {
      const uploaded = await uploadStoredAssetToMeta({
        businessId: input.businessId,
        assetId,
        expectedKind: "IMAGE",
        upload: uploadWhatsAppMedia,
      });
      carouselMedia.push({ mediaId: uploaded.mediaId, mediaType: "IMAGE" });
    }
  } else if (directIds.length) {
    carouselMedia = directIds.map((id) => ({ mediaId: id, mediaType: "IMAGE" as const }));
  }

  const components = buildSendComponents(
    template,
    variables,
    headerVariables,
    {
      mediaId,
      mediaType,
      mediaUrl,
      documentFilename,
    },
    carouselMedia,
  );
  const { connection, token } = await requireBusinessConnection(input.businessId);

  const message = await prisma.whatsAppMessage.create({
    data: {
      businessId: input.businessId,
      contactId: contact.id,
      direction: "OUTBOUND",
      messageType: "TEMPLATE",
      templateId: template.id,
      templateName: template.name,
      templateLanguage: template.language,
      templateCategory: template.category,
      campaignBatchId: input.attribution?.campaignBatchId || null,
      automationRuleId: input.attribution?.automationRuleId || null,
      automationId: input.attribution?.automationId || null,
      status: "QUEUED",
      bodyPreview: renderPreview(template.bodyText, variables),
      metadata:
        input.mediaId ||
        input.mediaUrl ||
        input.mediaAssetId ||
        assetIds.length ||
        directIds.length
          ? {
              mediaId,
              mediaType,
              mediaUrl,
              documentFilename,
              mediaAssetId: input.mediaAssetId || undefined,
              carouselMediaAssetIds: assetIds.length ? assetIds : undefined,
              carouselMediaIds: directIds.length ? directIds : undefined,
            }
          : undefined,
    },
  });

  try {
    const result = await sendTemplateMessage(connection.phoneNumberId, token, {
      to: contact.phone,
      name: template.name,
      language: template.language,
      components,
    });

    const updated = await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        metaMessageId: result.messageId,
        status: "SENT",
        sentAt: new Date(),
      },
    });
    await prisma.whatsAppContact.update({
      where: { id: contact.id },
      data: { lastOutboundAt: new Date() },
    });
    if (isPaymentErrorText(connection.lastError)) {
      await prisma.whatsAppConnection.update({
        where: { id: connection.id },
        data: { lastError: null },
      });
    }

    return updated;
  } catch (err: any) {
    const errorMessage = err?.message || "WhatsApp send failed";
    const metaCode = err?.code ? String(err.code) : null;

    if (isPaymentEligibilityError(err)) {
      await Promise.all([
        prisma.whatsAppMessage.update({
          where: { id: message.id },
          data: {
            status: "FAILED",
            errorCode: "131042",
            errorMessage,
          },
        }),
        prisma.whatsAppConnection.update({
          where: { id: connection.id },
          data: { lastError: META_PAYMENT_ERROR_MESSAGE },
        }),
      ]);
      throw new WhatsAppServiceError(
        "Your Meta payment method needs attention. Add funds or update your card/UPI payment in Meta Billing, then try again.",
        502,
        "META_PAYMENT_REQUIRED",
        "131042",
      );
    }

    await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        status: "FAILED",
        errorCode: metaCode,
        errorMessage,
      },
    });
    throw new WhatsAppServiceError(errorMessage, 502, "SEND_FAILED", metaCode);
  }
}

/**
 * Upload a local file directly to Meta's WhatsApp Media API.
 * Returns mediaId for use in sending templates with document/image headers.
 */
export async function uploadWhatsAppMedia(
  businessId: string,
  fileBuffer: Buffer,
  mimeType: string,
  filename: string,
): Promise<{
  mediaId: string;
  filename: string;
  mimeType: string;
  mediaType: "IMAGE" | "DOCUMENT";
}> {
  const normalizedMime = String(mimeType || "").toLowerCase().split(";")[0].trim();
  const isImage = normalizedMime === "image/jpeg" || normalizedMime === "image/png";
  const isPdf = normalizedMime === "application/pdf";
  if (!isImage && !isPdf) {
    throw new WhatsAppServiceError(
      "Attach a JPG, PNG, or PDF file. Other file types are not supported by this uploader.",
      400,
      "UNSUPPORTED_MEDIA_TYPE",
    );
  }

  // Meta's documented limits: images 5 MB, documents 100 MB. The old 16 MB
  // multer limit rejected valid PDFs and accepted images Meta would reject.
  const maxBytes = isImage ? 5 * 1024 * 1024 : 100 * 1024 * 1024;
  if (fileBuffer.length > maxBytes) {
    throw new WhatsAppServiceError(
      isImage
        ? "Images must be 5 MB or smaller (Meta limit)."
        : "PDF documents must be 100 MB or smaller (Meta limit).",
      400,
      "MEDIA_TOO_LARGE",
    );
  }

  const safeFilename = String(filename || (isImage ? "image" : "document.pdf"))
    .replace(/[\\/:*?"<>|\r\n]/g, "_")
    .slice(0, 180);
  const filenameWithExtension = isPdf && !/\.pdf$/i.test(safeFilename)
    ? `${safeFilename}.pdf`
    : safeFilename;

  const { connection, token } = await requireBusinessConnection(businessId);
  const result = await uploadMediaToMeta(
    connection.phoneNumberId,
    token,
    fileBuffer,
    normalizedMime,
    filenameWithExtension,
  );
  return {
    mediaId: result.id,
    filename: filenameWithExtension,
    mimeType: normalizedMime,
    mediaType: isImage ? "IMAGE" : "DOCUMENT",
  };
}

export async function sendTextReply(input: {
  businessId: string;
  contactId: string;
  text: string;
  metadata?: unknown;
}) {
  const contact = await prisma.whatsAppContact.findFirst({
    where: { id: input.contactId, businessId: input.businessId },
  });
  if (!contact) throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");
  if (contact.consentStatus === "OPTED_OUT") {
    throw new WhatsAppServiceError(
      "This customer opted out. Do not send them further messages.",
      409,
      "CONSENT_REQUIRED",
    );
  }

  const now = Date.now();
  const lastInbound = contact.lastInboundAt?.getTime() ?? 0;
  if (!lastInbound || now - lastInbound > SERVICE_WINDOW_MS) {
    throw new WhatsAppServiceError(
      "The 24-hour customer service window is closed. Use an approved template instead of free-form text.",
      409,
      "SERVICE_WINDOW_CLOSED",
    );
  }

  const text = String(input.text || "").trim();
  if (!text) throw new WhatsAppServiceError("Message text is required.", 400, "INVALID_MESSAGE");

  const { connection, token } = await requireBusinessConnection(input.businessId);
  const message = await prisma.whatsAppMessage.create({
    data: {
      businessId: input.businessId,
      contactId: contact.id,
      direction: "OUTBOUND",
      messageType: "TEXT",
      status: "QUEUED",
      bodyPreview: text.slice(0, 500),
      ...(input.metadata ? { metadata: input.metadata as any } : {}),
    },
  });

  try {
    const result = await sendTextMessage(connection.phoneNumberId, token, contact.phone, text);
    const updated = await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        metaMessageId: result.messageId,
        status: "SENT",
        sentAt: new Date(),
      },
    });
    await prisma.whatsAppContact.update({
      where: { id: contact.id },
      data: { lastOutboundAt: new Date() },
    });
    if (isPaymentErrorText(connection.lastError)) {
      await prisma.whatsAppConnection.update({
        where: { id: connection.id },
        data: { lastError: null },
      });
    }
    return updated;
  } catch (err: any) {
    const metaCode = err?.code ? String(err.code) : null;

    if (isPaymentEligibilityError(err)) {
      await Promise.all([
        prisma.whatsAppMessage.update({
          where: { id: message.id },
          data: {
            status: "FAILED",
            errorCode: "131042",
            errorMessage: err?.message || "Meta payment eligibility failed",
          },
        }),
        prisma.whatsAppConnection.update({
          where: { id: connection.id },
          data: { lastError: META_PAYMENT_ERROR_MESSAGE },
        }),
      ]);
      throw new WhatsAppServiceError(
        "Your Meta payment method needs attention. Add funds or update your card/UPI payment in Meta Billing, then try again.",
        502,
        "META_PAYMENT_REQUIRED",
        "131042",
      );
    }

    await prisma.whatsAppMessage.update({
      where: { id: message.id },
      data: {
        status: "FAILED",
        errorCode: metaCode,
        errorMessage: err?.message || "WhatsApp send failed",
      },
    });
    throw new WhatsAppServiceError(
      err?.message || "WhatsApp send failed",
      502,
      "SEND_FAILED",
      metaCode,
    );
  }
}

export async function scheduleTemplateAutomation(input: {
  businessId: string;
  contactId: string;
  templateId: string;
  variables?: string[];
  headerVariables?: string[];
  purpose?: string;
  scheduledAt: Date;
  createdBy?: string;
}) {
  const [contact, template] = await Promise.all([
    prisma.whatsAppContact.findFirst({
      where: { id: input.contactId, businessId: input.businessId },
    }),
    prisma.whatsAppTemplate.findFirst({
      where: { id: input.templateId, businessId: input.businessId },
    }),
  ]);
  if (!contact) throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");
  if (contact.consentStatus !== "OPTED_IN") {
    throw new WhatsAppServiceError(
      "This customer has not opted in to WhatsApp messages from this business.",
      409,
      "CONSENT_REQUIRED",
    );
  }
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError("Only approved templates can be scheduled.", 409, "TEMPLATE_NOT_APPROVED");
  }
  if (template.category === "MARKETING" && (!contact.marketingOptIn || contact.marketingOptOut)) {
    throw new WhatsAppServiceError(
      "This customer has not opted in to marketing messages from this business.",
      409,
      "MARKETING_OPT_OUT",
    );
  }

  // Validate variable counts before storing the schedule.
  buildSendComponents(template, input.variables || [], input.headerVariables || []);

  if (!Number.isFinite(input.scheduledAt.getTime())) {
    throw new WhatsAppServiceError("Choose a valid schedule date and time.", 400, "INVALID_SCHEDULE");
  }
  if (input.scheduledAt.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) {
    throw new WhatsAppServiceError("Schedules can be at most one year ahead.", 400, "INVALID_SCHEDULE");
  }

  return prisma.whatsAppAutomation.create({
    data: {
      businessId: input.businessId,
      contactId: input.contactId,
      templateId: input.templateId,
      variables: input.variables || [],
      headerVariables: input.headerVariables || [],
      purpose: input.purpose || template.useCase || null,
      scheduledAt: input.scheduledAt,
      createdBy: input.createdBy || null,
    },
  });
}

export async function cancelAutomation(businessId: string, automationId: string) {
  const automation = await prisma.whatsAppAutomation.findFirst({
    where: { id: automationId, businessId },
  });
  if (!automation) throw new WhatsAppServiceError("Scheduled message not found.", 404, "NOT_FOUND");
  if (automation.status !== "SCHEDULED") {
    throw new WhatsAppServiceError("Only scheduled messages can be cancelled.", 409, "NOT_CANCELLABLE");
  }
  return prisma.whatsAppAutomation.update({
    where: { id: automation.id },
    data: { status: "CANCELLED" },
  });
}

function normalizeVariableMap(value: unknown): WhatsAppVariableMapping[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new WhatsAppServiceError("Variable mapping must be an array.", 400, "INVALID_VARIABLE_MAP");
  }
  return value.slice(0, 10).map((entry: any) => {
    const type = String(entry?.type || "").toUpperCase() === "TEXT" ? "TEXT" : "TOKEN";
    const tokenOrText = String(entry?.value || "").trim();
    if (type === "TOKEN" && !AUTOMATION_TOKENS.includes(tokenOrText as any)) {
      throw new WhatsAppServiceError(
        "Choose a valid automation value for each template variable.",
        400,
        "INVALID_VARIABLE_MAP",
      );
    }
    if (type === "TEXT" && !tokenOrText) {
      throw new WhatsAppServiceError(
        "Fixed variable text cannot be empty.",
        400,
        "INVALID_VARIABLE_MAP",
      );
    }
    return { type, value: tokenOrText };
  });
}

export function buildReviewUrl(
  frontendUrl: string,
  slug: string,
  googleReviewUrl?: string | null,
): string {
  const directGoogleUrl = googleReviewUrl?.trim();
  if (directGoogleUrl) return directGoogleUrl;
  const origin = frontendUrl.split(",")[0].trim().replace(/\/$/, "");
  return `${origin}/r/${slug}`;
}

function resolveAutomationValue(
  entry: WhatsAppVariableMapping,
  context: {
    business: { name: string; slug: string; country?: string | null; googleReviewUrl?: string | null };
    contact: { name?: string | null };
    automation?: AutomationContext;
  },
): string {
  if (entry.type === "TEXT") return entry.value;
  switch (entry.value) {
    case "CUSTOMER_NAME":
      return context.contact.name?.trim() || "there";
    case "BUSINESS_NAME":
      return context.business.name;
    case "REVIEW_URL":
      return buildReviewUrl(
        getEnv().FRONTEND_URL,
        context.business.slug,
        context.business.googleReviewUrl,
      );
    case "RATING":
      return context.automation?.rating ? `${context.automation.rating}/5` : "";
    case "DATE":
      return new Date().toLocaleDateString(localeFor(context.business.country), {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    default:
      return "";
  }
}

function assertMappingCount(
  label: string,
  mapping: WhatsAppVariableMapping[],
  expected: number,
): void {
  if (mapping.length > 0 && mapping.length !== expected) {
    throw new WhatsAppServiceError(
      `${label} has ${expected} variable(s), so provide exactly ${expected} mapping value(s).`,
      400,
      "VARIABLE_COUNT_MISMATCH",
    );
  }
  if (mapping.length === 0 && expected > 0) {
    throw new WhatsAppServiceError(
      `${label} has ${expected} variable(s). Map each variable before saving the automation.`,
      400,
      "VARIABLE_COUNT_MISMATCH",
    );
  }
}

export async function listAutomationRules(businessId: string) {
  return prisma.whatsAppAutomationRule.findMany({
    where: { businessId },
    orderBy: { createdAt: "desc" },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          status: true,
          category: true,
          useCase: true,
          parameterCount: true,
          headerParameterCount: true,
          components: true,
        },
      },
    },
  });
}

export async function createAutomationRule(input: {
  businessId: string;
  name: string;
  trigger: string;
  templateId: string;
  delayMinutes?: number;
  variableMap?: unknown;
  headerVariableMap?: unknown;
  mediaUrl?: string;
  mediaFilename?: string;
  mediaAssetId?: string | null;
  carouselMediaAssetIds?: string[];
}) {
  const trigger = String(input.trigger || "").toUpperCase();
  if (!AUTOMATION_TRIGGERS.includes(trigger as WhatsAppAutomationTrigger)) {
    throw new WhatsAppServiceError("Choose a valid automation trigger.", 400, "INVALID_TRIGGER");
  }
  const name = String(input.name || "").trim();
  if (!name) throw new WhatsAppServiceError("Name the automation.", 400, "INVALID_NAME");

  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: input.templateId, businessId: input.businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError(
      "Only approved templates can be used in automations.",
      409,
      "TEMPLATE_NOT_APPROVED",
    );
  }
  const headerFormat = templateHeaderFormat(template.components as unknown[]);
  const isCarousel = templateHasCarousel(template.components as unknown[]);

  const mediaUrl = String(input.mediaUrl || "").trim();
  const mediaAssetId = String(input.mediaAssetId || "").trim() || null;
  let mediaType: "IMAGE" | "DOCUMENT" | null = null;
  let carouselMedia: Array<{ assetId: string }> = [];

  if (isCarousel) {
    if (mediaUrl || mediaAssetId) {
      throw new WhatsAppServiceError(
        "A carousel uses one image per card, not a single media file.",
        400,
        "INVALID_CAROUSEL_MEDIA",
      );
    }
    const cardCount = Array.isArray(template.components)
      ? (() => {
          const carousel = (template.components as any[]).find(
            (component) => String(component?.type || "").toUpperCase() === "CAROUSEL",
          );
          return Array.isArray(carousel?.cards) ? carousel.cards.length : 0;
        })()
      : 0;
    const assetIds = (input.carouselMediaAssetIds || [])
      .map((value) => String(value || "").trim())
      .filter(Boolean);
    if (assetIds.length !== cardCount) {
      throw new WhatsAppServiceError(
        `This carousel has ${cardCount} cards. Choose exactly ${cardCount} stored images, in order.`,
        400,
        "CAROUSEL_MEDIA_REQUIRED",
      );
    }
    for (const assetId of assetIds) {
      const asset = await getWhatsAppMediaAsset(input.businessId, assetId);
      if (asset.kind !== "IMAGE") {
        throw new WhatsAppServiceError(
          "Carousel cards can only use stored images.",
          400,
          "MEDIA_TYPE_MISMATCH",
        );
      }
    }
    carouselMedia = assetIds.map((assetId) => ({ assetId }));
  } else if (headerFormat === "IMAGE" || headerFormat === "DOCUMENT") {
    if (!mediaUrl && !mediaAssetId) {
      throw new WhatsAppServiceError(
        `This template has a ${String(headerFormat).toLowerCase()} header. Choose a stored ${headerFormat === "DOCUMENT" ? "PDF" : "image"} for this automation.`,
        400,
        "MEDIA_REQUIRED",
      );
    }
    if (mediaUrl && mediaAssetId) {
      throw new WhatsAppServiceError(
        "Choose either a stored media file or a public HTTPS link, not both.",
        400,
        "MULTIPLE_MEDIA_SOURCES",
      );
    }
    if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) {
      throw new WhatsAppServiceError(
        "Automation media must be a public HTTPS URL that Meta can download.",
        400,
        "INVALID_MEDIA_URL",
      );
    }
    if (mediaAssetId) {
      const asset = await getWhatsAppMediaAsset(input.businessId, mediaAssetId);
      if (asset.kind !== headerFormat) {
        throw new WhatsAppServiceError(
          `This template needs a ${String(headerFormat).toLowerCase()} header. Choose the matching stored file.`,
          400,
          "MEDIA_TYPE_MISMATCH",
        );
      }
    }
    mediaType = headerFormat as "IMAGE" | "DOCUMENT";
  } else if (mediaUrl || mediaAssetId) {
    throw new WhatsAppServiceError(
      "This template has no image or document header. Remove the media.",
      400,
      "TEMPLATE_HAS_NO_MEDIA_HEADER",
    );
  }

  const delayMinutes = Math.max(0, Math.min(60 * 24 * 30, Number(input.delayMinutes || 0)));
  const variableMap = normalizeVariableMap(input.variableMap);
  const headerVariableMap = normalizeVariableMap(input.headerVariableMap);
  assertMappingCount("The template body", variableMap, template.parameterCount);
  assertMappingCount("The template header", headerVariableMap, template.headerParameterCount);

  if (trigger === "OPT_IN_RECEIVED" && variableMap.some((v) => v.type === "TOKEN" && v.value === "RATING")) {
    throw new WhatsAppServiceError(
      "A new opt-in has no rating. Remove the rating variable from this automation.",
      400,
      "INVALID_VARIABLE_MAP",
    );
  }

  buildSendComponents(
    template,
    Array.from({ length: template.parameterCount }, () => "x"),
    Array.from({ length: template.headerParameterCount }, () => "x"),
    isCarousel
      ? undefined
      : mediaAssetId || mediaUrl
        ? {
            mediaId: mediaAssetId ? "dummy" : undefined,
            mediaUrl: mediaUrl || undefined,
            mediaType: mediaType || undefined,
          }
        : undefined,
    isCarousel
      ? carouselMedia.map(() => ({ mediaId: "dummy", mediaType: "IMAGE" as const }))
      : undefined,
  );

  return prisma.whatsAppAutomationRule.create({
    data: {
      businessId: input.businessId,
      name,
      trigger,
      templateId: template.id,
      delayMinutes,
      variableMap: variableMap as any,
      headerVariableMap: headerVariableMap as any,
      mediaUrl: mediaUrl || null,
      mediaType,
      mediaFilename: mediaType ? String(input.mediaFilename || "").trim() || null : null,
      mediaAssetId,
      carouselMedia: carouselMedia.length ? (carouselMedia as any) : undefined,
    },
    include: { template: true },
  });
}

export async function setAutomationRuleActive(
  businessId: string,
  ruleId: string,
  active: boolean,
) {
  const rule = await prisma.whatsAppAutomationRule.findFirst({
    where: { id: ruleId, businessId },
  });
  if (!rule) throw new WhatsAppServiceError("Automation not found.", 404, "NOT_FOUND");
  return prisma.whatsAppAutomationRule.update({
    where: { id: rule.id },
    data: { active },
  });
}

export async function deleteAutomationRule(businessId: string, ruleId: string) {
  const rule = await prisma.whatsAppAutomationRule.findFirst({
    where: { id: ruleId, businessId },
  });
  if (!rule) throw new WhatsAppServiceError("Automation not found.", 404, "NOT_FOUND");
  await prisma.whatsAppAutomationRule.delete({ where: { id: rule.id } });
  return { deleted: true };
}

/**
 * Event-driven automations. Callers must not let a WhatsApp failure break the
 * customer-facing action (feedback submit, opt-in form); failures are logged
 * without phone numbers or message text.
 */
export async function triggerWhatsAppAutomations(input: {
  businessId: string;
  trigger: WhatsAppAutomationTrigger;
  contactId: string;
  context?: AutomationContext;
}): Promise<{ queued: number }> {
  const [rules, business, contact] = await Promise.all([
    prisma.whatsAppAutomationRule.findMany({
      where: { businessId: input.businessId, trigger: input.trigger, active: true },
      include: { template: true },
    }),
    prisma.business.findUnique({
      where: { id: input.businessId },
      select: { name: true, slug: true, country: true, googleReviewUrl: true },
    }),
    prisma.whatsAppContact.findFirst({
      where: { id: input.contactId, businessId: input.businessId },
    }),
  ]);
  if (!business || !contact || contact.consentStatus !== "OPTED_IN") return { queued: 0 };

  let queued = 0;
  for (const rule of rules) {
    const template = rule.template;
    if (template.status !== "APPROVED") continue;

    const isCarousel = templateHasCarousel(template.components as unknown[]);
    const headerFormat = templateHeaderFormat(template.components as unknown[]);
    const needsMedia = headerFormat === "IMAGE" || headerFormat === "DOCUMENT";
    if (isCarousel) {
      if (!Array.isArray(rule.carouselMedia) || !rule.carouselMedia.length) continue;
    } else if (needsMedia && !rule.mediaUrl && !rule.mediaAssetId) {
      continue;
    }
    if (template.category === "MARKETING" && (!contact.marketingOptIn || contact.marketingOptOut)) {
      continue;
    }

    const variableMap = normalizeVariableMap(rule.variableMap);
    const headerVariableMap = normalizeVariableMap(rule.headerVariableMap);
    const variables = variableMap.map((entry) =>
      resolveAutomationValue(entry, { business, contact, automation: input.context }),
    );
    const headerVariables = headerVariableMap.map((entry) =>
      resolveAutomationValue(entry, { business, contact, automation: input.context }),
    );
    if (variables.some((v) => !v) || headerVariables.some((v) => !v)) continue;

    const dedupeKey = `${input.trigger}:${input.context?.feedbackId || input.contactId}:${rule.id}`;
    try {
      await prisma.whatsAppAutomation.create({
        data: {
          businessId: input.businessId,
          contactId: contact.id,
          templateId: template.id,
          variables,
          headerVariables,
          mediaUrl: rule.mediaUrl || null,
          mediaType: rule.mediaType || null,
          mediaFilename: rule.mediaFilename || null,
          mediaAssetId: isCarousel ? null : rule.mediaAssetId || null,
          carouselMedia: isCarousel ? (rule.carouselMedia as any) : undefined,
          purpose: template.useCase || "CUSTOM",
          scheduledAt: new Date(Date.now() + rule.delayMinutes * 60_000),
          automationRuleId: rule.id,
          dedupeKey,
        },
      });
      await prisma.whatsAppAutomationRule.update({
        where: { id: rule.id },
        data: { lastTriggeredAt: new Date() },
      });
      queued++;
    } catch (err: any) {
      // P2002 means this trigger already queued the same rule. Ignore it.
      if (err?.code !== "P2002") throw err;
    }
  }
  return { queued };
}

export async function getWhatsAppAudienceCounts(businessId: string) {
  const [total, optedIn, marketingOptIn, optedOut] = await Promise.all([
    prisma.whatsAppContact.count({ where: { businessId } }),
    prisma.whatsAppContact.count({ where: { businessId, consentStatus: "OPTED_IN" } }),
    prisma.whatsAppContact.count({
      where: { businessId, consentStatus: "OPTED_IN", marketingOptIn: true, marketingOptOut: false },
    }),
    prisma.whatsAppContact.count({ where: { businessId, consentStatus: "OPTED_OUT" } }),
  ]);
  return { total, optedIn, marketingOptIn, optedOut };
}

export async function createWhatsAppCampaign(input: {
  businessId: string;
  templateId: string;
  audience: string;
  tags?: unknown;
  scheduledAt: Date;
  variableMap?: unknown;
  headerVariableMap?: unknown;
  mediaAssetId?: string | null;
  carouselMediaAssetIds?: string[];
  createdBy?: string;
}) {
  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: input.templateId, businessId: input.businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError("Only approved templates can be sent.", 409, "TEMPLATE_NOT_APPROVED");
  }

  const isCarousel = templateHasCarousel(template.components as unknown[]);
  const headerFormat = templateHeaderFormat(template.components as unknown[]);
  const carouselCardCount = (() => {
    if (!Array.isArray(template.components)) return 0;
    const carousel = (template.components as any[]).find(
      (component) => String(component?.type || "").toUpperCase() === "CAROUSEL",
    );
    return Array.isArray(carousel?.cards) ? carousel.cards.length : 0;
  })();

  let mediaAssetId: string | null = null;
  let carouselMedia: Array<{ assetId: string }> = [];
  if (isCarousel) {
    const assetIds = (input.carouselMediaAssetIds || []).map((value) => String(value || "").trim()).filter(Boolean);
    if (assetIds.length !== carouselCardCount) {
      throw new WhatsAppServiceError(
        `This carousel has ${carouselCardCount} cards. Choose exactly ${carouselCardCount} stored images before sending.`,
        400,
        "CAROUSEL_MEDIA_REQUIRED",
      );
    }
    for (const assetId of assetIds) {
      const asset = await getWhatsAppMediaAsset(input.businessId, assetId);
      if (asset.kind !== "IMAGE") {
        throw new WhatsAppServiceError(
          "Carousel cards can only use stored images.",
          400,
          "MEDIA_TYPE_MISMATCH",
        );
      }
    }
    carouselMedia = assetIds.map((assetId) => ({ assetId }));
  } else if (headerFormat === "IMAGE" || headerFormat === "DOCUMENT") {
    mediaAssetId = String(input.mediaAssetId || "").trim() || null;
    if (!mediaAssetId) {
      throw new WhatsAppServiceError(
        `This template has a ${String(headerFormat).toLowerCase()} header. Choose a stored ${headerFormat === "DOCUMENT" ? "PDF" : "image"} for the campaign.`,
        400,
        "MEDIA_REQUIRED",
      );
    }
    const asset = await getWhatsAppMediaAsset(input.businessId, mediaAssetId);
    if (asset.kind !== headerFormat) {
      throw new WhatsAppServiceError(
        `This template needs a ${String(headerFormat).toLowerCase()} header. Choose the matching stored file.`,
        400,
        "MEDIA_TYPE_MISMATCH",
      );
    }
  } else if (input.mediaAssetId) {
    throw new WhatsAppServiceError(
      "This template has no image or document header. Remove the stored media.",
      400,
      "TEMPLATE_HAS_NO_MEDIA_HEADER",
    );
  }

  const audience = String(input.audience || "ALL_OPTED_IN").toUpperCase();
  if (!["ALL_OPTED_IN", "MARKETING_OPT_IN"].includes(audience)) {
    throw new WhatsAppServiceError("Choose a valid audience.", 400, "INVALID_AUDIENCE");
  }
  if (template.category === "MARKETING" && audience !== "MARKETING_OPT_IN") {
    throw new WhatsAppServiceError(
      "Offers and other Marketing templates can only be sent to customers who separately opted in to promotions.",
      400,
      "MARKETING_AUDIENCE_REQUIRED",
    );
  }

  const variableMap = normalizeVariableMap(input.variableMap);
  const headerVariableMap = normalizeVariableMap(input.headerVariableMap);
  assertMappingCount("The template body", variableMap, template.parameterCount);
  assertMappingCount("The template header", headerVariableMap, template.headerParameterCount);
  if ([...variableMap, ...headerVariableMap].some((v) => v.type === "TOKEN" && v.value === "RATING")) {
    throw new WhatsAppServiceError(
      "A campaign has no single rating. Remove the rating variable or use fixed text.",
      400,
      "INVALID_VARIABLE_MAP",
    );
  }

  // Validate the send payload before queueing hundreds of rows.
  buildSendComponents(
    template,
    Array.from({ length: template.parameterCount }, () => "x"),
    Array.from({ length: template.headerParameterCount }, () => "x"),
    isCarousel
      ? undefined
      : mediaAssetId
        ? {
            mediaId: "dummy",
            mediaType: headerFormat === "DOCUMENT" ? "DOCUMENT" : "IMAGE",
          }
        : undefined,
    isCarousel
      ? carouselMedia.map(() => ({ mediaId: "dummy", mediaType: "IMAGE" as const }))
      : undefined,
  );

  if (!Number.isFinite(input.scheduledAt.getTime())) {
    throw new WhatsAppServiceError("Choose a valid schedule date and time.", 400, "INVALID_SCHEDULE");
  }
  if (input.scheduledAt.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) {
    throw new WhatsAppServiceError("Schedules can be at most one year ahead.", 400, "INVALID_SCHEDULE");
  }

  const tags = normalizeContactTags(input.tags);
  const audienceWhere = {
    businessId: input.businessId,
    consentStatus: "OPTED_IN",
    ...(audience === "MARKETING_OPT_IN" ? { marketingOptIn: true, marketingOptOut: false } : {}),
    ...(tags.length ? { tags: { hasEvery: tags } } : {}),
  };
  const [eligibleCount, queue] = await Promise.all([
    prisma.whatsAppContact.count({ where: audienceWhere }),
    getCampaignQueueCapacity(input.businessId),
  ]);
  if (eligibleCount === 0) {
    throw new WhatsAppServiceError(
      "No customers match this audience yet. Add contacts or collect opt-ins first.",
      409,
      "EMPTY_AUDIENCE",
    );
  }
  if (queue.queueCapacity <= 0) {
    throw new WhatsAppServiceError(
      "Meta's 24-hour unique-customer messaging limit is used up for this number. Try again after the moving 24-hour window resets, or raise the limit in Meta Business Suite.",
      409,
      "MESSAGING_LIMIT_REACHED",
    );
  }

  // When a campaign is capped, always prefer contacts who have never been
  // messaged, then the least-recently-messaged. Ordering by createdAt alone
  // would re-send to the same first batch forever and never reach the rest of
  // a large consented audience.
  const contacts = await prisma.whatsAppContact.findMany({
    where: audienceWhere,
    orderBy: [
      { lastOutboundAt: { sort: "asc", nulls: "first" } },
      { createdAt: "asc" },
    ],
    take: queue.queueCapacity,
  });

  const business = await prisma.business.findUnique({
    where: { id: input.businessId },
    select: { name: true, slug: true, country: true, googleReviewUrl: true },
  });
  if (!business) throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");

  const batchId = randomUUID();
  const rows = contacts.map((contact, index) => {
    const context = { business, contact };
    return {
      businessId: input.businessId,
      contactId: contact.id,
      templateId: template.id,
      variables: variableMap.map((entry) => resolveAutomationValue(entry, context)),
      headerVariables: headerVariableMap.map((entry) => resolveAutomationValue(entry, context)),
      mediaAssetId: isCarousel ? null : mediaAssetId,
      carouselMedia: isCarousel ? (carouselMedia as any) : undefined,
      purpose: template.useCase || "CAMPAIGN",
      scheduledAt: new Date(input.scheduledAt.getTime() + index * 30_000),
      createdBy: input.createdBy || null,
      batchId,
    };
  });
  const invalid = rows.find(
    (row) => row.variables.some((v) => !v) || row.headerVariables.some((v) => !v),
  );
  if (invalid) {
    throw new WhatsAppServiceError(
      "One or more contacts cannot fill the template variables. Use fixed text for missing values.",
      400,
      "INVALID_VARIABLE_MAP",
    );
  }

  await prisma.whatsAppAutomation.createMany({ data: rows });
  const queued = rows.length;
  const capped = queued < eligibleCount;
  return {
    batchId,
    requestedRecipients: eligibleCount,
    queued,
    capped,
    capReason: capped
      ? queue.queueCapacity < queue.batchLimit
        ? "META_24H_LIMIT"
        : "BATCH_LIMIT"
      : null,
    ...queue,
    warning: capped
      ? queue.queueCapacity < queue.batchLimit
        ? `Queued ${queued} of ${eligibleCount} eligible customers. Meta's 24-hour limit leaves about ${queue.remainingLast24h ?? 0} unique customers today. Run another batch after the 24-hour window resets.`
        : `Queued ${queued} of ${eligibleCount} eligible customers. This build queues at most ${queue.batchLimit} customers per batch. Run another batch for the rest.`
      : null,
    firstSendAt: rows[0]?.scheduledAt,
    lastSendAt: rows[rows.length - 1]?.scheduledAt,
    audience,
    tags,
  };
}

export async function estimateWhatsAppCampaign(input: {
  businessId: string;
  templateId: string;
  audience: string;
  tags?: unknown;
}) {
  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: input.templateId, businessId: input.businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError(
      `This template is ${template.status.toLowerCase()} at Meta. Only approved templates can be sent.`,
      409,
      "TEMPLATE_NOT_APPROVED",
    );
  }

  const audience = String(input.audience || "ALL_OPTED_IN").toUpperCase();
  if (!["ALL_OPTED_IN", "MARKETING_OPT_IN"].includes(audience)) {
    throw new WhatsAppServiceError("Choose a valid audience.", 400, "INVALID_AUDIENCE");
  }
  if (template.category === "MARKETING" && audience !== "MARKETING_OPT_IN") {
    throw new WhatsAppServiceError(
      "Offers and other Marketing templates can only be sent to customers who separately opted in to promotions.",
      400,
      "MARKETING_AUDIENCE_REQUIRED",
    );
  }

  const business = await prisma.business.findUnique({
    where: { id: input.businessId },
    select: { country: true, currency: true },
  });
  if (!business) throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");

  const tags = normalizeContactTags(input.tags);
  const [recipientCount, queue] = await Promise.all([
    prisma.whatsAppContact.count({
      where: {
        businessId: input.businessId,
        consentStatus: "OPTED_IN",
        ...(audience === "MARKETING_OPT_IN" ? { marketingOptIn: true, marketingOptOut: false } : {}),
        ...(tags.length ? { tags: { hasEvery: tags } } : {}),
      },
    }),
    getCampaignQueueCapacity(input.businessId),
  ]);
  const willQueue = Math.min(recipientCount, queue.queueCapacity);
  const cost = estimateDeliveredMessageCost({
    country: business.country,
    category: template.category,
    recipientCount: willQueue,
  });

  return {
    templateId: template.id,
    templateName: template.name,
    category: template.category,
    audience,
    tags,
    recipientCount,
    willQueue,
    capped: willQueue < recipientCount,
    capReason:
      willQueue < recipientCount
        ? queue.queueCapacity < queue.batchLimit
          ? "META_24H_LIMIT"
          : "BATCH_LIMIT"
        : null,
    ...queue,
    ...cost,
    warning:
      willQueue < recipientCount
        ? queue.queueCapacity < queue.batchLimit
          ? `Only ${willQueue} of ${recipientCount} eligible customers can be queued now. Meta's ${queue.messagingLimit ?? queue.queueCapacity}-unique-customer 24-hour limit leaves about ${queue.remainingLast24h ?? 0} today. Run another batch after the 24-hour window resets.`
          : `Only ${willQueue} of ${recipientCount} eligible customers can be queued now. This build queues at most ${queue.batchLimit} customers per batch. Run another batch for the rest.`
        : null,
    pricingSource: "https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/",
    disclaimer:
      "Planning estimate for the messages that will actually be queued, using the published rate for this business's country. Meta charges per delivered message by recipient country, so international recipients, taxes, volume tiers, free-entry-point windows and final charges can differ. Meta Billing Hub is the source of truth. BEYONDVYU does not bill, bundle or mark up these Meta fees.",
  };
}

export async function listWhatsAppConversations(businessId: string) {
  const contacts = await prisma.whatsAppContact.findMany({
    where: {
      businessId,
      OR: [{ lastInboundAt: { not: null } }, { lastOutboundAt: { not: null } }],
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
  if (contacts.length === 0) return [];

  const recent = await prisma.whatsAppMessage.findMany({
    where: { businessId, contactId: { in: contacts.map((c) => c.id) } },
    orderBy: { createdAt: "desc" },
    take: contacts.length * 3,
    select: {
      id: true,
      contactId: true,
      direction: true,
      status: true,
      bodyPreview: true,
      createdAt: true,
    },
  });
  const lastByContact = new Map<string, (typeof recent)[number]>();
  for (const message of recent) {
    if (message.contactId && !lastByContact.has(message.contactId)) {
      lastByContact.set(message.contactId, message);
    }
  }

  return contacts.map((contact) => {
    const lastInbound = contact.lastInboundAt?.getTime() || 0;
    const lastOutbound = contact.lastOutboundAt?.getTime() || 0;
    return {
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
      consentStatus: contact.consentStatus,
      marketingOptIn: contact.marketingOptIn,
      marketingOptOut: contact.marketingOptOut,
      lastInboundAt: contact.lastInboundAt,
      lastOutboundAt: contact.lastOutboundAt,
      serviceWindowOpen: Boolean(lastInbound && Date.now() - lastInbound <= SERVICE_WINDOW_MS),
      needsReply: Boolean(lastInbound && lastInbound > lastOutbound),
      lastMessage: lastByContact.get(contact.id) || null,
    };
  });
}

export async function listWhatsAppConversationMessages(
  businessId: string,
  contactId: string,
) {
  const contact = await prisma.whatsAppContact.findFirst({
    where: { id: contactId, businessId },
  });
  if (!contact) throw new WhatsAppServiceError("Contact not found.", 404, "CONTACT_NOT_FOUND");
  const messages = await prisma.whatsAppMessage.findMany({
    where: { businessId, contactId },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  const lastInbound = contact.lastInboundAt?.getTime() || 0;
  return {
    contact,
    messages,
    serviceWindowOpen: Boolean(lastInbound && Date.now() - lastInbound <= SERVICE_WINDOW_MS),
  };
}

export async function getPublicWhatsAppBusiness(slug: string) {
  const business = await prisma.business.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      primaryColor: true,
      country: true,
      whatsAppConnection: { select: { status: true, displayPhoneNumber: true } },
    },
  });
  if (!business) throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");
  return {
    name: business.name,
    slug: business.slug,
    logoUrl: business.logoUrl,
    primaryColor: business.primaryColor,
    country: business.country,
    whatsappConnected: business.whatsAppConnection?.status === "CONNECTED",
    displayPhoneNumber: business.whatsAppConnection?.displayPhoneNumber || null,
    whatsappNumber: business.whatsAppConnection?.displayPhoneNumber || null,
  };
}

export async function registerPublicWhatsAppOptIn(input: {
  businessSlug: string;
  phone: string;
  name?: string | null;
  consent: boolean;
  marketingConsent?: boolean;
  feedbackId?: string | null;
  source?: string;
  referrer?: string | null;
}) {
  if (input.consent !== true) {
    throw new WhatsAppServiceError(
      "Please tick the box to confirm you want WhatsApp messages from this business.",
      400,
      "CONSENT_REQUIRED",
    );
  }
  const business = await prisma.business.findUnique({
    where: { slug: input.businessSlug },
    select: { id: true, name: true },
  });
  if (!business) throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");

  if (input.feedbackId) {
    const feedback = await prisma.feedback.findFirst({
      where: { id: input.feedbackId, businessId: business.id },
      select: { id: true },
    });
    if (!feedback) {
      throw new WhatsAppServiceError("Feedback record not found.", 404, "FEEDBACK_NOT_FOUND");
    }
  }

  const contact = await upsertContactWithConsent({
    businessId: business.id,
    phone: input.phone,
    name: input.name,
    source: input.source || "public_optin_page",
    note: input.referrer
      ? `Customer submitted the public opt-in form (${input.referrer})`
      : "Customer submitted the public opt-in form",
    consentConfirmed: true,
    marketingConsent: input.marketingConsent === true,
    // The customer is submitting this form themselves, so this is a valid
    // customer-initiated opt-in even if they previously sent STOP.
    allowOptOutOverride: true,
  });

  if (input.feedbackId) {
    await prisma.feedback.updateMany({
      where: { id: input.feedbackId, businessId: business.id },
      data: {
        customerPhone: contact.phone,
        whatsappConsent: true,
        whatsappMarketingConsent: input.marketingConsent === true,
        whatsappConsentAt: new Date(),
      },
    });
  }

  const result = await triggerWhatsAppAutomations({
    businessId: business.id,
    trigger: "OPT_IN_RECEIVED",
    contactId: contact.id,
    context: { customerName: contact.name, feedbackId: input.feedbackId || null },
  });

  return { contactId: contact.id, automationsQueued: result.queued };
}

/**
 * A worker can stop after claiming a row but before writing the result (deploy,
 * crash, database blip). Those rows would otherwise stay PROCESSING forever.
 * If Meta already accepted the send we mark the row SENT; if a message row
 * exists but its state is unclear we stop and ask the owner to check Message
 * Activity before retrying, so a retry cannot silently duplicate a send.
 */
async function recoverStaleProcessingAutomations(now: Date): Promise<number> {
  const staleBefore = new Date(now.getTime() - 10 * 60 * 1000);
  const stale = await prisma.whatsAppAutomation.findMany({
    where: {
      status: "PROCESSING",
      OR: [
        { lastAttemptAt: { lt: staleBefore } },
        { lastAttemptAt: null, updatedAt: { lt: staleBefore } },
      ],
    },
    take: 100,
    select: { id: true },
  });
  if (stale.length === 0) return 0;

  const ids = stale.map((row) => row.id);
  const messages = await prisma.whatsAppMessage.findMany({
    where: { automationId: { in: ids }, direction: "OUTBOUND" },
    select: { automationId: true, status: true, metaMessageId: true },
  });
  const sentIds = new Set<string>();
  const uncertainIds = new Set<string>();
  for (const message of messages) {
    if (!message.automationId) continue;
    if (
      ["SENT", "DELIVERED", "READ"].includes(message.status) ||
      Boolean(message.metaMessageId)
    ) {
      sentIds.add(message.automationId);
    } else {
      uncertainIds.add(message.automationId);
    }
  }
  const retryIds = ids.filter((id) => !sentIds.has(id) && !uncertainIds.has(id));

  const operations = [];
  if (sentIds.size > 0) {
    operations.push(
      prisma.whatsAppAutomation.updateMany({
        where: { id: { in: Array.from(sentIds) }, status: "PROCESSING" },
        data: {
          status: "SENT",
          sentAt: now,
          error: null,
          nextAttemptAt: null,
          lastErrorCode: null,
          lastErrorClass: null,
          terminalReason: null,
        },
      }),
    );
  }
  if (uncertainIds.size > 0) {
    operations.push(
      prisma.whatsAppAutomation.updateMany({
        where: { id: { in: Array.from(uncertainIds) }, status: "PROCESSING" },
        data: {
          status: "FAILED",
          nextAttemptAt: null,
          error:
            "The worker stopped while sending this message. Check Message Activity before retrying so the customer does not receive it twice.",
          lastErrorCode: "WORKER_TIMEOUT",
          lastErrorClass: "TERMINAL",
          terminalReason: "SEND_STATE_UNKNOWN",
        },
      }),
    );
  }
  if (retryIds.length > 0) {
    operations.push(
      prisma.whatsAppAutomation.updateMany({
        where: { id: { in: retryIds }, status: "PROCESSING" },
        data: {
          status: "RETRYING",
          nextAttemptAt: now,
          error: "The worker stopped before this message was sent. Retrying safely.",
          lastErrorCode: "WORKER_TIMEOUT",
          lastErrorClass: "RETRYABLE",
          terminalReason: null,
        },
      }),
    );
  }
  if (operations.length > 0) await prisma.$transaction(operations);
  return stale.length;
}

export async function processDueWhatsAppAutomations(limit = 50): Promise<{
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  retried: number;
  recovered: number;
}> {
  const now = new Date();
  const recovered = await recoverStaleProcessingAutomations(now);
  const due = await prisma.whatsAppAutomation.findMany({
    where: {
      OR: [
        { status: "SCHEDULED", scheduledAt: { lte: now } },
        { status: "RETRYING", nextAttemptAt: { lte: now } },
      ],
    },
    orderBy: [{ scheduledAt: "asc" }, { nextAttemptAt: "asc" }],
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let retried = 0;

  for (const automation of due) {
    const claimed = await prisma.whatsAppAutomation.updateMany({
      where: { id: automation.id, status: automation.status },
      data: {
        status: "PROCESSING",
        attempts: { increment: 1 },
        lastAttemptAt: now,
      },
    });
    if (claimed.count === 0) continue;

    const attempt = automation.attempts + 1;
    const maxAttempts = Math.max(1, automation.maxAttempts || 3);

    try {
      await sendTemplateToContact({
        businessId: automation.businessId,
        contactId: automation.contactId,
        templateId: automation.templateId,
        variables: automation.variables,
        headerVariables: automation.headerVariables,
        mediaUrl: automation.mediaUrl || undefined,
        mediaType: (automation.mediaType as "IMAGE" | "DOCUMENT" | null) || undefined,
        documentFilename: automation.mediaFilename || undefined,
        mediaAssetId: automation.mediaAssetId || undefined,
        carouselMediaAssetIds: Array.isArray(automation.carouselMedia)
          ? (automation.carouselMedia as any[])
              .map((entry) => String(entry?.assetId || "").trim())
              .filter(Boolean)
          : undefined,
        attribution: {
          campaignBatchId: automation.batchId,
          automationRuleId: automation.automationRuleId,
          automationId: automation.id,
        },
      });
      await prisma.whatsAppAutomation.update({
        where: { id: automation.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          error: null,
          nextAttemptAt: null,
          lastErrorCode: null,
          lastErrorClass: null,
          terminalReason: null,
        },
      });
      sent++;
    } catch (err: any) {
      const failure = classifyWhatsAppSendError(err);
      const errorMessage = String(err?.message || "Send failed").slice(0, 1000);
      const terminal = failure.action === "SKIP" || failure.action === "FAIL" || failure.action === "ACTION_REQUIRED";
      const canRetry = failure.action === "RETRY" && attempt < maxAttempts;

      if (failure.action === "SKIP") {
        await prisma.whatsAppAutomation.update({
          where: { id: automation.id },
          data: {
            status: "SKIPPED",
            error: errorMessage,
            nextAttemptAt: null,
            lastErrorCode: failure.code,
            lastErrorClass: "TERMINAL",
            terminalReason: failure.terminalReason,
          },
        });
        skipped++;
      } else if (canRetry) {
        await prisma.whatsAppAutomation.update({
          where: { id: automation.id },
          data: {
            status: "RETRYING",
            error: errorMessage,
            nextAttemptAt: new Date(Date.now() + retryDelayMs(attempt)),
            lastErrorCode: failure.code,
            lastErrorClass: "RETRYABLE",
            terminalReason: null,
          },
        });
        retried++;
      } else {
        await prisma.whatsAppAutomation.update({
          where: { id: automation.id },
          data: {
            status: "FAILED",
            error: errorMessage,
            nextAttemptAt: null,
            lastErrorCode: failure.code,
            lastErrorClass: terminal ? "TERMINAL" : "RETRYABLE",
            terminalReason:
              failure.terminalReason ||
              (failure.action === "RETRY" ? "RETRY_EXHAUSTED" : "META_SEND_ERROR"),
          },
        });
        failed++;
      }
    }
  }

  return { processed: due.length, sent, failed, skipped, retried, recovered };
}

/**
 * A failed row can be manually retried after the owner fixes the cause
 * (for example adding funds in Meta Billing). Consent/template skips are not
 * retried here because the cause is usually not something a button can fix.
 */
export async function retryWhatsAppAutomation(businessId: string, automationId: string) {
  const automation = await prisma.whatsAppAutomation.findFirst({
    where: { id: automationId, businessId },
  });
  if (!automation) throw new WhatsAppServiceError("Scheduled message not found.", 404, "NOT_FOUND");
  if (automation.status !== "FAILED") {
    throw new WhatsAppServiceError(
      "Only a failed message can be retried. Retrying scheduled or skipped messages is not allowed.",
      409,
      "NOT_RETRYABLE",
    );
  }
  return prisma.whatsAppAutomation.update({
    where: { id: automation.id },
    data: {
      status: "SCHEDULED",
      scheduledAt: new Date(),
      nextAttemptAt: null,
      attempts: 0,
      error: null,
      lastErrorCode: null,
      lastErrorClass: null,
      terminalReason: null,
    },
  });
}

/* -------------------------------------------------------------------------- */
/* Owner-facing overview                                                      */
/* -------------------------------------------------------------------------- */

function startOfMonthUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

function messageCategory(message: { pricing: unknown; templateCategory: string | null; messageType: string }) {
  const pricing = (message.pricing || {}) as any;
  const raw = pricing.category || message.templateCategory || (message.messageType === "TEXT" ? "SERVICE" : "");
  const value = String(raw || "").toUpperCase();
  return ["MARKETING", "UTILITY", "AUTHENTICATION", "SERVICE"].includes(value) ? value : null;
}

/**
 * Estimate this month's Meta charge from delivery webhooks. This is not a
 * substitute for Meta's invoice: taxes, volume tiers, free entry point windows,
 * and settlement timing live only in Meta Billing Hub. It exists so the owner
 * can see roughly what their own Meta account is spending without BEYONDVYU
 * ever paying or marking up the bill.
 */
async function estimateMetaSpend(businessId: string, country: string | null) {
  const monthStart = startOfMonthUtc();
  const pricingProfile = getWhatsAppPricing(country);
  const messages = await prisma.whatsAppMessage.findMany({
    where: {
      businessId,
      direction: "OUTBOUND",
      status: { in: ["DELIVERED", "READ"] },
      createdAt: { gte: monthStart },
    },
    select: { pricing: true, templateCategory: true, messageType: true },
    take: 20000,
  });

  const rates = (pricingProfile.perDeliveredMessage as Record<string, number>) || {};
  const byCategory: Record<string, { deliveredBillable: number; deliveredFree: number; estimated: number }> = {};
  let estimatedSpend = 0;
  let deliveredBillable = 0;
  let deliveredFree = 0;

  for (const message of messages) {
    const category = messageCategory(message);
    if (!category) continue;
    const pricing = (message.pricing || {}) as any;
    const bucket = (byCategory[category] ||= { deliveredBillable: 0, deliveredFree: 0, estimated: 0 });

    // Meta marks messages in the free service tier or a free entry point window
    // with billable: false. Treat unknown as billable only when a rate exists.
    if (pricing.billable === false || pricing.type === "free_customer_service") {
      deliveredFree++;
      bucket.deliveredFree++;
      continue;
    }
    const rate = rates[category];
    if (typeof rate !== "number") continue;
    deliveredBillable++;
    bucket.deliveredBillable++;
    bucket.estimated += rate;
    estimatedSpend += rate;
  }

  return {
    currency: pricingProfile.currency,
    ratesEffectiveFrom: pricingProfile.effectiveFrom,
    ratesVerifiedOn: pricingProfile.verifiedOn,
    monthStart: monthStart.toISOString(),
    estimatedSpend: Number(estimatedSpend.toFixed(4)),
    deliveredBillable,
    deliveredFree,
    byCategory,
    sourceOfTruthUrl: "https://business.facebook.com/billing_hub/accounts/",
    disclaimer:
      "Estimated from delivered-message webhooks using Meta's published rates for this business country. Taxes, volume tiers, free entry point windows, and settlement are calculated by Meta. Your actual invoice is in Meta Billing Hub. BEYONDVYU does not bill, bundle, or mark up Meta message fees.",
  };
}

export async function getWhatsAppOverview(businessId: string) {
  const [
    business,
    connection,
    templates,
    contactsCount,
    optedInCount,
    marketingOptedInCount,
    contactList,
    messages,
    automations,
    automationRules,
  ] = await Promise.all([
      prisma.business.findUnique({
        where: { id: businessId },
        select: { id: true, name: true, slug: true, country: true, currency: true },
      }),
      prisma.whatsAppConnection.findUnique({ where: { businessId } }),
      prisma.whatsAppTemplate.findMany({
        where: { businessId },
        orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
        take: 100,
      }),
      prisma.whatsAppContact.count({ where: { businessId } }),
      prisma.whatsAppContact.count({ where: { businessId, consentStatus: "OPTED_IN" } }),
      prisma.whatsAppContact.count({
        where: { businessId, consentStatus: "OPTED_IN", marketingOptIn: true, marketingOptOut: false },
      }),
      prisma.whatsAppContact.findMany({
        where: { businessId },
        orderBy: { updatedAt: "desc" },
        take: 200,
      }),
      prisma.whatsAppMessage.findMany({
        where: { businessId },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { contact: { select: { id: true, phone: true, name: true } } },
      }),
      prisma.whatsAppAutomation.findMany({
        where: { businessId },
        orderBy: { scheduledAt: "desc" },
        take: 20,
        include: {
          contact: { select: { id: true, phone: true, name: true } },
          template: { select: { id: true, name: true, status: true } },
        },
      }),
      prisma.whatsAppAutomationRule.findMany({
        where: { businessId },
        orderBy: { createdAt: "desc" },
        include: {
          template: {
            select: {
              id: true,
              name: true,
              status: true,
              category: true,
              useCase: true,
              parameterCount: true,
              headerParameterCount: true,
            },
          },
        },
      }),
    ]);

  if (!business) throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");

  const [outboundSent, deliveredOnly, read, failed, inbound, pendingRetries, firstDelivery, lastDelivery, lastRead] =
    await Promise.all([
      prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "SENT" } }),
      prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "DELIVERED" } }),
      prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "READ" } }),
      prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "FAILED" } }),
      prisma.whatsAppMessage.count({ where: { businessId, direction: "INBOUND" } }),
      prisma.whatsAppAutomation.count({
        where: { businessId, status: { in: ["RETRYING", "FAILED"] } },
      }),
      prisma.whatsAppMessage.findFirst({
        where: {
          businessId,
          direction: "OUTBOUND",
          status: { in: ["DELIVERED", "READ"] },
        },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true, deliveredAt: true },
      }),
      prisma.whatsAppMessage.findFirst({
        where: {
          businessId,
          direction: "OUTBOUND",
          status: { in: ["DELIVERED", "READ"] },
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, deliveredAt: true },
      }),
      prisma.whatsAppMessage.findFirst({
        where: { businessId, direction: "OUTBOUND", status: "READ" },
        orderBy: { readAt: "desc" },
        select: { readAt: true },
      }),
    ]);

  const delivered = deliveredOnly + read;
  const pricing = getWhatsAppPricing(business.country);
  const metaBilling = await estimateMetaSpend(businessId, business.country);
  const approvedTemplates = templates.filter((template) => template.status === "APPROVED").length;
  const paymentProblem = isPaymentErrorText(connection?.lastError);
  const readiness = {
    connected: connection?.status === "CONNECTED",
    numberRegistered: connection?.numberRegistered === true,
    webhookSubscribed: connection?.webhookSubscribed === true,
    approvedTemplate: approvedTemplates > 0,
    optedInContact: optedInCount > 0,
    billingHealthy: Boolean(connection) && !paymentProblem,
    deliveryProof: delivered > 0,
  };

  return {
    business,
    connection: serializeConnection(connection),
    templates,
    contacts: {
      total: contactsCount,
      optedIn: optedInCount,
      marketingOptedIn: marketingOptedInCount,
      list: contactList,
    },
    messages,
    automations,
    automationRules,
    readiness,
    deliveryProof: {
      delivered,
      read,
      firstDeliveredAt: firstDelivery?.deliveredAt || firstDelivery?.createdAt || null,
      lastDeliveredAt: lastDelivery?.deliveredAt || lastDelivery?.createdAt || null,
      lastReadAt: lastRead?.readAt || null,
      source: "Meta message-status webhooks",
      note:
        delivered > 0
          ? "Delivery is only shown after Meta's webhook reports DELIVERED or READ. It is not inferred from an accepted API request."
          : "No Meta-confirmed delivery yet. A queued or SENT message is not proof of delivery.",
    },
    stats: {
      outboundSent,
      delivered,
      deliveredOnly,
      read,
      failed,
      inbound,
      pendingRetries,
    },
    pricing,
    billing: {
      meta: metaBilling,
      platform: {
        note:
          "Your BEYONDVYU subscription is billed separately by BEYONDVYU through the billing portal. Meta message charges are never included in, marked up by, or paid by BEYONDVYU.",
        manageUrl: "/dashboard/billing",
        metaBillingUrl: "https://business.facebook.com/billing_hub/accounts/",
        metaManagerUrl: "https://business.facebook.com/wa/manage/home/",
      },
    },
  };
}

type WhatsAppAnalyticsGroup = {
  key: string;
  kind: "CAMPAIGN" | "AUTOMATION";
  id: string;
  name: string;
  templateName: string | null;
  submitted: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  recipients: Set<string>;
  responders: Set<string>;
  responses: number;
  firstSendAt: Date | null;
  lastSendAt: Date | null;
  firstSendByContact: Map<string, Date>;
};

function emptyAnalyticsGroup(input: {
  key: string;
  kind: "CAMPAIGN" | "AUTOMATION";
  id: string;
  name: string;
  templateName: string | null;
}): WhatsAppAnalyticsGroup {
  return {
    ...input,
    submitted: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    pending: 0,
    recipients: new Set(),
    responders: new Set(),
    responses: 0,
    firstSendAt: null,
    lastSendAt: null,
    firstSendByContact: new Map(),
  };
}

function analyticsGroupResult(group: WhatsAppAnalyticsGroup) {
  const submitted = Math.max(group.submitted, 0);
  const deliveredOrRead = group.delivered + group.read;
  return {
    key: group.key,
    kind: group.kind,
    id: group.id,
    name: group.name,
    templateName: group.templateName,
    submitted,
    sent: group.sent,
    delivered: deliveredOrRead,
    deliveredOnly: group.delivered,
    read: group.read,
    failed: group.failed,
    pending: group.pending,
    recipients: group.recipients.size,
    responders: group.responders.size,
    responses: group.responses,
    deliveryRate: submitted > 0 ? Number((deliveredOrRead / submitted).toFixed(4)) : null,
    readRate: submitted > 0 ? Number((group.read / submitted).toFixed(4)) : null,
    responseRate:
      group.recipients.size > 0 ? Number((group.responders.size / group.recipients.size).toFixed(4)) : null,
    firstSendAt: group.firstSendAt,
    lastSendAt: group.lastSendAt,
  };
}

/**
 * Per-campaign and per-rule delivery/read/response analytics. "Response" means
 * a unique recipient sent an inbound message in the seven days after their
 * first attributed send. It is not a review, appointment, order or revenue.
 */
export async function getWhatsAppAnalytics(businessId: string, days = 30) {
  const safeDays = Math.max(1, Math.min(365, Math.floor(Number(days) || 30)));
  const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const responseWindowMs = 7 * 24 * 60 * 60 * 1000;

  const [messages, inboundMessages, rules, retryQueue] = await Promise.all([
    prisma.whatsAppMessage.findMany({
      where: { businessId, direction: "OUTBOUND", createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      take: 20000,
      select: {
        id: true,
        status: true,
        contactId: true,
        campaignBatchId: true,
        automationRuleId: true,
        templateName: true,
        createdAt: true,
      },
    }),
    prisma.whatsAppMessage.findMany({
      where: { businessId, direction: "INBOUND", createdAt: { gte: since } },
      orderBy: { createdAt: "asc" },
      take: 20000,
      select: { contactId: true, createdAt: true, bodyPreview: true },
    }),
    prisma.whatsAppAutomationRule.findMany({
      where: { businessId },
      select: { id: true, name: true, trigger: true },
    }),
    prisma.whatsAppAutomation.findMany({
      where: { businessId, status: { in: ["RETRYING", "FAILED", "SKIPPED"] } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      include: {
        contact: { select: { id: true, name: true, phone: true } },
        template: { select: { id: true, name: true } },
      },
    }),
  ]);

  const inboundByContact = new Map<string, Date[]>();
  for (const message of inboundMessages) {
    if (!message.contactId) continue;
    // STOP/START are consent controls, not engagement. Counting them as a
    // "response" would inflate campaign response rates and mislead the owner.
    if (isWhatsAppConsentControlMessage(message.bodyPreview)) continue;
    const list = inboundByContact.get(message.contactId) || [];
    list.push(message.createdAt);
    inboundByContact.set(message.contactId, list);
  }

  const ruleNames = new Map(rules.map((rule) => [rule.id, rule.name]));
  const groups = new Map<string, WhatsAppAnalyticsGroup>();

  for (const message of messages) {
    let key: string | null = null;
    let kind: "CAMPAIGN" | "AUTOMATION" = "CAMPAIGN";
    let id = "";
    let name = "";
    if (message.campaignBatchId) {
      key = `campaign:${message.campaignBatchId}`;
      kind = "CAMPAIGN";
      id = message.campaignBatchId;
      name = message.templateName || "Campaign";
    } else if (message.automationRuleId) {
      key = `rule:${message.automationRuleId}`;
      kind = "AUTOMATION";
      id = message.automationRuleId;
      name = ruleNames.get(message.automationRuleId) || "Deleted automation";
    }
    if (!key) continue;

    const group =
      groups.get(key) ||
      emptyAnalyticsGroup({
        key,
        kind,
        id,
        name,
        templateName: message.templateName,
      });
    groups.set(key, group);

    group.submitted++;
    if (message.status === "DELIVERED") group.delivered++;
    else if (message.status === "READ") group.read++;
    else if (message.status === "FAILED") group.failed++;
    else if (message.status === "SENT") group.sent++;
    else group.pending++;

    if (message.contactId) {
      group.recipients.add(message.contactId);
      const previous = group.firstSendByContact.get(message.contactId);
      if (!previous || message.createdAt < previous) {
        group.firstSendByContact.set(message.contactId, message.createdAt);
      }
    }
    if (!group.firstSendAt || message.createdAt < group.firstSendAt) group.firstSendAt = message.createdAt;
    if (!group.lastSendAt || message.createdAt > group.lastSendAt) group.lastSendAt = message.createdAt;
  }

  for (const group of groups.values()) {
    for (const [contactId, firstSendAt] of group.firstSendByContact) {
      const replies = inboundByContact.get(contactId) || [];
      const inWindow = replies.filter((createdAt) => {
        const delta = createdAt.getTime() - firstSendAt.getTime();
        return delta >= 0 && delta <= responseWindowMs;
      });
      if (inWindow.length > 0) group.responders.add(contactId);
      group.responses += inWindow.length;
    }
  }

  const allGroups = Array.from(groups.values());
  const campaigns = allGroups
    .filter((group) => group.kind === "CAMPAIGN")
    .sort((a, b) => (b.lastSendAt?.getTime() || 0) - (a.lastSendAt?.getTime() || 0))
    .map(analyticsGroupResult);
  const automations = allGroups
    .filter((group) => group.kind === "AUTOMATION")
    .sort((a, b) => (b.lastSendAt?.getTime() || 0) - (a.lastSendAt?.getTime() || 0))
    .map(analyticsGroupResult);

  const summary = allGroups.reduce(
    (acc, group) => {
      acc.submitted += group.submitted;
      acc.sent += group.sent;
      acc.delivered += group.delivered + group.read;
      acc.read += group.read;
      acc.failed += group.failed;
      acc.pending += group.pending;
      acc.recipients += group.recipients.size;
      acc.responders += group.responders.size;
      acc.responses += group.responses;
      return acc;
    },
    {
      submitted: 0,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
      pending: 0,
      recipients: 0,
      responders: 0,
      responses: 0,
    },
  );

  return {
    range: { days: safeDays, from: since.toISOString(), to: new Date().toISOString() },
    definition: {
      delivered: "Meta webhook reported DELIVERED or READ.",
      read: "Meta webhook reported READ.",
      response:
        "A unique recipient sent an inbound message within 7 days of the first attributed send. This is a WhatsApp reply, not a Google review or a purchase.",
      attribution:
        "Campaigns are grouped by batch ID; event automations by rule ID. Manual one-off template sends are not included in these groups.",
    },
    summary: {
      ...summary,
      deliveryRate: summary.submitted > 0 ? Number((summary.delivered / summary.submitted).toFixed(4)) : null,
      readRate: summary.submitted > 0 ? Number((summary.read / summary.submitted).toFixed(4)) : null,
      responseRate:
        summary.recipients > 0 ? Number((summary.responders / summary.recipients).toFixed(4)) : null,
    },
    campaigns,
    automations,
    retryQueue: retryQueue.map((row) => ({
      id: row.id,
      status: row.status,
      attempts: row.attempts,
      maxAttempts: row.maxAttempts,
      nextAttemptAt: row.nextAttemptAt,
      lastAttemptAt: row.lastAttemptAt,
      lastErrorCode: row.lastErrorCode,
      lastErrorClass: row.lastErrorClass,
      terminalReason: row.terminalReason,
      error: row.error,
      purpose: row.purpose,
      batchId: row.batchId,
      contact: row.contact,
      template: row.template,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  };
}

export async function listReplySnippets(businessId: string) {
  return prisma.whatsAppReplySnippet.findMany({
    where: { businessId },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });
}

export async function createReplySnippet(input: {
  businessId: string;
  title: string;
  body: string;
  createdBy?: string | null;
}) {
  const title = String(input.title || "").trim();
  const body = String(input.body || "").trim();
  if (!title) throw new WhatsAppServiceError("Add a short snippet title.", 400, "INVALID_SNIPPET");
  if (!body) throw new WhatsAppServiceError("Add the reply text.", 400, "INVALID_SNIPPET");
  if (title.length > 80) throw new WhatsAppServiceError("Snippet title is too long.", 400, "INVALID_SNIPPET");
  if (body.length > 4000) {
    throw new WhatsAppServiceError("Snippet text must be 4,000 characters or fewer.", 400, "INVALID_SNIPPET");
  }
  return prisma.whatsAppReplySnippet.create({
    data: {
      businessId: input.businessId,
      title,
      body,
      createdBy: input.createdBy || null,
    },
  });
}

export async function updateReplySnippet(input: {
  businessId: string;
  snippetId: string;
  title?: string;
  body?: string;
}) {
  const snippet = await prisma.whatsAppReplySnippet.findFirst({
    where: { id: input.snippetId, businessId: input.businessId },
  });
  if (!snippet) throw new WhatsAppServiceError("Reply snippet not found.", 404, "NOT_FOUND");
  const title = input.title === undefined ? snippet.title : String(input.title || "").trim();
  const body = input.body === undefined ? snippet.body : String(input.body || "").trim();
  if (!title || !body) throw new WhatsAppServiceError("Snippet title and text are required.", 400, "INVALID_SNIPPET");
  if (body.length > 4000) {
    throw new WhatsAppServiceError("Snippet text must be 4,000 characters or fewer.", 400, "INVALID_SNIPPET");
  }
  return prisma.whatsAppReplySnippet.update({
    where: { id: snippet.id },
    data: { title: title.slice(0, 80), body },
  });
}

export async function deleteReplySnippet(businessId: string, snippetId: string) {
  const snippet = await prisma.whatsAppReplySnippet.findFirst({
    where: { id: snippetId, businessId },
    select: { id: true },
  });
  if (!snippet) throw new WhatsAppServiceError("Reply snippet not found.", 404, "NOT_FOUND");
  await prisma.whatsAppReplySnippet.delete({ where: { id: snippet.id } });
  return { deleted: true };
}

export async function listBusinessContacts(businessId: string) {
  return prisma.whatsAppContact.findMany({
    where: { businessId },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
}
