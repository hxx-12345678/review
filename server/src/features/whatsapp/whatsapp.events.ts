import crypto from "crypto";
import { prisma } from "../../config/database";
import { getEnv } from "../../config/env";
import { decrypt, encrypt } from "../../utils/encryption";
import { WhatsAppServiceError } from "./whatsapp.errors";
import {
  buildReviewUrl,
  buildSendComponents,
  normalizeWhatsAppPhone,
  templateHasCarousel,
  templateHeaderFormat,
} from "./whatsapp.service";
import { getWhatsAppMediaAsset } from "./whatsapp.media";
import { localeFor, toCountryCode } from "../../utils/regions";

/**
 * Signed external events -> approved WhatsApp templates.
 *
 * This is intentionally not a general workflow builder. A caller sends one
 * event (for example `order.delivered`), one active mapping selects one
 * approved template, and variable mappings read values from the event payload.
 * Every event carries an idempotency key so a retried delivery cannot send the
 * same WhatsApp message twice.
 */

export const EVENT_VARIABLE_TYPES = ["TOKEN", "TEXT", "EVENT"] as const;
export type EventVariableType = (typeof EVENT_VARIABLE_TYPES)[number];
export interface EventVariableMapping {
  type: EventVariableType;
  value: string;
}

export const EVENT_VARIABLE_TOKENS = [
  "CUSTOMER_NAME",
  "BUSINESS_NAME",
  "REVIEW_URL",
  "DATE",
] as const;

const MAX_VARIABLES = 10;
const MAX_CLOCK_SKEW_SECONDS = 5 * 60;
// A PROCESSING claim older than this is treated as a crashed worker and can be
// reclaimed by a retry with the same idempotency key.
const STALE_PROCESSING_MS = 15 * 60_000;

type EventHeaders = Record<string, string | string[] | undefined>;

function headerValue(headers: EventHeaders, name: string): string {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return String(value || "").trim();
}

