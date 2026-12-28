import { Router, Response, Request } from "express";
import { getEnv } from "../config/env";
import { z } from "zod";
import { prisma } from "../config/database";
import { authRequired, AuthRequest } from "../middleware/auth";
import { requireSubscription, consumeCredits, checkCreditLimit, consumeSubscriptionCredits } from "../middleware/subscription";
import {
  aiBurstLimiter,
  talkingPointsLimiter,
  generateReviewLimiter,
  generateReplyLimiter,
  insightsLimiter,
  aiDailyLimiter,
  guestBurstLimiter,
  guestDailyLimiter,
} from "../middleware/rate-limit";
import {
  deriveTalkingPoints,
  buildFallbackReply,
  buildFallbackReview,
  generateInsights,
  generateWithFailover,
  extractTalkingPoints,
  estimateCostUsd,
  hasAnyAiProvider,
  getAiRouterStatus,
  type AiProvider,
} from "../utils/gemini";
import { normalizeReviewIndustry } from "../utils/review-options";
import {
  DRAFT_SYSTEM_PROMPT,
  TIDY_SYSTEM_PROMPT,
  buildDraftPrompt,
  buildTidyPrompt,
  groundedFallbackDraft,
  hasCustomerInput,
  tidyTranscriptBasic,
  ungroundedDetails,
} from "../utils/review-draft";
import { REVIEW_INDUSTRY_LABELS } from "../utils/business-type-inference";
import type { ReviewInput } from "../utils/gemini";
import { loadEntitledSubscription, resetMonthlyCreditsIfDue } from "../services/subscriptions";
import { businessAccessWhere } from "../utils/business-access";

const router = Router();

/**
 * Charge the business owner for a public (unauthenticated) AI generation.
 * Public review pages don't carry a user token, so the cost is attributed to
 * the owner of the business being reviewed. Returns false when the owner is out
 * of credits. Unattributable requests are allowed (the public review funnel
 * must not break) and remain protected by the edge rate limiters.
 */
async function chargeBusinessOwner(businessSlug: string | undefined, cost = 1): Promise<boolean> {
  if (!businessSlug) return true;
  const business = await prisma.business.findUnique({
    where: { slug: businessSlug },
    select: { userId: true },
  });
  if (!business?.userId) return true;

  let sub = await loadEntitledSubscription(business.userId);
  if (!sub) return true;

  // Apply the same monthly reset the authenticated middleware does. Without
  // this, an owner who has not opened the dashboard in 30 days would be billed
  // against a stale `creditsUsed` and public review generation could dead-end.
  sub = await resetMonthlyCreditsIfDue(sub);

  const monthlyRemaining = Math.max(0, sub.creditsLimit - sub.creditsUsed);
  if (monthlyRemaining + sub.creditsTopUpBalance < cost) return false;

  // Atomic, clamped consumption (never negative under concurrent public calls).
  await consumeSubscriptionCredits(sub.id, cost);
  return true;
}

function outOfCredits(res: Response) {
  return res.status(402).json({
    error: "This business has run out of AI credits. You can still write your own review.",
    code: "OUT_OF_CREDITS",
  });
}

const generateReplySchema = z.object({
  feedbackId: z.string(),
  businessId: z.string(),
  tone: z.enum(["professional", "friendly", "formal"]).default("professional"),
  content: z.string().optional(),
});

// Cache for talking points to prevent duplicate AI billing
const resultCache = new Map<string, { value: string[]; expiresAt: number }>();
function cacheKey(
  highlights: string,
  business: string,
  rating: number,
  lang: string,
  topics: string[] = [],
  promptTopics: string[] = [],
  industry = ""
) {
  return `${lang}:${rating}:${business}:${industry}:${highlights}:${topics.slice().sort().join(",")}:${promptTopics.slice().sort().join(",")}`.slice(0, 512);
}

