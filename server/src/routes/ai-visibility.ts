import { Router, Response, Request } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { authRequired, AuthRequest } from "../middleware/auth";
import { requireSubscription, consumeCredits, checkCreditLimit } from "../middleware/subscription";
import { aiBurstLimiter, aiDailyLimiter } from "../middleware/rate-limit";
import { buildFallbackInsights, generateWithFailover, hasAnyAiProvider } from "../utils/gemini";
import { cityFromLocation, generateQueries } from "../integrations/ai-visibility/query-generator";
import {
  askEngine,
  buildLiveFixes,
  hasLiveEngines,
  liveEngines,
  LIVE_MAX_QUESTIONS,
  LIVE_SAMPLES_PER_QUESTION,
  runLiveCheck,
  summarizeLive,
} from "../integrations/ai-visibility/live";
import { businessAccessWhere } from "../utils/business-access";

const router = Router();

/** A check still "running" after this long was cut off (server restart). */
const STALE_RUN_MS = 6 * 60 * 1000;
/** Answers drift; re-running within minutes only burns credits. */
const MIN_INTERVAL_MS = 10 * 60 * 1000;

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40);
}

const QuestionSchema = z.string().trim().min(8, "Each question needs a few words").max(160);

/** Completed checks that count against the free first check (partial runs don't). */
async function fullCheckCount(businessId: string) {
  const done = await prisma.aiVisibilityCheck.findMany({ where: { businessId, status: "completed" }, select: { subScores: true } });
  return done.filter((c) => !(c.subScores as any)?.partial).length;
}

async function markStale(businessId: string) {
  await prisma.aiVisibilityCheck.updateMany({
    where: { businessId, status: "running", createdAt: { lt: new Date(Date.now() - STALE_RUN_MS) } },
    data: { status: "failed", subScores: { method: "live", error: "The check was interrupted. No credits were used." } as any },
  });
}

