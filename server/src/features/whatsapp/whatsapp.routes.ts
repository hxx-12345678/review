import { NextFunction, Response, Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../../config/database";
import { getEnv } from "../../config/env";
import { authRequired, AuthRequest } from "../../middleware/auth";
import { businessAccessWhere } from "../../utils/business-access";
import { generateReplyLimiter, publicWhatsAppLimiter, whatsAppImportLimiter } from "../../middleware/rate-limit";
import { checkCreditLimit, consumeCredits, requireSubscription } from "../../middleware/subscription";
import { MetaApiError, getWhatsAppPlatformConfig } from "./whatsapp.meta";
import {
  AUTO_REPLY_INTENTS,
  getAutoReplySettings,
  updateAutoReplySettings,
} from "./whatsapp.auto-reply";
import {
  createEventMapping,
  createEventSource,
  deleteEventMapping,
  deleteEventSource,
  listEventLogs,
  listEventMappings,
  listEventSources,
  rotateEventSourceSecret,
  sendTestEvent,
  setEventSourceActive,
  updateEventMapping,
} from "./whatsapp.events";
import {
  MAX_EVENT_IMPORT_FILE_BYTES,
  importEventRows,
  previewEventImport,
} from "./whatsapp.event-import";
import {
  deleteWhatsAppMediaAsset,
  getMediaStorageInfo,
  listWhatsAppMediaAssets,
  saveWhatsAppMediaAsset,
} from "./whatsapp.media";
import { generateWhatsAppDraft } from "./whatsapp.drafts";
import {
  WhatsAppServiceError,
  bulkUpsertContactsWithConsent,
  cancelAutomation,
  confirmPaymentMethod,
  connectBusinessWhatsApp,
  createAutomationRule,
  createBusinessTemplate,
  createReplySnippet,
  createWhatsAppCampaign,
  deleteAutomationRule,
  deleteReplySnippet,
  estimateWhatsAppCampaign,
  getPublicWhatsAppBusiness,
  getWhatsAppAnalytics,
  getWhatsAppOverview,
  listAutomationRules,
  listBusinessContacts,
  listReplySnippets,
  listWhatsAppConversationMessages,
  listWhatsAppConversations,
  processDueWhatsAppAutomations,
  registerConnectedPhoneNumber,
  registerPublicWhatsAppOptIn,
  retryWhatsAppAutomation,
  scheduleTemplateAutomation,
  sendTemplateToContact,
  sendTextReply,
  setAutomationRuleActive,
  setContactOptOut,
  syncBusinessConnection,
  syncBusinessTemplates,
  updateBusinessTemplate,
  updateContactTags,
  updateReplySnippet,
  uploadWhatsAppMedia,
  upsertContactWithConsent,
} from "./whatsapp.service";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  // Meta: images 5 MB, documents 100 MB. Per-type validation lives in the
  // service so a valid 20 MB PDF is not rejected by multer before we see it.
  limits: { fileSize: 100 * 1024 * 1024 },
});

const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EVENT_IMPORT_FILE_BYTES,
    files: 1,
  },
});

const idSchema = z.string().min(1).max(100);
const tagsSchema = z.array(z.string().min(1).max(40)).max(10);

const connectSchema = z.object({
  businessId: idSchema,
  code: z.string().min(10).max(4096),
  wabaId: z.string().min(5).max(100),
  phoneNumberId: z.string().min(5).max(100).optional().nullable(),
  businessPortfolioId: z.string().min(5).max(100).optional().nullable(),
  coexistence: z.boolean().optional(),
});

const registerSchema = z.object({
  businessId: idSchema,
  pin: z.string().regex(/^\d{6}$/, "PIN must be exactly 6 digits"),
});