// ── T10: AI Reply Generation Route ──────────────────────────────────────────
router.post("/generate-reply", authRequired, requireSubscription, aiBurstLimiter, generateReplyLimiter, aiDailyLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const data = generateReplySchema.parse(req.body);

    const creditCheck = checkCreditLimit(req.subscription!, 1);
    if (!creditCheck.allowed) {
      return res.status(403).json({ error: "Insufficient credits. Please top up or upgrade your plan.", code: "INSUFFICIENT_CREDITS", remaining: 0 });
    }

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, ...businessAccessWhere(req.userId, "manager") },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const feedback = await prisma.feedback.findFirst({
      where: { id: data.feedbackId, businessId: data.businessId },
    });
    if (!feedback) {
      return res.status(404).json({ error: "Feedback not found" });
    }

    let reply = "";
    let aiProvider: AiProvider = "fallback";
    let aiModel: string | undefined;
    let replyUsage: { inputTokens: number; outputTokens: number } | undefined;
    let replyCost = 0;
    try {
      const toneGuide = data.tone === "friendly"
        ? "Warm, conversational, and personal — like a grateful business owner writing to a valued customer."
        : data.tone === "formal"
          ? "Polished, respectful, and professional — suitable for a formal business correspondence."
          : "Balanced and professional with a personal touch — approachable but not overly casual.";

      const likedText = feedback.liked || "";
      const improvementText = feedback.improvement || "";
      const allCustomerText = [likedText, improvementText, data.content].filter(Boolean).join(" ");

      const systemInstruction = `You are an AI assistant helping a local business owner reply to customer reviews. The business can be any type — restaurant, clinic, salon, auto shop, home service, retail, D2C, agency, or professional service.

CRITICAL RULES:
1. Sound like a real human business owner — warm, specific, and genuine. Never robotic.
2. Reference specific details from the customer's feedback to show you actually read it.
3. Tone: ${toneGuide}
4. Keep replies 2-4 sentences — long enough to be personal, short enough to read at a glance.
5. Match the LANGUAGE of the customer's review. If they wrote in Hindi, reply in Hindi. If Hinglish, reply in Hinglish. If Spanish, reply in Spanish. If English, reply in English. Detect the language automatically from their text.
6. NEVER use generic phrases like "Thank you for your feedback", "We appreciate your business", "We value your input", "We take your feedback seriously", or "We look forward to seeing you again". Every reply must be unique and specific.
7. If the review is positive, express genuine gratitude and mention something specific they liked.
8. If the review is negative, apologize sincerely for the specific issue they mentioned and briefly state how you'll address it.
9. Do NOT mention the star rating number. Do NOT use emojis.
10. Do NOT ask the customer to mention or repeat any staff member names.
11. Output ONLY the reply text — no labels, no prefixes, no quotation marks.`;

      const prompt = `Business Name: ${business.name}
Customer's star rating: ${feedback.rating}/5
What customer liked: "${likedText || "N/A"}"
What customer wanted improved: "${improvementText || "N/A"}"
Additional customer comments: "${data.content ?? "N/A"}"

DETECT the language of the customer's text above and write your ENTIRE reply in that same language. If the customer wrote in Hindi, reply in Hindi (Devanagari script). If they wrote in Hinglish or mixed Hindi/English, reply in Hinglish. If they wrote in Gujarati, reply in Gujarati. If Spanish, reply in Spanish. If English, reply in standard English.

Write a personal, specific reply from the business owner that references at least one specific detail from the customer's feedback. Sound like a real person, not a template.`;

      if (!hasAnyAiProvider()) {
        reply = buildFallbackReply(feedback.rating, feedback.liked, feedback.improvement, data.tone);
      } else {
        const generated = await generateWithFailover(prompt, systemInstruction, { task: "reply" });
        reply = generated.text.trim();
        aiProvider = generated.provider;
        aiModel = generated.model;
        replyUsage = generated.usage;
        replyCost = estimateCostUsd(generated.provider, generated.usage);
      }
    } catch (err) {
      console.warn("AI reply generation failed on all providers, falling back to deterministic template:", err);
      reply = buildFallbackReply(feedback.rating, feedback.liked, feedback.improvement, data.tone);
      aiProvider = "fallback";
    }

    const generatedReply = await prisma.generatedReply.upsert({
      where: { feedbackId: data.feedbackId },
      create: {
        feedbackId: data.feedbackId,
        businessId: data.businessId,
        content: reply,
        tone: data.tone,
        status: "DRAFT",
      },
      update: { content: reply, tone: data.tone },
    });

    await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        businessId: data.businessId,
        action: "reply_generated",
        details: { feedbackId: data.feedbackId, tone: data.tone, provider: aiProvider, model: aiModel ?? null, usage: replyUsage ? { inputTokens: replyUsage.inputTokens, outputTokens: replyUsage.outputTokens } : null, costUsd: replyCost },
      },
    });

    if (aiProvider !== "fallback") {
      await consumeCredits(req, 1);
    }

    res.json({ reply: generatedReply, provider: aiProvider, model: aiModel ?? null, usage: replyUsage ?? null, costUsd: replyCost });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Generate reply error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Google review reply (dashboard) ─────────────────────────────────────────
// Previously the web client called a Next.js route that talked to Gemini
// directly: unauthenticated, unmetered, and outside the server's rate limits.
// This route keeps Google-review replies on the same authenticated, metered
// path as feedback replies.
const googleReplySchema = z.object({
  businessId: z.string(),
  reviewText: z.string().max(2000).optional().default(""),
  rating: z.number().min(1).max(5).optional(),
  tone: z.enum(["professional", "friendly", "formal"]).default("professional"),
});