function sha256(value: Buffer | string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function newSigningSecret(): string {
  return `whsec_${crypto.randomBytes(32).toString("hex")}`;
}

export function signEventPayload(secret: string, timestamp: string, rawBody: Buffer | string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  if (!left.length || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function publicSource(source: {
  id: string;
  name: string;
  active: boolean;
  lastUsedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: source.id,
    name: source.name,
    active: source.active,
    lastUsedAt: source.lastUsedAt,
    createdAt: source.createdAt,
  };
}

export async function createEventSource(input: {
  businessId: string;
  name: string;
  createdBy?: string | null;
  /** Internal flag for the system-managed CSV / Excel import source. */
  system?: boolean;
}) {
  const name = String(input.name || "").trim();
  if (!name) {
    throw new WhatsAppServiceError("Name the integration.", 400, "INVALID_NAME");
  }
  if (!input.system && name.toLowerCase() === "csv / excel import") {
    throw new WhatsAppServiceError(
      "This name is reserved for the CSV / Excel import source. Choose a different name.",
      400,
      "RESERVED_SOURCE_NAME",
    );
  }
  const secret = newSigningSecret();
  const encrypted = encrypt(secret);
  const source = await prisma.whatsAppEventSource.create({
    data: {
      businessId: input.businessId,
      name: name.slice(0, 100),
      secretCiphertext: encrypted.encrypted,
      secretIv: encrypted.iv,
      secretTag: encrypted.tag,
      createdBy: input.createdBy || null,
    },
  });
  // The secret is returned exactly once. Only its encrypted form is stored.
  return { source: publicSource(source), secret };
}

export async function listEventSources(businessId: string) {
  const sources = await prisma.whatsAppEventSource.findMany({
    where: { businessId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      active: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });
  return sources;
}

export async function rotateEventSourceSecret(businessId: string, sourceId: string) {
  const source = await prisma.whatsAppEventSource.findFirst({
    where: { id: sourceId, businessId },
  });
  if (!source) {
    throw new WhatsAppServiceError("Integration not found.", 404, "EVENT_SOURCE_NOT_FOUND");
  }
  const secret = newSigningSecret();
  const encrypted = encrypt(secret);
  await prisma.whatsAppEventSource.update({
    where: { id: source.id },
    data: {
      secretCiphertext: encrypted.encrypted,
      secretIv: encrypted.iv,
      secretTag: encrypted.tag,
    },
  });
  return { id: source.id, secret };
}

export async function setEventSourceActive(
  businessId: string,
  sourceId: string,
  active: boolean,
) {
  const source = await prisma.whatsAppEventSource.findFirst({
    where: { id: sourceId, businessId },
  });
  if (!source) {
    throw new WhatsAppServiceError("Integration not found.", 404, "EVENT_SOURCE_NOT_FOUND");
  }
  return prisma.whatsAppEventSource.update({
    where: { id: source.id },
    data: { active },
    select: { id: true, name: true, active: true, lastUsedAt: true, createdAt: true },
  });
}

export async function deleteEventSource(businessId: string, sourceId: string) {
  const source = await prisma.whatsAppEventSource.findFirst({
    where: { id: sourceId, businessId },
  });
  if (!source) {
    throw new WhatsAppServiceError("Integration not found.", 404, "EVENT_SOURCE_NOT_FOUND");
  }
  await prisma.whatsAppEventSource.delete({ where: { id: source.id } });
  return { deleted: true };
}

export function normalizeEventVariableMap(
  value: unknown,
  label: string,
): EventVariableMapping[] {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new WhatsAppServiceError(`${label} must be an array.`, 400, "INVALID_VARIABLE_MAP");
  }
  if (value.length > MAX_VARIABLES) {
    throw new WhatsAppServiceError(
      `${label} supports at most ${MAX_VARIABLES} values.`,
      400,
      "INVALID_VARIABLE_MAP",
    );
  }
  return value.map((entry: any) => {
    const type = String(entry?.type || "").toUpperCase() as EventVariableType;
    if (!EVENT_VARIABLE_TYPES.includes(type)) {
      throw new WhatsAppServiceError(
        `${label} entries must be TOKEN, TEXT, or EVENT.`,
        400,
        "INVALID_VARIABLE_MAP",
      );
    }
    const tokenOrPath = String(entry?.value || "").trim();
    if (!tokenOrPath) {
      throw new WhatsAppServiceError(
        `${label} values cannot be empty.`,
        400,
        "INVALID_VARIABLE_MAP",
      );
    }
    if (type === "TOKEN" && !EVENT_VARIABLE_TOKENS.includes(tokenOrPath as any)) {
      throw new WhatsAppServiceError(
        `Choose a valid ${label} token.`,
        400,
        "INVALID_VARIABLE_MAP",
      );
    }
    if (type === "EVENT" && !/^(data|contact|event)(\.[A-Za-z0-9_-]+)+$/.test(tokenOrPath)) {
      throw new WhatsAppServiceError(
        `${label} EVENT values must look like data.orderId, contact.name, or event.id.`,
        400,
        "INVALID_VARIABLE_MAP",
      );
    }
    return { type, value: tokenOrPath.slice(0, 300) };
  });
}

function carouselCards(components: unknown): any[] {
  if (!Array.isArray(components)) return [];
  const carousel = components.find(
    (component: any) => String(component?.type || "").toUpperCase() === "CAROUSEL",
  );
  return Array.isArray(carousel?.cards) ? carousel.cards : [];
}

export function normalizeMappingCarouselMedia(
  value: unknown,
  cardCount: number,
): Array<{ assetId: string }> {
  if (value == null) return [];
  if (!Array.isArray(value)) {
    throw new WhatsAppServiceError(
      "Carousel media must be an array in card order.",
      400,
      "INVALID_CAROUSEL_MEDIA",
    );
  }
  if (cardCount > 0 && value.length !== cardCount) {
    throw new WhatsAppServiceError(
      `This carousel has ${cardCount} cards. Choose exactly ${cardCount} stored images, in order.`,
      400,
      "CAROUSEL_MEDIA_COUNT_MISMATCH",
    );
  }
  return value.map((entry: any, index: number) => {
    const assetId = String(
      typeof entry === "string" ? entry : entry?.assetId || "",
    ).trim();
    if (!assetId) {
      throw new WhatsAppServiceError(
        `Choose an image for carousel card ${index + 1}.`,
        400,
        "CAROUSEL_MEDIA_REQUIRED",
      );
    }
    return { assetId };
  });
}

async function assertMediaAsset(
  businessId: string,
  assetId: string,
  expectedKind: "IMAGE" | "DOCUMENT",
) {
  const asset = await getWhatsAppMediaAsset(businessId, assetId);
  if (asset.kind !== expectedKind) {
    throw new WhatsAppServiceError(
      `This mapping needs a ${expectedKind.toLowerCase()} file, but the selected media is a ${asset.kind.toLowerCase()}.`,
      400,
      "MEDIA_TYPE_MISMATCH",
    );
  }
  return asset;
}

async function validateMapping(input: {
  businessId: string;
  template: {
    parameterCount: number;
    headerParameterCount: number;
    components: unknown;
    status: string;
    name: string;
  };
  variableMap: EventVariableMapping[];
  headerVariableMap: EventVariableMapping[];
  mediaAssetId: string | null;
  carouselMedia: Array<{ assetId: string }>;
}) {
  const { template } = input;
  if (template.status !== "APPROVED") {
    throw new WhatsAppServiceError(
      "Only approved templates can be used in event mappings.",
      409,
      "TEMPLATE_NOT_APPROVED",
    );
  }
  if (input.variableMap.length !== template.parameterCount) {
    throw new WhatsAppServiceError(
      `This template has ${template.parameterCount} body variable(s). Map exactly that many values.`,
      400,
      "VARIABLE_COUNT_MISMATCH",
    );
  }
  if (input.headerVariableMap.length !== template.headerParameterCount) {
    throw new WhatsAppServiceError(
      `This template has ${template.headerParameterCount} header variable(s). Map exactly that many values.`,
      400,
      "VARIABLE_COUNT_MISMATCH",
    );
  }

  const isCarousel = templateHasCarousel(template.components as unknown[]);
  const headerFormat = templateHeaderFormat(template.components as unknown[]);
  if (isCarousel) {
    const cards = carouselCards(template.components);
    if (input.mediaAssetId) {
      throw new WhatsAppServiceError(
        "A carousel uses one image per card, not a single media file.",
        400,
        "INVALID_CAROUSEL_MEDIA",
      );
    }
    if (input.carouselMedia.length !== cards.length) {
      throw new WhatsAppServiceError(
        `This carousel has ${cards.length} cards. Choose exactly ${cards.length} stored images, in order.`,
        400,
        "CAROUSEL_MEDIA_COUNT_MISMATCH",
      );
    }
    for (const entry of input.carouselMedia) {
      await assertMediaAsset(input.businessId, entry.assetId, "IMAGE");
    }
    // Reuse the exact send payload builder so an approved mapping is sendable.
    buildSendComponents(
      template as any,
      Array.from({ length: template.parameterCount }, () => "x"),
      [],
      undefined,
      input.carouselMedia.map(() => ({ mediaId: "dummy", mediaType: "IMAGE" as const })),
    );
    return;
  }

  if (input.carouselMedia.length > 0) {
    throw new WhatsAppServiceError(
      "This template is not a carousel. Remove the per-card media.",
      400,
      "INVALID_CAROUSEL_MEDIA",
    );
  }

  const needsMedia = headerFormat === "IMAGE" || headerFormat === "DOCUMENT";
  if (needsMedia && !input.mediaAssetId) {
    throw new WhatsAppServiceError(
      `This template has a ${String(headerFormat).toLowerCase()} header. Choose a stored ${headerFormat === "DOCUMENT" ? "PDF" : "image"}.`,
      400,
      "MEDIA_REQUIRED",
    );
  }
  if (!needsMedia && input.mediaAssetId) {
    throw new WhatsAppServiceError(
      "This template has no image or document header. Remove the media file.",
      400,
      "TEMPLATE_HAS_NO_MEDIA_HEADER",
    );
  }
  if (input.mediaAssetId) {
    await assertMediaAsset(
      input.businessId,
      input.mediaAssetId,
      headerFormat === "DOCUMENT" ? "DOCUMENT" : "IMAGE",
    );
  }

  buildSendComponents(
    template as any,
    Array.from({ length: template.parameterCount }, () => "x"),
    Array.from({ length: template.headerParameterCount }, () => "x"),
    input.mediaAssetId
      ? {
          mediaId: "dummy",
          mediaType: headerFormat === "DOCUMENT" ? "DOCUMENT" : "IMAGE",
        }
      : undefined,
  );
}

export async function createEventMapping(input: {
  businessId: string;
  name: string;
  eventType: string;
  templateId: string;
  delayMinutes?: number;
  variableMap?: unknown;
  headerVariableMap?: unknown;
  mediaAssetId?: string | null;
  carouselMedia?: unknown;
  active?: boolean;
}) {
  const businessId = input.businessId;
  const name = String(input.name || "").trim();
  if (!name) throw new WhatsAppServiceError("Name the mapping.", 400, "INVALID_NAME");
  const eventType = String(input.eventType || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{1,80}$/.test(eventType)) {
    throw new WhatsAppServiceError(
      "Event type must be lowercase letters, numbers, dots, underscores, or hyphens (for example order.delivered).",
      400,
      "INVALID_EVENT_TYPE",
    );
  }
  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: input.templateId, businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");

  const variableMap = normalizeEventVariableMap(input.variableMap, "Body variables");
  const headerVariableMap = normalizeEventVariableMap(input.headerVariableMap, "Header variables");
  const cards = carouselCards(template.components as unknown);
  const carouselMedia = normalizeMappingCarouselMedia(input.carouselMedia, cards.length);
  const mediaAssetId = String(input.mediaAssetId || "").trim() || null;

  await validateMapping({
    businessId,
    template,
    variableMap,
    headerVariableMap,
    mediaAssetId,
    carouselMedia,
  });

  try {
    return await prisma.whatsAppEventMapping.create({
      data: {
        businessId,
        name: name.slice(0, 100),
        eventType,
        templateId: template.id,
        delayMinutes: Math.max(0, Math.min(60 * 24 * 30, Number(input.delayMinutes || 0))),
        variableMap: variableMap as any,
        headerVariableMap: headerVariableMap as any,
        mediaAssetId,
        carouselMedia: carouselMedia.length ? (carouselMedia as any) : undefined,
        active: input.active !== false,
      },
      include: { template: true },
    });
  } catch (error: any) {
    if (error?.code === "P2002") {
      throw new WhatsAppServiceError(
        "A mapping already exists for this event type. Edit that mapping instead.",
        409,
        "EVENT_TYPE_ALREADY_MAPPED",
      );
    }
    throw error;
  }
}

export async function listEventMappings(businessId: string) {
  return prisma.whatsAppEventMapping.findMany({
    where: { businessId },
    orderBy: { createdAt: "desc" },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          status: true,
          category: true,
          parameterCount: true,
          headerParameterCount: true,
          components: true,
        },
      },
      mediaAsset: {
        select: { id: true, filename: true, kind: true, sizeBytes: true },
      },
    },
  });
}