const templateSchema = z.object({
  businessId: idSchema,
  name: z.string().min(1).max(512),
  language: z.string().min(2).max(20).default("en"),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  useCase: z
    .enum(["REVIEW_REQUEST", "PAYMENT_REMINDER", "OFFER", "FEEDBACK", "OWNER_REPORT", "CUSTOM"])
    .default("CUSTOM"),
  headerFormat: z.enum(["TEXT", "IMAGE", "DOCUMENT"]).optional(),
  headerText: z.string().max(60).optional(),
  bodyText: z.string().min(1).max(1024),
  footerText: z.string().max(60).optional(),
  bodyExamples: z.array(z.string().max(200)).max(10).optional(),
  headerExample: z.string().max(200).optional(),
});

const updateTemplateSchema = z.object({
  businessId: idSchema,
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]).optional(),
  useCase: z
    .enum(["REVIEW_REQUEST", "PAYMENT_REMINDER", "OFFER", "FEEDBACK", "OWNER_REPORT", "CUSTOM"])
    .optional(),
  headerFormat: z.enum(["TEXT", "IMAGE", "DOCUMENT"]).optional(),
  headerText: z.string().max(60).optional(),
  bodyText: z.string().min(1).max(1024),
  footerText: z.string().max(60).optional(),
  bodyExamples: z.array(z.string().max(200)).max(10).optional(),
  headerExample: z.string().max(200).optional(),
});

const bulkContactSchema = z.object({
  businessId: idSchema,
  consentConfirmed: z.literal(true),
  contacts: z
    .array(
      z.object({
        phone: z.string().min(5).max(30),
        name: z.string().max(100).optional().nullable(),
        marketingConsent: z.boolean().optional(),
        note: z.string().max(200).optional().nullable(),
        tags: tagsSchema.optional(),
      }),
    )
    .min(1)
    .max(1000),
});

const contactSchema = z.object({
  businessId: idSchema,
  phone: z.string().min(5).max(30),
  name: z.string().max(100).optional(),
  consentConfirmed: z.literal(true),
  marketingConsent: z.boolean().optional(),
  consentSource: z.string().max(60).optional(),
  consentNote: z.string().max(300).optional(),
  tags: tagsSchema.optional(),
});

const contactTagsSchema = z.object({
  businessId: idSchema,
  tags: tagsSchema,
});

const sendSchema = z.object({
  businessId: idSchema,
  contactId: z.string().min(1).optional(),
  phone: z.string().min(5).max(30).optional(),
  name: z.string().max(100).optional(),
  consentConfirmed: z.boolean().optional(),
  marketingConsent: z.boolean().optional(),
  consentSource: z.string().max(60).optional(),
  consentNote: z.string().max(300).optional(),
  templateId: idSchema,
  variables: z.array(z.string().max(1000)).max(10).default([]),
  headerVariables: z.array(z.string().max(300)).max(1).default([]),
  mediaId: z.string().optional(),
  mediaType: z.enum(["DOCUMENT", "IMAGE"]).optional(),
  mediaUrl: z.string().url().optional(),
  documentFilename: z.string().max(100).optional(),
  mediaAssetId: idSchema.optional(),
  carouselMediaIds: z.array(z.string().min(1).max(200)).min(2).max(10).optional(),
  carouselMediaAssetIds: z.array(idSchema).min(2).max(10).optional(),
});

const variableMapSchema = z
  .array(
    z.object({
      type: z.enum(["TOKEN", "TEXT"]),
      value: z.string().min(1).max(300),
    }),
  )
  .max(10)
  .default([]);

const automationRuleSchema = z.object({
  businessId: idSchema,
  name: z.string().min(1).max(100),
  // Keep this list in sync with AUTOMATION_TRIGGERS. Unwired triggers must not
  // be exposed, otherwise owners can create rules that never fire.
  trigger: z.enum(["FEEDBACK_RECEIVED", "OPT_IN_RECEIVED"]),
  templateId: idSchema,
  delayMinutes: z.number().int().min(0).max(60 * 24 * 30).default(0),
  variableMap: variableMapSchema,
  headerVariableMap: variableMapSchema,
  // Static media for media-header templates. Per-customer files use
  // mediaAssetId, a durable file stored by us.
  mediaUrl: z.string().url().max(2000).optional(),
  mediaFilename: z.string().max(180).optional(),
  mediaAssetId: idSchema.optional(),
  carouselMediaAssetIds: z.array(idSchema).min(2).max(10).optional(),
});