router.post("/visibility-check", authRequired, requireSubscription, aiBurstLimiter, aiDailyLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      businessId: z.string(),
      city: z.string().trim().max(80).optional(),
      website: z.string().optional(),
      questions: z.array(QuestionSchema).min(1).max(LIVE_MAX_QUESTIONS).optional(),
    });
    const body = schema.parse(req.body);
    const business = await prisma.business.findFirst({ where: { id: body.businessId, ...businessAccessWhere(req.userId, "manager") } });
    if (!business) return res.status(404).json({ error: "Business not found" });
    const businessId = business.id;

    if (!hasLiveEngines()) {
      return res.status(503).json({ error: "AI visibility checks are unavailable right now. No credits were used.", code: "AI_UNAVAILABLE" });
    }

    await markStale(businessId);
    const running = await prisma.aiVisibilityCheck.findFirst({ where: { businessId, status: "running" } });
    if (running) return res.status(409).json({ error: "A check is already running for this business.", check: running });

    const last = await prisma.aiVisibilityCheck.findFirst({ where: { businessId, status: "completed" }, orderBy: { createdAt: "desc" } });
    if (last && Date.now() - last.createdAt.getTime() < MIN_INTERVAL_MS && (last.subScores as any)?.method === "live") {
      const mins = Math.ceil((MIN_INTERVAL_MS - (Date.now() - last.createdAt.getTime())) / 60000);
      return res.status(429).json({
        error: `You ran a check a few minutes ago. AI answers need time to change — try again in ${mins} min.`,
        code: "TOO_SOON",
      });
    }

    const cost = (await fullCheckCount(businessId)) === 0 ? 0 : 2;
    if (cost > 0) {
      const cc = checkCreditLimit(req.subscription!, cost);
      if (!cc.allowed) return res.status(403).json({ error: "Insufficient credits", code: "INSUFFICIENT_CREDITS" });
    }

    const city = (body.city || cityFromLocation(business.location, business.country)).trim();
    if (!city) return res.status(400).json({ error: "Add your town or city so we can ask AI about your area." });
    const website = (body.website ?? business.website ?? "").trim();
    const questions = [...new Set((body.questions?.length ? body.questions : generateQueries(business.industry, city, business.name, LIVE_MAX_QUESTIONS, business.country)).map((q) => q.trim()))];

    const engines = liveEngines();
    const planned = questions.length * engines.length * LIVE_SAMPLES_PER_QUESTION;
    const shareSlug = `${slugify(business.name)}-${slugify(city)}-${Math.random().toString(36).slice(2, 7)}`;
    const check = await prisma.aiVisibilityCheck.create({
      data: {
        businessId,
        shareSlug,
        status: "running",
        score: 0,
        subScores: { method: "live", progress: { done: 0, total: planned }, city, cost } as any,
        customerReputation: 0,
        gap: 0,
        queries: questions as any,
        engineResults: [] as any,
        competitors: [] as any,
        customerTruth: {} as any,
        alignmentTable: [] as any,
        fixes: [] as any,
      },
    });
    res.status(202).json({ check });

    // The answers take 30-90 seconds. Run after responding; the page polls.
    void finishLiveCheck({ req, checkId: check.id, business, city, website, questions, cost, planned }).catch(async (err) => {
      console.error("visibility-check run error", err);
      await prisma.aiVisibilityCheck
        .update({ where: { id: check.id }, data: { status: "failed", subScores: { method: "live", error: "Something went wrong. No credits were used." } as any } })
        .catch(() => {});
    });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: err.errors[0]?.message || "Invalid input", details: err.errors });
    console.error("visibility-check error", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

async function finishLiveCheck(input: {
  req: AuthRequest;
  checkId: string;
  business: { id: string; name: string; website: string | null; userId: string };
  city: string;
  website: string;
  questions: string[];
  cost: number;
  planned: number;
}) {
  const { req, checkId, business, city, website, questions, cost, planned } = input;
  let lastWrite = 0;
  const engines = liveEngines();
  const rows = await runLiveCheck({
    questions,
    businessName: business.name,
    website,
    city,
    engines,
    ask: (engine, q) => askEngine(engine, q),
    onProgress: async (done, total) => {
      if (Date.now() - lastWrite < 1500 && done !== total) return;
      lastWrite = Date.now();
      await prisma.aiVisibilityCheck
        .update({ where: { id: checkId }, data: { subScores: { method: "live", progress: { done, total }, city, cost } as any } })
        .catch(() => {});
    },
  });

  const { summary, competitors, sources } = summarizeLive(rows, { city, samples: LIVE_SAMPLES_PER_QUESTION, engines, website });

  if (summary.totalAnswers === 0) {
    await prisma.aiVisibilityCheck.update({
      where: { id: checkId },
      data: {
        status: "failed",
        engineResults: rows as any,
        subScores: { ...summary, error: "None of the AI engines answered. No credits were used. Please try again later." } as any,
      },
    });
    return;
  }

  const feedbacks = await prisma.feedback.findMany({ where: { businessId: business.id }, take: 100, orderBy: { createdAt: "desc" } });
  const googleReviews = await prisma.googleReview.findMany({ where: { businessId: business.id }, take: 100, orderBy: { createTime: "desc" } });
  const reviewInputs = [
    ...feedbacks.map((f) => ({ source: "feedback" as const, rating: f.rating, text: [f.liked, f.improvement].filter(Boolean).join(". "), createdAt: f.createdAt.toISOString() })),
    ...googleReviews.map((g) => ({ source: "google" as const, rating: g.starRating, text: g.comment || "", createdAt: g.createTime.toISOString() })),
  ].slice(0, 30);
  const insights = buildFallbackInsights(reviewInputs, business.name);
  const totalReviews = feedbacks.length + googleReviews.length;
  const totalForPct = Math.max(totalReviews, 1);
  const customerTruth = {
    loves: insights.topPraises.slice(0, 3).map((p) => ({ phrase: p.phrase, count: p.count, pct: Math.round((p.count / totalForPct) * 100) })),
    complaints: insights.topComplaints.slice(0, 2).map((c) => ({ phrase: c.phrase, count: c.count, pct: Math.round((c.count / totalForPct) * 100) })),
    missingThemes: [],
  };

  const missedQuestions = summary.perQuestion.filter((q) => q.total > 0 && q.named === 0).map((q) => q.query);
  const fixes = buildLiveFixes({ summary, sources, competitors, hasWebsite: !!website, praise: customerTruth.loves, missedQuestions });

  // Charge only when most answers came back; a half-failed run is on us, and
  // it does not use up the free first check either.
  const partial = summary.totalAnswers < planned / 2;
  const charged = cost > 0 && !partial;
  await prisma.aiVisibilityCheck.update({
    where: { id: checkId },
    data: {
      status: "completed",
      score: summary.mentionRate,
      subScores: { ...summary, cost, charged, partial } as any,
      engineResults: rows as any,
      competitors: competitors as any,
      alignmentTable: sources as any,
      customerTruth: customerTruth as any,
      fixes: fixes as any,
      customerReputation: 0,
      gap: 0,
    },
  });
  if (charged) await consumeCredits(req, cost);
  await prisma.activityLog
    .create({ data: { userId: business.userId, businessId: business.id, action: "ai_visibility_check", details: { mentionRate: summary.mentionRate, answers: summary.totalAnswers } } })
    .catch(() => {});
}

router.get("/visibility-check/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  const businessId = req.params.businessId as string;
  const business = await prisma.business.findFirst({ where: { id: businessId, ...businessAccessWhere(req.userId, "viewer") } });
  if (!business) return res.status(404).json({ error: "Business not found" });
  await markStale(businessId);
  const checks = await prisma.aiVisibilityCheck.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: 10 });
  const city = cityFromLocation(business.location, business.country);
  const lastLive = checks.find((c) => c.status === "completed" && (c.subScores as any)?.method === "live");
  const completedCount = await fullCheckCount(businessId);
  res.json({
    checks,
    setup: {
      city: (lastLive?.subScores as any)?.city || city,
      website: business.website || "",
      // Same questions as last time keep runs comparable.
      questions: lastLive ? (lastLive.queries as string[]) : generateQueries(business.industry, city, business.name, LIVE_MAX_QUESTIONS, business.country),
      suggested: generateQueries(business.industry, city || "your town", business.name, LIVE_MAX_QUESTIONS, business.country),
      engines: liveEngines().map((e) => ({ id: e.id, label: e.label })),
      samplesPerQuestion: LIVE_SAMPLES_PER_QUESTION,
      maxQuestions: LIVE_MAX_QUESTIONS,
      nextCost: completedCount === 0 ? 0 : 2,
      available: hasLiveEngines(),
    },
  });
});

