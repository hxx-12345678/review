import { randomUUID } from "crypto";
import { prisma } from "../../config/database";
import { getEnv } from "../../config/env";
import { decrypt, encrypt } from "../../utils/encryption";
import { normalizePhoneNumber } from "../../utils/phone";
import {
  createMessageTemplate,
  exchangeEmbeddedSignupCode,
  getBusinessPhoneNumber,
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

export class WhatsAppServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = "WHATSAPP_ERROR") {
    super(message);
    this.name = "WhatsAppServiceError";
    this.status = status;
    this.code = code;
  }
}

const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

const META_PAYMENT_ERROR_MESSAGE =
  "Meta payment issue: add or top up your payment method in Meta Billing to resume WhatsApp messages (error 131042).";

function isPaymentEligibilityError(err: any): boolean {
  return (
    String(err?.code ?? "") === "131042" ||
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
    verifiedOn: "2026-11-17",
    freeServiceMessagesPerMonth: 1000,
    perDeliveredMessage: {
      MARKETING: 0.8631,
      UTILITY: 0.1150,
      AUTHENTICATION: 0.1150,
      SERVICE: 0.1150,
      AUTHENTICATION_INTERNATIONAL: 2.4971,
    },
    source: "https://developers.facebook.com/docs/whatsapp/pricing",
  },
  other: {
    currency: null,
    source: "https://developers.facebook.com/docs/whatsapp/pricing",
  },
} as const;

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

  const [phone, waba] = await Promise.all([
    getBusinessPhoneNumber(phoneNumberId, token),
    getWaba(wabaId, token).catch(() => null),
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

  const [phone, waba] = await Promise.all([
    getBusinessPhoneNumber(connection.phoneNumberId, token),
    getWaba(connection.wabaId, token).catch(() => null),
  ]);

  const connectionStatus =
    !phone.status || phone.status === "CONNECTED" ? "CONNECTED" : "NEEDS_ATTENTION";

  const updated = await prisma.whatsAppConnection.update({
    where: { id: connection.id },
    data: {
      displayPhoneNumber: phone.display_phone_number || connection.displayPhoneNumber,
      verifiedName: phone.verified_name || connection.verifiedName,
      qualityRating: phone.quality_rating || connection.qualityRating,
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

function templateHeaderFormat(components: unknown[] | undefined): string | null {
  const header = getMetaComponent(components, "HEADER");
  return header?.format ? String(header.format).toUpperCase() : null;
}

function templateHasCarousel(components: unknown[] | undefined): boolean {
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

async function businessDefaultCountry(businessId: string): Promise<"IN" | "US"> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { country: true },
  });
  return business?.country === "US" ? "US" : "IN";
}

export function normalizeWhatsAppPhone(raw: string, country: "IN" | "US"): string {
  const normalized = normalizePhoneNumber(raw, country);
  if (!normalized.isValid) {
    throw new WhatsAppServiceError("Enter a valid mobile number with country code.", 400, "INVALID_PHONE");
  }
  return normalized.digits;
}

export async function upsertContactWithConsent(input: {
  businessId: string;
  phone: string;
  name?: string | null;
  source?: string;
  note?: string | null;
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
    },
    update: {
      name: input.name?.trim() || undefined,
      consentStatus: "OPTED_IN",
      consentSource: input.source || "owner_attested",
      consentAt: now,
      optOutAt: null,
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
): unknown[] {
  if (templateHasCarousel(template.components as unknown[])) {
    throw new WhatsAppServiceError(
      "Carousel templates need one image or video per card and are not supported by this send endpoint yet. Send this template from WhatsApp Manager, or use a single-image template.",
      409,
      "CAROUSEL_NOT_SUPPORTED",
    );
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
  const components = buildSendComponents(
    template,
    variables,
    headerVariables,
    {
      mediaId: input.mediaId,
      mediaType: input.mediaType,
      mediaUrl: input.mediaUrl,
      documentFilename: input.documentFilename,
    },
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
      status: "QUEUED",
      bodyPreview: renderPreview(template.bodyText, variables),
      metadata: (input.mediaId || input.mediaUrl)
        ? {
            mediaId: input.mediaId,
            mediaType: input.mediaType,
            mediaUrl: input.mediaUrl,
            documentFilename: input.documentFilename,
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
    throw new WhatsAppServiceError(errorMessage, 502, "SEND_FAILED");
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
    throw new WhatsAppServiceError(err?.message || "WhatsApp send failed", 502, "SEND_FAILED");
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
      return new Date().toLocaleDateString(context.business.country === "US" ? "en-US" : "en-IN", {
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
  if (templateHasCarousel(template.components as unknown[])) {
    throw new WhatsAppServiceError(
      "Carousel templates need a separate image or video for each card. Automations cannot provide per-card media yet.",
      409,
      "CAROUSEL_AUTOMATION_NOT_SUPPORTED",
    );
  }

  const isMediaTemplate = headerFormat === "IMAGE" || headerFormat === "DOCUMENT";
  const mediaUrl = String(input.mediaUrl || "").trim();
  let mediaType: "IMAGE" | "DOCUMENT" | null = null;

  if (isMediaTemplate) {
    if (!mediaUrl) {
      throw new WhatsAppServiceError(
        `This template has a ${headerFormat.toLowerCase()} header. Add a public HTTPS link to the ${headerFormat === "DOCUMENT" ? "PDF" : "image"} for this automation.`,
        400,
        "MEDIA_REQUIRED",
      );
    }
    if (!/^https:\/\//i.test(mediaUrl)) {
      throw new WhatsAppServiceError(
        "Automation media must be a public HTTPS URL that Meta can download.",
        400,
        "INVALID_MEDIA_URL",
      );
    }
    mediaType = headerFormat as "IMAGE" | "DOCUMENT";
  } else if (mediaUrl) {
    throw new WhatsAppServiceError(
      "This template has no image or document header. Remove the media URL.",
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
    if (templateHasCarousel(template.components as unknown[])) continue;

    const headerFormat = templateHeaderFormat(template.components as unknown[]);
    const needsMedia = headerFormat === "IMAGE" || headerFormat === "DOCUMENT";
    if (needsMedia && !rule.mediaUrl) continue;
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
          purpose: template.useCase || "CUSTOM",
          scheduledAt: new Date(Date.now() + rule.delayMinutes * 60_000),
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
  scheduledAt: Date;
  variableMap?: unknown;
  headerVariableMap?: unknown;
  createdBy?: string;
}) {
  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: input.templateId, businessId: input.businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError("Only approved templates can be sent.", 409, "TEMPLATE_NOT_APPROVED");
  }
  if (templateHasCarousel(template.components as unknown[])) {
    throw new WhatsAppServiceError(
      "Carousel templates need a separate image or video for each card. Broadcasts cannot provide per-card media yet.",
      409,
      "CAROUSEL_CAMPAIGN_NOT_SUPPORTED",
    );
  }
  if (["IMAGE", "DOCUMENT"].includes(templateHeaderFormat(template.components as unknown[]) || "")) {
    throw new WhatsAppServiceError(
      "Broadcasts cannot attach a different image or PDF for every recipient yet. Send this media template individually from Send & Broadcast.",
      409,
      "MEDIA_CAMPAIGN_NOT_SUPPORTED",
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

  if (!Number.isFinite(input.scheduledAt.getTime())) {
    throw new WhatsAppServiceError("Choose a valid schedule date and time.", 400, "INVALID_SCHEDULE");
  }
  if (input.scheduledAt.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) {
    throw new WhatsAppServiceError("Schedules can be at most one year ahead.", 400, "INVALID_SCHEDULE");
  }

  const contacts = await prisma.whatsAppContact.findMany({
    where: {
      businessId: input.businessId,
      consentStatus: "OPTED_IN",
      ...(audience === "MARKETING_OPT_IN" ? { marketingOptIn: true, marketingOptOut: false } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  if (contacts.length === 0) {
    throw new WhatsAppServiceError(
      "No customers match this audience yet. Add contacts or collect opt-ins first.",
      409,
      "EMPTY_AUDIENCE",
    );
  }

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
  return {
    batchId,
    queued: rows.length,
    firstSendAt: rows[0]?.scheduledAt,
    lastSendAt: rows[rows.length - 1]?.scheduledAt,
    audience,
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

export async function processDueWhatsAppAutomations(limit = 50): Promise<{
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
}> {
  const due = await prisma.whatsAppAutomation.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    orderBy: { scheduledAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const automation of due) {
    const claimed = await prisma.whatsAppAutomation.updateMany({
      where: { id: automation.id, status: "SCHEDULED" },
      data: { status: "PROCESSING" },
    });
    if (claimed.count === 0) continue;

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
      });
      await prisma.whatsAppAutomation.update({
        where: { id: automation.id },
        data: { status: "SENT", sentAt: new Date(), error: null },
      });
      sent++;
    } catch (err: any) {
      const isSkip =
        err?.code === "CONSENT_REQUIRED" ||
        err?.code === "MARKETING_OPT_OUT" ||
        err?.code === "TEMPLATE_NOT_APPROVED" ||
        err?.code === "MEDIA_REQUIRED";
      await prisma.whatsAppAutomation.update({
        where: { id: automation.id },
        data: {
          status: isSkip ? "SKIPPED" : "FAILED",
          error: err?.message || "Send failed",
        },
      });
      if (isSkip) skipped++;
      else failed++;
    }
  }

  return { processed: due.length, sent, failed, skipped };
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
async function estimateMetaSpend(businessId: string, currency: string | null) {
  const monthStart = startOfMonthUtc();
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

  const rates = (WHATSAPP_PRICING.india.perDeliveredMessage as Record<string, number>) || {};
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
    if (currency !== "INR" || typeof rate !== "number") continue;
    deliveredBillable++;
    bucket.deliveredBillable++;
    bucket.estimated += rate;
    estimatedSpend += rate;
  }

  return {
    currency,
    monthStart: monthStart.toISOString(),
    estimatedSpend: Number(estimatedSpend.toFixed(4)),
    deliveredBillable,
    deliveredFree,
    byCategory,
    sourceOfTruthUrl: "https://business.facebook.com/billing_hub/accounts/",
    disclaimer:
      "Estimated from delivered-message webhooks using Meta's published India rates. Taxes, volume tiers, free entry point windows, and settlement are calculated by Meta. Your actual invoice is in Meta Billing Hub.",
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

  const [outboundSent, delivered, read, failed, inbound] = await Promise.all([
    prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "SENT" } }),
    prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "DELIVERED" } }),
    prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "READ" } }),
    prisma.whatsAppMessage.count({ where: { businessId, direction: "OUTBOUND", status: "FAILED" } }),
    prisma.whatsAppMessage.count({ where: { businessId, direction: "INBOUND" } }),
  ]);

  const pricing =
    business.country === "IN"
      ? WHATSAPP_PRICING.india
      : { ...WHATSAPP_PRICING.other, effectiveFrom: null, verifiedOn: null };
  const metaBilling = await estimateMetaSpend(businessId, pricing.currency);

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
    stats: { outboundSent, delivered, read, failed, inbound },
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

export async function listBusinessContacts(businessId: string) {
  return prisma.whatsAppContact.findMany({
    where: { businessId },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
}