const campaignSchema = z.object({
  businessId: idSchema,
  templateId: idSchema,
  audience: z.enum(["ALL_OPTED_IN", "MARKETING_OPT_IN"]),
  tags: tagsSchema.optional(),
  scheduledAt: z.string().min(1),
  variableMap: variableMapSchema,
  headerVariableMap: variableMapSchema,
  mediaAssetId: idSchema.optional(),
  carouselMediaAssetIds: z.array(idSchema).min(2).max(10).optional(),
});

const campaignEstimateSchema = z.object({
  businessId: idSchema,
  templateId: idSchema,
  audience: z.enum(["ALL_OPTED_IN", "MARKETING_OPT_IN"]),
  tags: tagsSchema.optional(),
});

const replySnippetSchema = z.object({
  businessId: idSchema,
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(4000),
});

const updateReplySnippetSchema = z.object({
  businessId: idSchema,
  title: z.string().min(1).max(80).optional(),
  body: z.string().min(1).max(4000).optional(),
});

const publicOptInSchema = z.object({
  businessSlug: z.string().min(1).max(200),
  phone: z.string().min(5).max(30),
  name: z.string().max(100).optional(),
  consent: z.literal(true),
  marketingConsent: z.boolean().optional(),
  feedbackId: z.string().min(1).max(100).optional(),
  source: z.string().max(60).optional(),
  referrer: z.string().max(500).optional(),
});

const replySchema = z.object({
  businessId: idSchema,
  contactId: idSchema,
  text: z.string().min(1).max(4000),
});

const automationSchema = z.object({
  businessId: idSchema,
  contactId: idSchema,
  templateId: idSchema,
  variables: z.array(z.string().max(1000)).max(10).default([]),
  headerVariables: z.array(z.string().max(300)).max(1).default([]),
  purpose: z
    .enum(["REVIEW_REQUEST", "PAYMENT_REMINDER", "OFFER", "FEEDBACK", "OWNER_REPORT", "CUSTOM"])
    .optional(),
  scheduledAt: z.string().min(1),
});

const autoReplySchema = z.object({
  businessId: idSchema,
  enabled: z.boolean(),
  intents: z
    .array(
      z.object({
        intent: z.enum(AUTO_REPLY_INTENTS),
        keywords: z.array(z.string().min(1).max(60)).min(1).max(20),
        reply: z.string().max(1000),
        includeEscalationHint: z.boolean().optional(),
        enabled: z.boolean().optional(),
      }),
    )
    .max(AUTO_REPLY_INTENTS.length),
  maxPerDay: z.number().int().min(1).max(20).optional(),
  escalationPhone: z.string().max(40).optional().nullable(),
  escalationEmail: z.string().email().max(200).optional().nullable(),
});

const eventSourceSchema = z.object({
  businessId: idSchema,
  name: z.string().min(1).max(100),
});

const eventVariableMapSchema = z
  .array(
    z.object({
      type: z.enum(["TOKEN", "TEXT", "EVENT"]),
      value: z.string().min(1).max(300),
    }),
  )
  .max(10);

const eventMappingSchema = z.object({
  businessId: idSchema,
  name: z.string().min(1).max(100),
  eventType: z.string().min(2).max(80),
  templateId: idSchema,
  delayMinutes: z.number().int().min(0).max(60 * 24 * 30).default(0),
  variableMap: eventVariableMapSchema.default([]),
  headerVariableMap: eventVariableMapSchema.default([]),
  mediaAssetId: idSchema.optional().nullable(),
  carouselMedia: z
    .array(z.union([idSchema, z.object({ assetId: idSchema })]))
    .max(10)
    .optional(),
  active: z.boolean().optional(),
});