export async function updateEventMapping(input: {
  businessId: string;
  mappingId: string;
  name?: string;
  templateId?: string;
  delayMinutes?: number;
  variableMap?: unknown;
  headerVariableMap?: unknown;
  mediaAssetId?: string | null;
  carouselMedia?: unknown;
  active?: boolean;
}) {
  const existing = await prisma.whatsAppEventMapping.findFirst({
    where: { id: input.mappingId, businessId: input.businessId },
  });
  if (!existing) {
    throw new WhatsAppServiceError("Event mapping not found.", 404, "EVENT_MAPPING_NOT_FOUND");
  }
  const templateId = input.templateId || existing.templateId;
  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: templateId, businessId: input.businessId },
  });
  if (!template) throw new WhatsAppServiceError("Template not found.", 404, "TEMPLATE_NOT_FOUND");

  const variableMap =
    input.variableMap === undefined
      ? normalizeEventVariableMap(existing.variableMap, "Body variables")
      : normalizeEventVariableMap(input.variableMap, "Body variables");
  const headerVariableMap =
    input.headerVariableMap === undefined
      ? normalizeEventVariableMap(existing.headerVariableMap, "Header variables")
      : normalizeEventVariableMap(input.headerVariableMap, "Header variables");
  const cards = carouselCards(template.components as unknown);
  const carouselMedia =
    input.carouselMedia === undefined && input.templateId === undefined
      ? Array.isArray(existing.carouselMedia)
        ? normalizeMappingCarouselMedia(existing.carouselMedia, cards.length)
        : []
      : normalizeMappingCarouselMedia(input.carouselMedia, cards.length);
  const mediaAssetId =
    input.mediaAssetId === undefined
      ? existing.mediaAssetId
      : String(input.mediaAssetId || "").trim() || null;

  await validateMapping({
    businessId: input.businessId,
    template,
    variableMap,
    headerVariableMap,
    mediaAssetId,
    carouselMedia,
  });

  return prisma.whatsAppEventMapping.update({
    where: { id: existing.id },
    data: {
      name: input.name === undefined ? existing.name : String(input.name || "").trim().slice(0, 100),
      templateId: template.id,
      delayMinutes:
        input.delayMinutes === undefined
          ? existing.delayMinutes
          : Math.max(0, Math.min(60 * 24 * 30, Number(input.delayMinutes || 0))),
      variableMap: variableMap as any,
      headerVariableMap: headerVariableMap as any,
      mediaAssetId,
      carouselMedia: carouselMedia.length ? (carouselMedia as any) : null,
      active: input.active === undefined ? existing.active : Boolean(input.active),
    },
    include: { template: true },
  });
}