router.post(
  "/google-review-reply",
  authRequired,
  requireSubscription,
  aiBurstLimiter,
  generateReplyLimiter,
  aiDailyLimiter,
  async (req: AuthRequest, res: Response) => {
    try {
      const data = googleReplySchema.parse(req.body);

      const creditCheck = checkCreditLimit(req.subscription!, 1);
      if (!creditCheck.allowed) {
        return res.status(403).json({
          error: "Insufficient credits. Please top up or upgrade your plan.",
          code: "INSUFFICIENT_CREDITS",
          remaining: 0,
        });
      }

      const business = await prisma.business.findFirst({
        where: { id: data.businessId, ...businessAccessWhere(req.userId, "manager") },
      });
      if (!business) return res.status(404).json({ error: "Business not found" });

      const toneGuide =
        data.tone === "friendly"
          ? "Warm, conversational, and personal — like a grateful business owner writing to a valued customer."
          : data.tone === "formal"
            ? "Polished, respectful, and professional — suitable for formal business correspondence."
            : "Balanced and professional with a personal touch — approachable but not overly casual.";

      const systemInstruction = `You write replies that a local business owner posts publicly under a customer's Google review.

Rules:
- Write in the first person as the business ("we", "our team").
- Be warm, specific, and human. Reference the concrete detail(s) the customer mentioned.
- Tone: ${toneGuide}
- Keep it to 2-3 sentences, under 60 words.
- For negative reviews: acknowledge the issue sincerely, apologize, and invite them to continue the conversation. Do NOT be defensive.
- Match the language of the customer's review.
- Never fabricate facts. Never offer specific compensation.
- Do not use hashtags or emojis.
- Output ONLY the reply text.`;

      const trimmedReview = (data.reviewText || "").trim();
      const prompt = `Business: ${business.name}
Star rating: ${data.rating !== undefined ? `${data.rating}/5` : "N/A"}
Customer review: "${trimmedReview || "(Customer left a star rating with no written comment)"}"

Write a single reply the owner can post.`;

      let reply = "";
      let provider: AiProvider = "fallback";
      let model: string | undefined;
      try {
        if (!hasAnyAiProvider()) {
          reply = buildFallbackReply(data.rating ?? 3, trimmedReview, "", data.tone);
        } else {
          const generated = await generateWithFailover(prompt, systemInstruction, { task: "reply" });
          reply = generated.text.trim();
          provider = generated.provider;
          model = generated.model;
        }
      } catch (err) {
        console.warn("Google review reply generation failed, using fallback:", err);
        reply = buildFallbackReply(data.rating ?? 3, trimmedReview, "", data.tone);
        provider = "fallback";
      }

      await prisma.activityLog.create({
        data: {
          userId: req.userId!,
          businessId: business.id,
          action: "google_reply_generated",
          details: { provider, model: model ?? null, tone: data.tone },
        },
      });

      if (provider !== "fallback") {
        await consumeCredits(req, 1);
      }

      res.json({ reply, provider, model: model ?? null });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid input", details: err.errors });
      }
      console.error("Google review reply error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  },
);

// ── T4: AI Talking Points Route (Moved from frontend to server for security) ──
const talkingPointsSchema = z.object({
  highlights: z.string().max(500).optional().default(""),
  selectedTopics: z.array(z.string()).optional().default([]),
  businessName: z.string().max(100).optional().default("a local business"),
  promptTopics: z.array(z.string()).optional().default([]),
  rating: z.number().min(1).max(5).optional(),
  language: z.string().max(30).optional().default("english"),
  businessSlug: z.string().max(200).optional(),
  industry: z.string().max(100).optional(),
  regenerate: z.boolean().optional().default(false),
});

// Review cache for generate-review (in addition to talking-points cache)
const reviewResultCache = new Map<string, { value: string; expiresAt: number }>();
function reviewCacheKey(highlights: string, business: string, rating: number, lang: string, topics: string[], industry = "") {
  return `${lang}:${rating}:${business}:${industry}:${highlights}:${topics.slice().sort().join(",")}`.slice(0, 512);
}

router.post("/talking-points", guestBurstLimiter, talkingPointsLimiter, guestDailyLimiter, async (req: Request, res: Response) => {
  try {
    const { highlights, selectedTopics, businessName, promptTopics, rating, language, businessSlug, industry, regenerate } = talkingPointsSchema.parse(req.body);

    // Cache check: skip external AI if we've seen this exact input recently
    const key = cacheKey(highlights, businessName, rating ?? 0, language, selectedTopics, promptTopics, industry || "");
    if (!regenerate) {
      const cached = resultCache.get(key);
      if (cached && cached.expiresAt > Date.now()) {
        return res.json({ talkingPoints: cached.value, cached: true });
      }
    }

    // If no AI provider keys are configured at all, use deterministic parser immediately without burning owner credits
    if (!hasAnyAiProvider()) {
      const talkingPoints = deriveTalkingPoints(highlights, selectedTopics);
      return res.json({ talkingPoints, provider: "fallback", usage: null, costUsd: 0 });
    }

    // Meter against the business owner (public flow has no user token).
    if (!(await chargeBusinessOwner(businessSlug))) {
      return outOfCredits(res);
    }

    let languageInstruction = "Write the reminder bullet points in clear, conversational English.";
    if (language === "hinglish") {
      languageInstruction = "Write the reminder bullet points in natural Hinglish — a casual mix of Hindi and English using ONLY the English/Latin alphabet (no Devanagari). Use everyday Hinglish like 'Aapne bataya ki food tasty tha', 'Staff bahut friendly laga', 'Service fast thi'. Avoid formal/translated Hindi.";
    } else if (language === "gujlish") {
      languageInstruction = "Write the reminder bullet points in natural Gujlish — a casual mix of Gujarati and English using ONLY the English/Latin alphabet (no Gujarati script). Use everyday Gujlish like 'Aapne kiyu ki service sari hati', 'Staff badha helpful lagya', 'Food maja aavyo'. Avoid formal/translated Gujarati.";
    } else if (language === "hindi") {
      languageInstruction = "Write the reminder bullet points in everyday Hindi using the Devanagari script (हिंदी). Use natural spoken Hindi, like 'आपने बताया कि खाना बहुत स्वादिष्ट था'.";
    } else if (language === "gujarati") {
      languageInstruction = "Write the reminder bullet points in everyday Gujarati using the Gujarati script (ગુજરાતી). Use natural spoken Gujarati, like 'તમે જણાવ્યું કે સેવા ઘણી સારી હતી'.";
    } else if (language === "marathi") {
      languageInstruction = "Write the reminder bullet points in everyday Marathi using the Devanagari script. Use natural spoken Marathi, like 'तुम्ही सांगितलं की सेवा खूप छान होती'.";
    } else if (language === "tamil") {
      languageInstruction = "Write the reminder bullet points in everyday Tamil using the Tamil script. Use natural spoken Tamil, like 'சேவை மிகவும் நன்றாக இருந்தது என்று சொன்னீர்கள்'.";
    } else if (language === "telugu") {
      languageInstruction = "Write the reminder bullet points in everyday Telugu using the Telugu script. Use natural spoken Telugu, like 'సేవ చాలా బాగుంది అని మీరు చెప్పారు'.";
    } else if (language === "bengali") {
      languageInstruction = "Write the reminder bullet points in everyday Bengali using the Bengali script. Use natural spoken Bengali, like 'আপনি বললেন সেবা খুব ভালো ছিল'.";
    } else if (language === "kannada") {
      languageInstruction = "Write the reminder bullet points in everyday Kannada using the Kannada script. Use natural spoken Kannada, like 'ಸೇವೆ ತುಂಬಾ ಚೆನ್ನಾಗಿತ್ತು ಅಂತ ನೀವು ಹೇಳಿದಿರಿ'.";
    } else if (language === "spanish") {
      languageInstruction = "Write the reminder bullet points in natural, conversational Spanish (español neutro/latinoamericano). Phrase bullets as gentle reminders like 'Mencionaste que la comida estuvo deliciosa', 'Destacaste la atención del personal', 'Te gustó el ambiente'. Avoid robotic or peninsular translations.";
    } else if (language === "french") {
      languageInstruction = "Write the reminder bullet points in natural, everyday Canadian French (français canadien / québécois standard, as written by a customer in Montréal or Québec City). Phrase bullets as gentle reminders like 'Vous avez mentionné que la nourriture était délicieuse', 'Vous avez souligné l'accueil du personnel', 'Vous avez aimé l'ambiance'. Use Canadian vocabulary (courriel, stationnement, souper for an evening meal). Avoid Anglicisms and avoid European-only phrasing.";
    }

    const SYSTEM_PROMPT = `You are a helpful assistant for a review tool that works for ALL business types — restaurants, clinics, salons, gyms, auto shops, home services, retail, D2C brands, agencies, professional services, and more.

CRITICAL RULES — follow them exactly:
1. You must NEVER write a review, sentence, or paragraph that the customer could copy and paste as their review.
2. You ONLY produce short reminder bullet points ("talking points") that help the customer remember what they wanted to say.
3. Every bullet must be grounded in a SPECIFIC detail the customer actually provided. Do not invent details, names, or experiences.
4. COMPLIANCE (Google 2026 policy): NEVER mention or suggest staff member names in any bullet point. This causes automatic review removal.
5. Phrase bullets as gentle reminders to the customer, e.g. "You mentioned the quality was great" — NOT as finished review prose.
6. Never use generic marketing phrases like "highly recommend", "amazing service", "10/10", "best ever".
7. Keep each bullet under 12 words.
8. If the customer gave very little detail, return fewer bullets rather than padding with generic ones.

Your goal is to jog the customer's memory so THEY write an authentic review in their own words on Google.`;

    const topicsLine = selectedTopics.length > 0
      ? `\nTopics they selected: ${selectedTopics.join(", ")}`
      : "";
    const bizTopicsLine = promptTopics.length > 0
      ? `\nSignature dishes, treatments, products, or services the business is known for (reference one only if the customer's notes show they tried it; never invent): ${promptTopics.join(", ")}`
      : "";
    const indKey = industry ? normalizeReviewIndustry(industry) : undefined;
    const indLabel = indKey ? REVIEW_INDUSTRY_LABELS[indKey] : undefined;
    const industryLine = indLabel ? `\nBusiness Category: ${indLabel}` : "";
    const prompt = `Business: ${businessName}${industryLine}
Customer's star rating: ${rating ?? "unknown"}/5
Customer's notes about their visit: "${highlights}"${topicsLine}${bizTopicsLine}

MANDATORY OUTPUT LANGUAGE (apply to every word of every bullet — this overrides everything):
${languageInstruction}

Produce 2-5 short reminder bullets grounded strictly in what the customer wrote above. If the customer notes above are non-empty, return at least 2 bullets — never an empty list. Respond with this exact JSON shape: {"talkingPoints": ["first reminder", "second reminder"]}. Every single word must be in the language stated in the MANDATORY OUTPUT LANGUAGE section.`;

    let talkingPoints: string[] = [];
    let tpProvider: string = "fallback";
    let tpBaseProvider: AiProvider = "fallback";
    let tpModel: string | undefined;
    let tpUsage: { inputTokens: number; outputTokens: number } | undefined;
    try {
      const generated = await generateWithFailover(prompt, SYSTEM_PROMPT, {
        task: "talking-points",
        language,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            talkingPoints: {
              type: "ARRAY",
              items: { type: "STRING" },
            },
          },
          required: ["talkingPoints"],
        },
      });
      tpProvider = generated.provider;
      tpBaseProvider = generated.provider;
      tpModel = generated.model;
      tpUsage = generated.usage;

      const parsed = JSON.parse(generated.text);
      talkingPoints = extractTalkingPoints(parsed);
      if (talkingPoints.length === 0) {
        console.warn(`AI talking points: unrecognized JSON shape from ${tpProvider}: ${generated.text.slice(0, 200)}`);
      }
    } catch (err) {
      console.warn("AI talking points generation failed on all providers, falling back to deterministic parser:", err);
      talkingPoints = deriveTalkingPoints(highlights, selectedTopics);
      tpProvider = "fallback";
      tpBaseProvider = "fallback";
    }
    // Empty AI output for non-empty input is a quality miss, not a valid answer:
    // fill deterministically from the customer's own words (never fabricate).
    if (talkingPoints.length === 0 && (highlights.trim().length >= 3 || selectedTopics.length > 0)) {
      talkingPoints = deriveTalkingPoints(highlights, selectedTopics);
      tpProvider = tpProvider === "fallback" ? "fallback" : `${tpProvider}+local-fill`;
    }

    // Cache result for 60 seconds
    resultCache.set(key, { value: talkingPoints, expiresAt: Date.now() + 60_000 });
    if (resultCache.size > 500) {
      const firstKey = resultCache.keys().next().value;
      if (firstKey) resultCache.delete(firstKey);
    }

    res.json({ talkingPoints, provider: tpProvider, model: tpModel ?? null, usage: tpUsage ?? null, costUsd: estimateCostUsd(tpBaseProvider, tpUsage) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Talking points API error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── T5: AI Review Draft Generation Route ──────────────────────────────────────
const generateReviewSchema = z.object({
  // Typed notes, or a whole spoken review in "tidy" mode.
  highlights: z.string().max(2000).optional().default(""),
  mode: z.enum(["draft", "tidy"]).optional().default("draft"),
  length: z.enum(["short", "detailed"]).optional().default("short"),
  selectedTopics: z.array(z.string()).optional().default([]),
  businessName: z.string().max(100).optional().default("a local business"),
  promptTopics: z.array(z.string()).optional().default([]),
  rating: z.number().min(1).max(5).optional(),
  language: z.string().max(30).optional().default("english"),
  talkingPoints: z.array(z.string()).optional().default([]),
  businessSlug: z.string().max(200).optional(),
  industry: z.string().max(100).optional(),
  regenerate: z.boolean().optional().default(false),
});

router.post("/generate-review", guestBurstLimiter, generateReviewLimiter, guestDailyLimiter, async (req: Request, res: Response) => {
  if (!getEnv().AI_REVIEW_DRAFTS_ENABLED) {
    return res.status(410).json({
      error: "Review drafts are turned off. Customers write their review in their own words using their talking points.",
      code: "REVIEW_DRAFTS_DISABLED",
    });
  }
  try {
    // promptTopics (business signature items) and talkingPoints are accepted for old clients but
    // never used: the review is written only from what the customer said and ticked.
    const { highlights, selectedTopics, businessName, rating, language, businessSlug, industry, regenerate, mode, length } = generateReviewSchema.parse(req.body);
    const source = `${highlights} ${selectedTopics.join(" ")}`;

    if (mode === "draft" && !hasCustomerInput(highlights, selectedTopics)) {
      return res.status(422).json({
        error: "Tell us a little about your visit first — tick an option, type a few words or tap the mic.",
        code: "NEED_CUSTOMER_INPUT",
      });
    }
    if (mode === "tidy" && highlights.trim().length < 3) {
      return res.json({ review: highlights, provider: "none", usage: null, costUsd: 0 });
    }

    // Cache check: return cached review on first load unless user clicked "Regenerate with AI"
    const gKey = `${mode}:${length}:${reviewCacheKey(highlights, businessName, rating ?? 0, language, selectedTopics, industry || "")}`;
    if (!regenerate) {
      const gCached = reviewResultCache.get(gKey);
      if (gCached && gCached.expiresAt > Date.now()) {
        return res.json({ review: gCached.value, cached: true });
      }
    }

    // Zero-key resilience: if no provider API key is configured, return compliant deterministic draft without charging credits
    if (!hasAnyAiProvider()) {
      const review = mode === "tidy" ? tidyTranscriptBasic(highlights) : groundedFallbackDraft(highlights, selectedTopics);
      return res.json({ review, provider: "fallback", usage: null, costUsd: 0 });
    }

    // Meter against the business owner (public flow has no user token).
    if (!(await chargeBusinessOwner(businessSlug))) {
      return outOfCredits(res);
    }

    const sentiment = !rating ? "neutral" : rating >= 4 ? "positive" : rating === 3 ? "neutral" : "negative";

    let languageInstruction = "Write the review draft in natural, conversational English. Use contractions (like 'I'd', 'wasn't', 'it's') and vary sentence lengths. Sound like a real customer typing on their phone.";
    if (language === "hinglish") {
      languageInstruction = "Write the review draft in natural Hinglish — a real, spontaneous mix of Hindi and English using ONLY the English/Latin alphabet (no Devanagari). DO NOT translate every word. Use common Hinglish patterns: Hindi verbs/nouns with English filler, e.g. 'Food bohot achha tha', 'Service bahut fast thi', 'Staff ne bahut accha treat kiya', 'Overall experience accha raha', 'Waiter ne bola ki wait karna padega'. Mix naturally — some sentences full English, some full Hindi in Latin script, some both. Avoid formal/translated Hindi. Sound like someone in Mumbai or Delhi typing a quick Google review.";
    } else if (language === "gujlish") {
      languageInstruction = "Write the review draft in natural Gujlish — a real, spontaneous mix of Gujarati and English using ONLY the English/Latin alphabet (no Gujarati script). DO NOT translate every word. Use common Gujlish patterns: Gujarati verbs/nouns with English filler, e.g. 'Service ghani saari hati', 'Food maja aavi gayo', 'Staff badha j helpful hati', 'Ane price pan reasonable che', 'Overall saro experience rahyo'. Mix naturally — some sentences full English, some full Gujarati in Latin script, some both. Avoid formal/translated Gujarati. Sound like someone in Ahmedabad or Vadodara typing a quick Google review.";
    } else if (language === "hindi") {
      languageInstruction = "Write the review draft in natural, conversational Hindi using Devanagari script (हिंदी). Use everyday spoken Hindi, not formal literary Hindi. Include common Hindi phrases real people use in reviews. Sound like someone casually sharing their experience on Google.";
    } else if (language === "gujarati") {
      languageInstruction = "Write the review draft in natural, conversational Gujarati using Gujarati script (ગુજરાતી). Use everyday spoken Gujarati, not formal literary Gujarati. Include common Gujarati phrases real people use in reviews. Sound like someone casually sharing their experience on Google.";
    } else if (language === "marathi") {
      languageInstruction = "Write the review draft in natural, conversational Marathi using Devanagari script. Use everyday spoken Marathi. Sound like someone casually sharing their experience on Google.";
    } else if (language === "tamil") {
      languageInstruction = "Write the review draft in natural, conversational Tamil using Tamil script. Use everyday spoken Tamil. Sound like someone casually sharing their experience on Google.";
    } else if (language === "telugu") {
      languageInstruction = "Write the review draft in natural, conversational Telugu using Telugu script. Use everyday spoken Telugu. Sound like someone casually sharing their experience on Google.";
    } else if (language === "bengali") {
      languageInstruction = "Write the review draft in natural, conversational Bengali using Bengali script. Use everyday spoken Bengali. Sound like someone casually sharing their experience on Google.";
    } else if (language === "kannada") {
      languageInstruction = "Write the review draft in natural, conversational Kannada using Kannada script. Use everyday spoken Kannada. Sound like someone casually sharing their experience on Google.";
    } else if (language === "spanish") {
      languageInstruction = "Write the review draft in natural, conversational Latin American / US Spanish (español neutro). Use everyday spoken phrasing like 'La comida estuvo riquísima', 'Nos atendieron de maravilla', 'El lugar tiene un ambiente muy agradable'. Avoid robotic or peninsular translations (use 'ustedes' or Latin American phrasing, not 'vosotros'). Sound like a genuine customer typing a quick review on their phone.";
    } else if (language === "french") {
      languageInstruction = "Write the review draft in natural, conversational Canadian French (français canadien / québécois standard), like a real customer in Québec typing a quick Google review on their phone. Use everyday phrasing like 'La bouffe était excellente', 'Le service était super sympathique', 'L'ambiance est vraiment agréable'. Use Canadian vocabulary (stationnement, souper, déjeuner for breakfast) and correct French accents and punctuation. No heavy slang (no joual), no Anglicisms, no European-only phrasing.";
    }

    const indKey = industry ? normalizeReviewIndustry(industry) : undefined;
    const indLabel = indKey ? REVIEW_INDUSTRY_LABELS[indKey] : undefined;
    const systemPrompt = mode === "tidy" ? TIDY_SYSTEM_PROMPT : DRAFT_SYSTEM_PROMPT;
    const prompt = mode === "tidy"
      ? buildTidyPrompt(highlights, languageInstruction)
      : buildDraftPrompt({ customerWords: highlights, selectedTopics, rating, businessName, industryLabel: indLabel, length, languageInstruction });
    void sentiment;

    let review = "";
    let reviewProvider: AiProvider = "fallback";
    let reviewModel: string | undefined;
    let reviewUsage: { inputTokens: number; outputTokens: number } | undefined;
    const fallback = () => (mode === "tidy" ? tidyTranscriptBasic(highlights) : groundedFallbackDraft(highlights, selectedTopics));
    try {
      // Up to two tries: if the first adds a detail the customer never gave, retry stricter.
      for (let attempt = 0; attempt < 2; attempt++) {
        const strict = attempt > 0 ? "\n\nYour last version added details the customer did not give. Use ONLY their words and ticked options." : "";
        const generated = await generateWithFailover(prompt + strict, systemPrompt, {
          task: "review",
          language,
          temperature: mode === "tidy" ? 0.2 : attempt > 0 ? 0.3 : regenerate ? 0.8 : 0.6,
        });
        const text = generated.text.trim().replace(/^["'“”]+|["'“”]+$/g, "");
        reviewProvider = generated.provider;
        reviewModel = generated.model;
        reviewUsage = generated.usage;
        const added = ungroundedDetails(text, source, businessName);
        const tooLong = mode === "tidy" && text.split(/\s+/).length > highlights.split(/\s+/).length * 1.3 + 5;
        if (!added.length && !tooLong && text) {
          review = text;
          break;
        }
        console.warn(`Review ${mode} rejected (added: ${added.join(", ") || "length"}); attempt ${attempt + 1}`);
      }
      if (!review) {
        review = fallback();
        reviewProvider = "fallback";
      }
    } catch (err) {
      console.warn("AI review help failed on all providers, using the customer's own words:", err);
      review = fallback();
      reviewProvider = "fallback";
    }

    // Cache AI results for 5 minutes (same input = same text). Never cache the offline
    // fallback, or a brief provider outage would block AI help for that input.
    if (reviewProvider !== "fallback") reviewResultCache.set(gKey, { value: review, expiresAt: Date.now() + 300_000 });
    if (reviewResultCache.size > 1000) {
      const firstKey = reviewResultCache.keys().next().value;
      if (firstKey) reviewResultCache.delete(firstKey);
    }

    res.json({ review, provider: reviewProvider, model: reviewModel ?? null, usage: reviewUsage ?? null, costUsd: estimateCostUsd(reviewProvider, reviewUsage) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Generate review error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── AI Insights: Summary of what customers are saying ──────────────────────
// Backend cache: 5-minute TTL to avoid redundant AI/DB calls on period switch
const insightsCache = new Map<string, { result: any; expiresAt: number }>();
const INSIGHTS_CACHE_TTL = 5 * 60 * 1000;

router.get("/insights/:businessId", authRequired, requireSubscription, aiBurstLimiter, insightsLimiter, aiDailyLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const creditCheck = checkCreditLimit(req.subscription!, 2);
    if (!creditCheck.allowed) {
      return res.status(403).json({ error: "Insufficient credits. Please top up or upgrade your plan.", code: "INSUFFICIENT_CREDITS", remaining: 0 });
    }

    const period = (req.query.period as string) || "month";
    const businessId = req.params.businessId as string;
    const userId = req.userId as string;

    const cacheKey = `${userId}:${businessId}:${period}`;
    const cached = insightsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.result);
    }

    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(userId, "viewer") },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const now = new Date();
    let periodStart: Date;
    let previousPeriodStart: Date;
    let trendDays: number;

    if (period === "week") {
      periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      previousPeriodStart = new Date(periodStart.getTime() - 7 * 24 * 60 * 60 * 1000);
      trendDays = 7;
    } else if (period === "all") {
      periodStart = new Date(0);
      previousPeriodStart = new Date(0);
      trendDays = 90;
    } else {
      periodStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      previousPeriodStart = new Date(periodStart.getTime() - 30 * 24 * 60 * 60 * 1000);
      trendDays = 30;
    }

    const [googleReviews, feedbackReviews, prevGoogleReviews, prevFeedbackReviews] = await Promise.all([
      prisma.googleReview.findMany({
        where: { businessId, createTime: { gte: periodStart } },
        orderBy: { createTime: "desc" },
        take: 50,
        select: { starRating: true, comment: true, createTime: true },
      }),
      prisma.feedback.findMany({
        where: { businessId, createdAt: { gte: periodStart } },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { rating: true, liked: true, improvement: true, privateNote: true, createdAt: true },
      }),
      period !== "all" ? prisma.googleReview.findMany({
        where: { businessId, createTime: { gte: previousPeriodStart, lt: periodStart } },
        orderBy: { createTime: "desc" },
        take: 50,
        select: { starRating: true, comment: true, createTime: true },
      }) : Promise.resolve([]),
      period !== "all" ? prisma.feedback.findMany({
        where: { businessId, createdAt: { gte: previousPeriodStart, lt: periodStart } },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { rating: true, liked: true, improvement: true, privateNote: true, createdAt: true },
      }) : Promise.resolve([]),
    ]);

    function mapReviews(google: any[], feedback: any[]): ReviewInput[] {
      return [
        ...google.map((g: any) => ({
          source: "google" as const,
          rating: g.starRating,
          text: g.comment || "",
          createdAt: g.createTime.toISOString(),
        })),
        ...feedback.map((f: any) => ({
          source: "feedback" as const,
          rating: f.rating,
          text: [f.liked, f.improvement, f.privateNote].filter(Boolean).join(". "),
          createdAt: f.createdAt.toISOString(),
        })),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const reviews = mapReviews(googleReviews, feedbackReviews);
    const previousReviews = mapReviews(prevGoogleReviews, prevFeedbackReviews);

    const { data: result, provider, model, usage } = await generateInsights(reviews, business.name, previousReviews, trendDays);
    const costUsd = estimateCostUsd(provider as AiProvider, usage);

    const response = { ...result, provider, model: model ?? null, usage, costUsd };
    insightsCache.set(cacheKey, { result: response, expiresAt: Date.now() + INSIGHTS_CACHE_TTL });
    if (insightsCache.size > 500) {
      const firstKey = insightsCache.keys().next().value;
      if (firstKey) insightsCache.delete(firstKey);
    }

    if (provider !== "fallback") {
      await consumeCredits(req, 2);
    }

    await prisma.activityLog.create({
      data: {
        userId,
        businessId,
        action: "insights_generated",
        details: { reviewCount: reviews.length, period, provider, model: model ?? null, usage: usage ? { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } : null, costUsd },
      },
    });

    res.json(response);
  } catch (err) {
    console.error("Insights API error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Safe AI router diagnostics (no secrets exposed)
router.get("/status", authRequired, (_req: AuthRequest, res: Response) => {
  res.json(getAiRouterStatus());
});

router.patch("/:replyId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const replyId = req.params.replyId as string;
    const { content } = z.object({
      content: z.string().min(1).max(5000),
    }).parse(req.body);

    const reply = await prisma.generatedReply.findUnique({
      where: { id: replyId },
      select: { id: true, businessId: true, content: true, tone: true, status: true },
    });

    if (!reply) {
      return res.status(404).json({ error: "Reply not found" });
    }

    const business = await prisma.business.findFirst({
      where: { id: reply.businessId, ...businessAccessWhere(req.userId, "manager") },
      select: { userId: true },
    });

    if (!business) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const updated = await prisma.generatedReply.update({
      where: { id: replyId },
      data: { content, status: "REPLIED" },
    });

    res.json({ reply: updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Update reply error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