const eventMappingUpdateSchema = z.object({
  businessId: idSchema,
  name: z.string().min(1).max(100).optional(),
  templateId: idSchema.optional(),
  delayMinutes: z.number().int().min(0).max(60 * 24 * 30).optional(),
  variableMap: eventVariableMapSchema.optional(),
  headerVariableMap: eventVariableMapSchema.optional(),
  mediaAssetId: idSchema.optional().nullable(),
  carouselMedia: z
    .array(z.union([idSchema, z.object({ assetId: idSchema })]))
    .max(10)
    .optional(),
  active: z.boolean().optional(),
});

const draftSchema = z.object({
  businessId: idSchema,
  contactId: idSchema,
  intent: z.string().max(500).optional(),
});

const testEventSchema = z.object({
  businessId: idSchema,
  eventType: z.string().min(2).max(80),
  phone: z.string().min(5).max(30),
  data: z.record(z.unknown()).optional(),
});

async function assertBusiness(businessId: string, userId?: string) {
  const business = await prisma.business.findFirst({
    where: { id: businessId, userId },
    select: { id: true, name: true, country: true },
  });
  if (!business) {
    // WhatsApp holds provider credentials and consent records, so it stays
    // owner-only. Tell invited staff why instead of a bare 404.
    const staff = await prisma.business.count({
      where: { id: businessId, ...businessAccessWhere(userId, "viewer") },
    });
    if (staff) {
      throw new WhatsAppServiceError("WhatsApp is managed by the location owner.", 403, "OWNER_ONLY");
    }
    throw new WhatsAppServiceError("Business not found.", 404, "BUSINESS_NOT_FOUND");
  }
  return business;
}

function handleError(res: Response, err: any) {
  if (err instanceof z.ZodError) {
    return res.status(400).json({ error: "Invalid input", details: err.errors });
  }
  if (err?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      error: "The uploaded file is too large.",
      code: "FILE_TOO_LARGE",
    });
  }
  if (err?.name === "MulterError") {
    return res.status(400).json({
      error: err?.message || "Could not read the uploaded file.",
      code: err?.code || "UPLOAD_ERROR",
    });
  }
  if (err instanceof WhatsAppServiceError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  if (err instanceof MetaApiError) {
    return res.status(err.status >= 400 && err.status < 600 ? err.status : 502).json({
      error: err.message,
      code: "META_API_ERROR",
      metaCode: err.code ?? null,
    });
  }
  console.error("WhatsApp route error:", err?.message || err);
  return res.status(500).json({ error: "Internal server error" });
}

router.get("/overview/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const overview = await getWhatsAppOverview(businessId);
    res.json({ ...overview, platform: getWhatsAppPlatformConfig() });
  } catch (err) {
    handleError(res, err);
  }
});