export async function deleteEventMapping(businessId: string, mappingId: string) {
  const mapping = await prisma.whatsAppEventMapping.findFirst({
    where: { id: mappingId, businessId },
  });
  if (!mapping) {
    throw new WhatsAppServiceError("Event mapping not found.", 404, "EVENT_MAPPING_NOT_FOUND");
  }
  await prisma.whatsAppEventMapping.delete({ where: { id: mapping.id } });
  return { deleted: true };
}

export async function listEventLogs(businessId: string, limit = 50) {
  return prisma.whatsAppEvent.findMany({
    where: { businessId },
    orderBy: { receivedAt: "desc" },
    take: Math.max(1, Math.min(200, limit)),
    select: {
      id: true,
      eventId: true,
      eventType: true,
      status: true,
      reason: true,
      automationId: true,
      receivedAt: true,
      processedAt: true,
    },
  });
}

/**
 * Send a signed test event from the server without exposing the source secret
 * to the browser. This still goes through normal consent and mapping checks and
 * can send a real WhatsApp message to the chosen number.
 */
export async function sendTestEvent(input: {
  businessId: string;
  sourceId: string;
  eventType: string;
  phone: string;
  data?: Record<string, unknown>;
}) {
  const source = await prisma.whatsAppEventSource.findFirst({
    where: { id: input.sourceId, businessId: input.businessId, active: true },
  });
  if (!source) {
    throw new WhatsAppServiceError("Integration not found or inactive.", 404, "EVENT_SOURCE_NOT_FOUND");
  }
  const secret = decrypt({
    encrypted: source.secretCiphertext,
    iv: source.secretIv,
    tag: source.secretTag,
  });
  const eventId = `test_${crypto.randomUUID()}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = Buffer.from(
    JSON.stringify({
      eventType: String(input.eventType || "").trim().toLowerCase(),
      contact: { phone: String(input.phone || "").trim() },
      data: input.data || {},
      test: true,
    }),
    "utf8",
  );
  return handleExternalEvent({
    rawBody: body,
    headers: {
      "x-beyondvyu-source": source.id,
      "x-beyondvyu-event-id": eventId,
      "x-beyondvyu-timestamp": timestamp,
      "x-beyondvyu-signature": signEventPayload(secret, timestamp, body),
    },
  });
}

const BLOCKED_PATH_SEGMENTS = new Set(["__proto__", "prototype", "constructor"]);

function readPath(root: any, path: string): string {
  let current = root;
  for (const part of path.split(".")) {
    if (current == null) return "";
    // Event payloads are untrusted. Never walk prototype-related keys even
    // though the mapping regex already restricts the shape.
    if (BLOCKED_PATH_SEGMENTS.has(part)) return "";
    current = current[part];
  }
  if (current == null) return "";
  if (typeof current === "object") return "";
  return String(current);
}

function resolveEventValue(
  entry: EventVariableMapping,
  context: {
    business: {
      name: string;
      slug: string;
      country: string | null;
      googleReviewUrl: string | null;
    };
    contact: { name: string | null; phone: string };
    payload: any;
    eventId: string;
    eventType: string;
  },
): string {
  if (entry.type === "TEXT") return entry.value;
  if (entry.type === "TOKEN") {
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
      case "DATE":
        return new Date().toLocaleDateString(
          localeFor(context.business.country),
          { day: "numeric", month: "short", year: "numeric" },
        );
      default:
        return "";
    }
  }
  return readPath(
    {
      data: context.payload?.data || {},
      contact: { name: context.contact.name, phone: context.contact.phone },
      event: { id: context.eventId, type: context.eventType },
    },
    entry.value,
  ).slice(0, 1000);
}

async function markSkipped(eventId: string, reason: string, contactId?: string | null) {
  await prisma.whatsAppEvent.update({
    where: { id: eventId },
    data: {
      status: "SKIPPED",
      reason,
      contactId: contactId || null,
      processedAt: new Date(),
    },
  });
}

/**
 * Verify and process one signed event. Returns a 2xx-friendly result for
 * duplicate, skipped, and queued events; only signature/transport failures
 * throw so the caller can retry with the same idempotency key.
 */
export async function handleExternalEvent(input: { rawBody: Buffer; headers: EventHeaders }) {
  const sourceId = headerValue(input.headers, "x-beyondvyu-source");
  const eventId = headerValue(input.headers, "x-beyondvyu-event-id");
  const timestamp = headerValue(input.headers, "x-beyondvyu-timestamp");
  const signature = headerValue(input.headers, "x-beyondvyu-signature").replace(/^sha256=/i, "");

  if (!sourceId || !eventId || !timestamp || !signature) {
    throw new WhatsAppServiceError(
      "Missing event signature headers.",
      401,
      "INVALID_EVENT_SIGNATURE",
    );
  }
  if (!/^\d{1,12}$/.test(timestamp)) {
    throw new WhatsAppServiceError("Invalid event timestamp.", 401, "INVALID_EVENT_TIMESTAMP");
  }
  const timestampSeconds = Number(timestamp);
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > MAX_CLOCK_SKEW_SECONDS) {
    throw new WhatsAppServiceError(
      "Event timestamp is outside the 5-minute replay window.",
      401,
      "EXPIRED_EVENT_TIMESTAMP",
    );
  }
  if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(eventId)) {
    throw new WhatsAppServiceError("Invalid event idempotency key.", 400, "INVALID_EVENT_ID");
  }

  const source = await prisma.whatsAppEventSource.findFirst({
    where: { id: sourceId, active: true },
  });
  if (!source) {
    throw new WhatsAppServiceError("Unknown or inactive integration.", 401, "UNKNOWN_EVENT_SOURCE");
  }
  const secret = decrypt({
    encrypted: source.secretCiphertext,
    iv: source.secretIv,
    tag: source.secretTag,
  });
  const expected = signEventPayload(secret, timestamp, input.rawBody);
  if (!timingSafeEqualHex(expected, signature)) {
    throw new WhatsAppServiceError("Invalid event signature.", 401, "INVALID_EVENT_SIGNATURE");
  }

  let payload: any;
  try {
    payload = JSON.parse(input.rawBody.toString("utf8"));
  } catch {
    throw new WhatsAppServiceError("Event body must be valid JSON.", 400, "INVALID_EVENT_JSON");
  }
  const eventType = String(payload?.eventType || "").trim().toLowerCase();
  const phoneRaw = String(payload?.contact?.phone || "").trim();
  if (!eventType || !phoneRaw) {
    throw new WhatsAppServiceError(
      "Event body requires eventType and contact.phone.",
      400,
      "INVALID_EVENT_BODY",
    );
  }

  const payloadHash = sha256(input.rawBody);
  let event: { id: string; status: string } | null = null;
  let duplicate = false;
  try {
    event = await prisma.whatsAppEvent.create({
      data: {
        businessId: source.businessId,
        sourceId: source.id,
        eventId,
        eventType,
        payloadHash,
        status: "RECEIVED",
      },
      select: { id: true, status: true },
    });
  } catch (error: any) {
    if (error?.code !== "P2002") throw error;
    const existing = await prisma.whatsAppEvent.findUnique({
      where: { businessId_eventId: { businessId: source.businessId, eventId } },
      select: { id: true, status: true, payloadHash: true, receivedAt: true },
    });
    if (!existing) throw error;
    if (existing.payloadHash !== payloadHash) {
      throw new WhatsAppServiceError(
        "This event ID was already used with a different payload. Use a new event ID for a new event.",
        409,
        "EVENT_ID_PAYLOAD_MISMATCH",
      );
    }
    if (existing.status === "QUEUED") {
      return {
        accepted: true,
        duplicate: true,
        eventId,
        status: "QUEUED" as const,
        message: "This event was already queued. Nothing was sent twice.",
      };
    }
    if (existing.status === "PROCESSING") {
      const staleCutoff = new Date(Date.now() - STALE_PROCESSING_MS);
      if (existing.receivedAt > staleCutoff) {
        return {
          accepted: true,
          duplicate: true,
          eventId,
          status: "PROCESSING" as const,
          message: "This event is already being processed. Do not resend it.",
        };
      }
      // A crash between the PROCESSING claim and the final state must not strand
      // the event forever. Reclaim only a genuinely stale claim.
      const reclaimed = await prisma.whatsAppEvent.updateMany({
        where: { id: existing.id, status: "PROCESSING", receivedAt: { lte: staleCutoff } },
        data: {
          status: "RECEIVED",
          receivedAt: new Date(),
          reason: "STALE_PROCESSING_RECOVERY",
          processedAt: null,
        },
      });
      if (reclaimed.count === 0) {
        return {
          accepted: true,
          duplicate: true,
          eventId,
          status: "PROCESSING" as const,
          message: "This event is already being processed. Do not resend it.",
        };
      }
      duplicate = true;
      event = { id: existing.id, status: "RECEIVED" };
    } else {
      // A previous attempt failed or was skipped. Safe to process again with the
      // same idempotency key; QUEUED is the only state that must never re-send.
      duplicate = existing.status !== "RECEIVED";
      event = await prisma.whatsAppEvent.update({
        where: { id: existing.id },
        data: {
          status: "RECEIVED",
          reason: null,
          processedAt: null,
          payloadHash,
          receivedAt: new Date(),
        },
        select: { id: true, status: true },
      });
    }
  }

  // Claim the event before doing any work. A concurrent retry with the same
  // idempotency key sees PROCESSING and returns without creating a second
  // automation row.
  const claimed = await prisma.whatsAppEvent.updateMany({
    where: { id: event.id, status: "RECEIVED" },
    data: { status: "PROCESSING" },
  });
  if (claimed.count === 0) {
    const current = await prisma.whatsAppEvent.findUnique({
      where: { id: event.id },
      select: { status: true },
    });
    return {
      accepted: true,
      duplicate: true,
      eventId,
      status: (current?.status || "PROCESSING") as "PROCESSING" | "QUEUED" | "SKIPPED" | "FAILED",
      message: "This event is already being processed. Do not resend it.",
    };
  }

  try {
    const mapping = await prisma.whatsAppEventMapping.findFirst({
      where: { businessId: source.businessId, eventType, active: true },
      include: { template: true },
    });
    if (!mapping) {
      await markSkipped(event.id, "NO_MAPPING");
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "NO_MAPPING",
        message: `No active mapping for event type "${eventType}".`,
      };
    }

    const business = await prisma.business.findUnique({
      where: { id: source.businessId },
      select: { name: true, slug: true, country: true, googleReviewUrl: true },
    });
    if (!business) {
      await markSkipped(event.id, "BUSINESS_NOT_FOUND");
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "BUSINESS_NOT_FOUND",
      };
    }

    let phone: string;
    try {
      phone = normalizeWhatsAppPhone(phoneRaw, toCountryCode(business.country) ?? "IN");
    } catch {
      await markSkipped(event.id, "INVALID_PHONE");
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "INVALID_PHONE",
      };
    }

    const contact = await prisma.whatsAppContact.findFirst({
      where: { businessId: source.businessId, phone },
    });
    if (!contact) {
      await markSkipped(event.id, "CONTACT_NOT_FOUND");
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "CONTACT_NOT_FOUND",
        message: "The phone number is not a consenting contact for this business.",
      };
    }
    if (contact.consentStatus !== "OPTED_IN") {
      await markSkipped(event.id, "CONSENT_REQUIRED", contact.id);
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "CONSENT_REQUIRED",
        message: "The contact has not opted in to WhatsApp messages.",
      };
    }
    if (mapping.template.status !== "APPROVED") {
      await markSkipped(event.id, "TEMPLATE_NOT_APPROVED", contact.id);
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "TEMPLATE_NOT_APPROVED",
      };
    }
    if (
      mapping.template.category === "MARKETING" &&
      (!contact.marketingOptIn || contact.marketingOptOut)
    ) {
      await markSkipped(event.id, "MARKETING_OPT_OUT", contact.id);
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "MARKETING_OPT_OUT",
        message: "The contact has not opted in to marketing messages.",
      };
    }

    const variableMap = normalizeEventVariableMap(mapping.variableMap, "Body variables");
    const headerVariableMap = normalizeEventVariableMap(
      mapping.headerVariableMap,
      "Header variables",
    );
    const variables = variableMap.map((entry) =>
      resolveEventValue(entry, {
        business,
        contact,
        payload,
        eventId,
        eventType,
      }),
    );
    const headerVariables = headerVariableMap.map((entry) =>
      resolveEventValue(entry, {
        business,
        contact,
        payload,
        eventId,
        eventType,
      }),
    );
    if (variables.some((value) => !value) || headerVariables.some((value) => !value)) {
      await markSkipped(event.id, "VARIABLE_VALUE_MISSING", contact.id);
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "VARIABLE_VALUE_MISSING",
        message: "The event payload did not provide every mapped variable.",
      };
    }

    const headerFormat = templateHeaderFormat(mapping.template.components as unknown[]);
    const isCarousel = templateHasCarousel(mapping.template.components as unknown[]);
    let mediaAssetId = mapping.mediaAssetId;
    const eventMediaAssetId = String(payload?.data?.mediaAssetId || "").trim();
    if (!mediaAssetId && eventMediaAssetId) {
      mediaAssetId = eventMediaAssetId;
    }
    if (!isCarousel && (headerFormat === "IMAGE" || headerFormat === "DOCUMENT")) {
      if (!mediaAssetId) {
        await markSkipped(event.id, "MEDIA_REQUIRED", contact.id);
        return {
          accepted: false,
          duplicate,
          eventId,
          status: "SKIPPED" as const,
          reason: "MEDIA_REQUIRED",
          message: "This template needs a stored media file.",
        };
      }
      const asset = await getWhatsAppMediaAsset(source.businessId, mediaAssetId);
      const expected = headerFormat === "DOCUMENT" ? "DOCUMENT" : "IMAGE";
      if (asset.kind !== expected) {
        await markSkipped(event.id, "MEDIA_TYPE_MISMATCH", contact.id);
        return {
          accepted: false,
          duplicate,
          eventId,
          status: "SKIPPED" as const,
          reason: "MEDIA_TYPE_MISMATCH",
        };
      }
    }
    if (isCarousel && (!Array.isArray(mapping.carouselMedia) || !mapping.carouselMedia.length)) {
      await markSkipped(event.id, "MEDIA_REQUIRED", contact.id);
      return {
        accepted: false,
        duplicate,
        eventId,
        status: "SKIPPED" as const,
        reason: "MEDIA_REQUIRED",
        message: "This carousel needs one stored image per card.",
      };
    }

    const automation = await prisma.whatsAppAutomation.create({
      data: {
        businessId: source.businessId,
        contactId: contact.id,
        templateId: mapping.template.id,
        variables,
        headerVariables,
        mediaAssetId: isCarousel ? null : mediaAssetId,
        carouselMedia: isCarousel ? (mapping.carouselMedia as any) : undefined,
        purpose: "EVENT",
        scheduledAt: new Date(Date.now() + mapping.delayMinutes * 60_000),
        eventId,
        dedupeKey: `event:${eventId}:${mapping.id}`,
      },
    });

    await Promise.all([
      prisma.whatsAppEvent.update({
        where: { id: event.id },
        data: {
          status: "QUEUED",
          contactId: contact.id,
          automationId: automation.id,
          reason: null,
          processedAt: new Date(),
        },
      }),
      prisma.whatsAppEventSource.update({
        where: { id: source.id },
        data: { lastUsedAt: new Date() },
      }),
    ]);

    return {
      accepted: true,
      duplicate,
      eventId,
      status: "QUEUED" as const,
      automationId: automation.id,
    };
  } catch (error: any) {
    await prisma.whatsAppEvent
      .update({
        where: { id: event.id },
        data: {
          status: "FAILED",
          reason: String(error?.message || "Event processing failed").slice(0, 500),
          processedAt: new Date(),
        },
      })
      .catch(() => undefined);
    throw error;
  }
}