router.get("/visibility-check/share/:shareSlug", async (req: Request, res: Response) => {
  const shareSlug = req.params.shareSlug as string;
  const check = await prisma.aiVisibilityCheck.findUnique({
    where: { shareSlug },
    include: { business: { select: { name: true, location: true, industry: true } } },
  });
  if (!check || check.status !== "completed") return res.status(404).json({ error: "Not found" });
  // Full answer text and the owner's review themes stay private.
  const rows = ((check.engineResults as any[]) || []).map((r) => ({ ...r, answer: undefined }));
  res.json({ check: { ...check, engineResults: rows, customerTruth: {}, fixes: [] } });
});

router.post("/visibility-check/:id/fix", authRequired, requireSubscription, aiBurstLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const id = req.params.id as string;
    const { fixIndex } = z.object({ fixIndex: z.number().min(0).max(10) }).parse(req.body);
    const check = await prisma.aiVisibilityCheck.findUnique({ where: { id } });
    if (!check) return res.status(404).json({ error: "Check not found" });
    const business = await prisma.business.findFirst({ where: { id: check.businessId, ...businessAccessWhere(req.userId, "manager") } });
    if (!business) return res.status(403).json({ error: "Unauthorized" });
    const cc = checkCreditLimit(req.subscription!, 1);
    if (!cc.allowed) return res.status(403).json({ error: "Insufficient credits", code: "INSUFFICIENT_CREDITS" });

    const fixes = (check.fixes as any[]) || [];
    const target = fixes[fixIndex];
    if (!target) return res.status(400).json({ error: "Invalid fixIndex" });

    const ct = (check.customerTruth as any) || {};
    const loves = (ct.loves || []).map((l: any) => `${l.phrase} (${l.count})`).join(", ") || "none recorded yet";
    const complaints = (ct.complaints || []).map((c: any) => `${c.phrase} (${c.count})`).join(", ") || "none recorded yet";
    const summary = (check.subScores as any) || {};
    const missed = ((summary.perQuestion as any[]) || []).filter((q) => q.total > 0 && q.named === 0).map((q) => q.query);
    const questions = (check.queries as string[]) || [];
    const competitors = ((check.competitors as any[]) || []).slice(0, 3).map((c) => c.name).join(", ") || "none";
    const place = summary.city || business.location || "your area";

    if (!hasAnyAiProvider()) {
      return res.status(503).json({ error: "Draft writing is unavailable right now. No credits were used.", code: "AI_UNAVAILABLE" });
    }

    let content = "";
    try {
      const rules: Record<string, string> = {
        faq: `Write 5 FAQ entries as a JSON array of {"q","a"}. Use these customer questions where you can: ${(missed.length ? missed : questions).join(" | ")}. Answers 2-3 sentences, mention ${place} where natural.`,
        service_section: `Write a website section: one short paragraph (60-80 words) on what ${business.name} does and where, then 4 bullets grounded in what customers praise.`,
        description: `Write a 90-110 word business description for Google Business Profile and directories.`,
        response_plan: `Write a 4-step plan to get more recent Google reviews from real customers (ask at the right moment, make it one tap, reply to every review, follow up once). No incentives for reviews.`,
        inconsistency: `Write a short checklist to make the business details identical on every listing site AI answers use. Do not invent addresses, phone numbers or example values.`,
      };
      const prompt = `Business: ${business.name} (${business.industry}) in ${place}. Website: ${business.website || "none"}.
Live AI check: named in ${summary.namedAnswers ?? "?"} of ${summary.totalAnswers ?? "?"} AI answers. Businesses AI named instead: ${competitors}.
What customers praise: ${loves}. What customers complain about: ${complaints}.
Task: ${target.title}. Why: ${target.why}. Evidence: ${target.evidence || "—"}.
${rules[target.generateType] || rules.description}
Rules: plain, specific words; no filler like "premier" or "exceptional experience"; never invent facts, prices, awards, years in business, addresses or phone numbers — use [brackets] for anything the owner must fill in. Do not mention competitors by name.`;
      content = (await generateWithFailover(prompt, "You write short, factual copy for small local businesses. You never invent facts.", { task: "visibility" })).text;
      if (target.generateType === "faq") content = content.replace(/```json|```/g, "").trim();
    } catch {
      return res.status(502).json({ error: "Could not write the draft right now. No credits were used." });
    }
    fixes[fixIndex] = { ...target, content };
    const updated = await prisma.aiVisibilityCheck.update({ where: { id }, data: { fixes: fixes as any } });
    await consumeCredits(req, 1);
    res.json({ check: updated });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid input", details: err.errors });
    console.error("fix error", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