router.get("/public/business/:slug", publicWhatsAppLimiter, async (req, res: Response) => {
  try {
    const business = await getPublicWhatsAppBusiness(String(req.params.slug || ""));
    res.json({ business });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/public/opt-in", publicWhatsAppLimiter, async (req, res: Response) => {
  try {
    const data = publicOptInSchema.parse(req.body);
    const result = await registerPublicWhatsAppOptIn({
      businessSlug: data.businessSlug,
      phone: data.phone,
      name: data.name,
      consent: data.consent,
      marketingConsent: data.marketingConsent,
      feedbackId: data.feedbackId,
      source: data.source,
      referrer: data.referrer,
    });
    // Do not echo the phone number back to an unauthenticated caller.
    res.status(201).json({ success: true, automationsQueued: result.automationsQueued });
  } catch (err) {
    handleError(res, err);
  }
});

router.get("/contacts/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const contacts = await listBusinessContacts(businessId);
    res.json({ contacts });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/connect", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = connectSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const platform = getWhatsAppPlatformConfig();
    if (!platform.configured) {
      throw new WhatsAppServiceError(
        "WhatsApp Embedded Signup is not enabled on this deployment yet.",
        503,
        "PLATFORM_NOT_CONFIGURED",
      );
    }

    const result = await connectBusinessWhatsApp({
      businessId: data.businessId,
      code: data.code,
      wabaId: data.wabaId,
      phoneNumberId: data.phoneNumberId,
      businessPortfolioId: data.businessPortfolioId,
      coexistence: data.coexistence,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/register", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = registerSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const result = await registerConnectedPhoneNumber(data.businessId, data.pin);
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/sync", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const result = await syncBusinessConnection(body.businessId);
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/payment-method-confirmed", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    await confirmPaymentMethod(body.businessId);
    res.json({ success: true });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/templates", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = templateSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const template = await createBusinessTemplate(data.businessId, data);
    res.status(201).json({ success: true, template });
  } catch (err) {
    handleError(res, err);
  }
});

router.patch("/templates/:templateId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = updateTemplateSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const template = await updateBusinessTemplate(
      data.businessId,
      String(req.params.templateId || ""),
      data,
    );
    res.json({ success: true, template });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/templates/sync", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const result = await syncBusinessTemplates(body.businessId);
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/contacts", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = contactSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const contact = await upsertContactWithConsent({
      businessId: data.businessId,
      phone: data.phone,
      name: data.name,
      source: data.consentSource,
      note: data.consentNote,
      tags: data.tags,
      consentConfirmed: data.consentConfirmed,
      marketingConsent: data.marketingConsent,
    });
    res.status(201).json({ success: true, contact });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/contacts/bulk", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = bulkContactSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const result = await bulkUpsertContactsWithConsent({
      businessId: data.businessId,
      contacts: data.contacts,
      consentConfirmed: true,
      source: "bulk_import",
    });
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/contacts/:contactId/opt-out", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const contact = await setContactOptOut(body.businessId, req.params.contactId as string);
    res.json({ success: true, contact });
  } catch (err) {
    handleError(res, err);
  }
});

router.patch("/contacts/:contactId/tags", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = contactTagsSchema.parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const contact = await updateContactTags(
      body.businessId,
      String(req.params.contactId || ""),
      body.tags,
    );
    res.json({ success: true, contact });
  } catch (err) {
    handleError(res, err);
  }
});

router.get("/reply-snippets/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const snippets = await listReplySnippets(businessId);
    res.json({ snippets });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/reply-snippets", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = replySnippetSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const snippet = await createReplySnippet({
      businessId: data.businessId,
      title: data.title,
      body: data.body,
      createdBy: req.userId,
    });
    res.status(201).json({ success: true, snippet });
  } catch (err) {
    handleError(res, err);
  }
});

router.patch("/reply-snippets/:snippetId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = updateReplySnippetSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const snippet = await updateReplySnippet({
      businessId: data.businessId,
      snippetId: String(req.params.snippetId || ""),
      title: data.title,
      body: data.body,
    });
    res.json({ success: true, snippet });
  } catch (err) {
    handleError(res, err);
  }
});

router.delete("/reply-snippets/:snippetId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const result = await deleteReplySnippet(body.businessId, String(req.params.snippetId || ""));
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.post(
  "/upload-media",
  authRequired,
  upload.single("file"),
  async (req: AuthRequest, res: Response) => {
    try {
      const businessId = String(req.body.businessId || "").trim();
      if (!businessId) {
        throw new WhatsAppServiceError("businessId is required.", 400, "INVALID_INPUT");
      }
      await assertBusiness(businessId, req.userId);
      if (!req.file) {
        throw new WhatsAppServiceError("Please choose a file to upload.", 400, "FILE_REQUIRED");
      }

      const result = await uploadWhatsAppMedia(
        businessId,
        req.file.buffer,
        req.file.mimetype,
        req.file.originalname,
      );
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.post("/send", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = sendSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);

    let contactId = data.contactId;
    if (!contactId) {
      if (!data.phone) {
        throw new WhatsAppServiceError("Choose a contact or enter a phone number.", 400, "INVALID_INPUT");
      }
      const contact = await upsertContactWithConsent({
        businessId: data.businessId,
        phone: data.phone,
        name: data.name,
        source: data.consentSource,
        note: data.consentNote,
        consentConfirmed: data.consentConfirmed === true,
        marketingConsent: data.marketingConsent,
      });
      contactId = contact.id;
    }

    const message = await sendTemplateToContact({
      businessId: data.businessId,
      contactId,
      templateId: data.templateId,
      variables: data.variables,
      headerVariables: data.headerVariables,
      mediaId: data.mediaId,
      mediaType: data.mediaType,
      mediaUrl: data.mediaUrl,
      documentFilename: data.documentFilename,
      mediaAssetId: data.mediaAssetId,
      carouselMediaIds: data.carouselMediaIds,
      carouselMediaAssetIds: data.carouselMediaAssetIds,
    });
    res.json({ success: true, message });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/reply", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = replySchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const message = await sendTextReply({
      businessId: data.businessId,
      contactId: data.contactId,
      text: data.text,
    });
    res.json({ success: true, message });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/automations", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = automationSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const scheduledAt = new Date(data.scheduledAt);
    const automation = await scheduleTemplateAutomation({
      businessId: data.businessId,
      contactId: data.contactId,
      templateId: data.templateId,
      variables: data.variables,
      headerVariables: data.headerVariables,
      purpose: data.purpose,
      scheduledAt,
      createdBy: req.userId,
    });
    res.status(201).json({ success: true, automation });
  } catch (err) {
    handleError(res, err);
  }
});

router.delete("/automations/:automationId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const automation = await cancelAutomation(body.businessId, req.params.automationId as string);
    res.json({ success: true, automation });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/automations/:automationId/retry", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const automation = await retryWhatsAppAutomation(
      body.businessId,
      String(req.params.automationId || ""),
    );
    res.json({ success: true, automation });
  } catch (err) {
    handleError(res, err);
  }
});

router.get("/analytics/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const days = Number(req.query.days || 30);
    const analytics = await getWhatsAppAnalytics(businessId, days);
    res.json({ analytics });
  } catch (err) {
    handleError(res, err);
  }
});

router.get("/conversations/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const conversations = await listWhatsAppConversations(businessId);
    res.json({ conversations });
  } catch (err) {
    handleError(res, err);
  }
});

router.get(
  "/conversations/:businessId/:contactId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const businessId = req.params.businessId as string;
      await assertBusiness(businessId, req.userId);
      const conversation = await listWhatsAppConversationMessages(
        businessId,
        String(req.params.contactId || ""),
      );
      res.json(conversation);
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.get("/automation-rules/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const rules = await listAutomationRules(businessId);
    res.json({ rules });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/automation-rules", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = automationRuleSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const rule = await createAutomationRule(data);
    res.status(201).json({ success: true, rule });
  } catch (err) {
    handleError(res, err);
  }
});

router.patch(
  "/automation-rules/:ruleId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z.object({ businessId: idSchema, active: z.boolean() }).parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      const rule = await setAutomationRuleActive(
        body.businessId,
        String(req.params.ruleId || ""),
        body.active,
      );
      res.json({ success: true, rule });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.delete(
  "/automation-rules/:ruleId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z.object({ businessId: idSchema }).parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      const result = await deleteAutomationRule(
        body.businessId,
        String(req.params.ruleId || ""),
      );
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.post("/campaigns/estimate", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = campaignEstimateSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const estimate = await estimateWhatsAppCampaign({
      businessId: data.businessId,
      templateId: data.templateId,
      audience: data.audience,
      tags: data.tags,
    });
    res.json({ success: true, estimate });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/campaigns", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = campaignSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const campaign = await createWhatsAppCampaign({
      businessId: data.businessId,
      templateId: data.templateId,
      audience: data.audience,
      tags: data.tags,
      scheduledAt: new Date(data.scheduledAt),
      variableMap: data.variableMap,
      headerVariableMap: data.headerVariableMap,
      mediaAssetId: data.mediaAssetId,
      carouselMediaAssetIds: data.carouselMediaAssetIds,
      createdBy: req.userId,
    });
    res.status(201).json({ success: true, campaign });
  } catch (err) {
    handleError(res, err);
  }
});

/* -------------------------------------------------------------------------- */
/* Durable media library                                                      */
/* -------------------------------------------------------------------------- */

router.get("/media-storage/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const storage = getMediaStorageInfo();
    res.json({
      storage: { persistent: storage.persistent, note: storage.note },
    });
  } catch (err) {
    handleError(res, err);
  }
});

router.get("/media-assets/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const contactId = typeof req.query.contactId === "string" ? req.query.contactId : null;
    const assets = await listWhatsAppMediaAssets({ businessId, contactId });
    res.json({ assets, storage: (() => {
      const info = getMediaStorageInfo();
      return { persistent: info.persistent, note: info.note };
    })() });
  } catch (err) {
    handleError(res, err);
  }
});

router.post(
  "/media-assets",
  authRequired,
  upload.single("file"),
  async (req: AuthRequest, res: Response) => {
    try {
      const businessId = String(req.body.businessId || "").trim();
      if (!businessId) {
        throw new WhatsAppServiceError("businessId is required.", 400, "INVALID_INPUT");
      }
      await assertBusiness(businessId, req.userId);
      if (!req.file) {
        throw new WhatsAppServiceError("Please choose a file to upload.", 400, "FILE_REQUIRED");
      }
      const contactId = String(req.body.contactId || "").trim() || null;
      const asset = await saveWhatsAppMediaAsset({
        businessId,
        contactId,
        fileBuffer: req.file.buffer,
        mimeType: req.file.mimetype,
        filename: req.file.originalname,
        createdBy: req.userId,
      });
      const storage = getMediaStorageInfo();
      res.status(201).json({
        success: true,
        asset,
        storage: { persistent: storage.persistent, note: storage.note },
      });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.delete("/media-assets/:assetId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const body = z.object({ businessId: idSchema }).parse(req.body);
    await assertBusiness(body.businessId, req.userId);
    const result = await deleteWhatsAppMediaAsset(body.businessId, String(req.params.assetId || ""));
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

/* -------------------------------------------------------------------------- */
/* Agent-assist drafts (never auto-sent)                                      */
/* -------------------------------------------------------------------------- */

router.post(
  "/drafts",
  authRequired,
  requireSubscription,
  generateReplyLimiter,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = draftSchema.parse(req.body);
      await assertBusiness(data.businessId, req.userId);
      const creditCheck = checkCreditLimit(req.subscription!, 1);
      if (!creditCheck.allowed) {
        return res.status(403).json({
          error: "Insufficient credits. Please top up or upgrade your plan.",
          code: "INSUFFICIENT_CREDITS",
          remaining: 0,
        });
      }
      const result = await generateWhatsAppDraft({
        businessId: data.businessId,
        contactId: data.contactId,
        intent: data.intent,
      });
      await consumeCredits(req, 1);
      await prisma.activityLog.create({
        data: {
          userId: req.userId!,
          businessId: data.businessId,
          action: "whatsapp_draft_generated",
          details: {
            contactId: data.contactId,
            provider: result.provider,
            model: result.model,
          },
        },
      });
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

/* -------------------------------------------------------------------------- */
/* Constrained auto-replies                                                   */
/* -------------------------------------------------------------------------- */

router.get("/auto-reply/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const settings = await getAutoReplySettings(businessId);
    res.json({ settings });
  } catch (err) {
    handleError(res, err);
  }
});

router.put("/auto-reply", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = autoReplySchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    await updateAutoReplySettings(data);
    const settings = await getAutoReplySettings(data.businessId);
    res.json({ success: true, settings });
  } catch (err) {
    handleError(res, err);
  }
});

/* -------------------------------------------------------------------------- */
/* Signed external events -> templates                                        */
/* -------------------------------------------------------------------------- */

router.get("/event-sources/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const sources = await listEventSources(businessId);
    res.json({ sources });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/event-sources", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = eventSourceSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const result = await createEventSource({
      businessId: data.businessId,
      name: data.name,
      createdBy: req.userId,
    });
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

router.patch(
  "/event-sources/:sourceId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z
        .object({ businessId: idSchema, active: z.boolean() })
        .parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      const source = await setEventSourceActive(
        body.businessId,
        String(req.params.sourceId || ""),
        body.active,
      );
      res.json({ success: true, source });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.post(
  "/event-sources/:sourceId/rotate",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z.object({ businessId: idSchema }).parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      const result = await rotateEventSourceSecret(
        body.businessId,
        String(req.params.sourceId || ""),
      );
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.delete(
  "/event-sources/:sourceId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z.object({ businessId: idSchema }).parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      const result = await deleteEventSource(body.businessId, String(req.params.sourceId || ""));
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.post(
  "/event-sources/:sourceId/test",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = testEventSchema.parse(req.body);
      await assertBusiness(data.businessId, req.userId);
      const result = await sendTestEvent({
        businessId: data.businessId,
        sourceId: String(req.params.sourceId || ""),
        eventType: data.eventType,
        phone: data.phone,
        data: data.data,
      });
      res.json({ success: true, result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

/**
 * CSV / Excel import for businesses without a booking, POS, or store
 * integration. This writes through the same signed-event pipeline, so consent,
 * mapping and idempotency checks are not bypassed.
 */
router.post(
  "/events/import",
  authRequired,
  whatsAppImportLimiter,
  importUpload.single("file"),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z
        .object({
          businessId: idSchema,
        })
        .parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      if (!req.file) {
        throw new WhatsAppServiceError(
          "Choose a CSV or Excel file to import.",
          400,
          "EVENT_IMPORT_FILE_REQUIRED",
        );
      }
      const dryRun = String(req.query.dryRun || "").toLowerCase() === "true";
      const input = {
        businessId: body.businessId,
        buffer: req.file.buffer,
        filename: req.file.originalname || "events.csv",
        createdBy: req.userId,
      };
      if (dryRun) {
        const preview = await previewEventImport(input);
        return res.json({ success: true, ...preview });
      }
      const result = await importEventRows(input);
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.get("/event-mappings/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const mappings = await listEventMappings(businessId);
    res.json({ mappings });
  } catch (err) {
    handleError(res, err);
  }
});

router.post("/event-mappings", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = eventMappingSchema.parse(req.body);
    await assertBusiness(data.businessId, req.userId);
    const mapping = await createEventMapping(data);
    res.status(201).json({ success: true, mapping });
  } catch (err) {
    handleError(res, err);
  }
});

router.patch(
  "/event-mappings/:mappingId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = eventMappingUpdateSchema.parse(req.body);
      await assertBusiness(data.businessId, req.userId);
      const mapping = await updateEventMapping({
        ...data,
        mappingId: String(req.params.mappingId || ""),
      });
      res.json({ success: true, mapping });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.delete(
  "/event-mappings/:mappingId",
  authRequired,
  async (req: AuthRequest, res: Response) => {
    try {
      const body = z.object({ businessId: idSchema }).parse(req.body);
      await assertBusiness(body.businessId, req.userId);
      const result = await deleteEventMapping(
        body.businessId,
        String(req.params.mappingId || ""),
      );
      res.json({ success: true, ...result });
    } catch (err) {
      handleError(res, err);
    }
  },
);

router.get("/event-logs/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    await assertBusiness(businessId, req.userId);
    const limit = Number(req.query.limit || 50);
    const events = await listEventLogs(businessId, Number.isFinite(limit) ? limit : 50);
    res.json({ events });
  } catch (err) {
    handleError(res, err);
  }
});

async function cronOrAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const secret = req.headers["x-cron-secret"];
  const expected = getEnv().WHATSAPP_CRON_SECRET;
  if (expected && typeof secret === "string" && secret === expected) {
    return next();
  }
  return authRequired(req, res, next);
}

router.post("/process-due", cronOrAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const result = await processDueWhatsAppAutomations();
    res.json({ success: true, ...result });
  } catch (err) {
    handleError(res, err);
  }
});

export default router;
