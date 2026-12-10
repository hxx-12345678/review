import { Router, Response, Request } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { authRequired, AuthRequest } from "../middleware/auth";
import { requireSubscription, consumeCredits, checkCreditLimit } from "../middleware/subscription";
import { aiBurstLimiter, aiDailyLimiter } from "../middleware/rate-limit";
import { buildFallbackInsights, generateWithFailover, hasAnyAiProvider } from "../utils/gemini";
import { generateQueries } from "../integrations/ai-visibility/query-generator";
import { scoreFromCompleteness, compositeScore, customerReputationFromFeedback, engineMentionRate } from "../integrations/ai-visibility/scorer";
import { computeGap } from "../integrations/ai-visibility/gap";
import type { EngineResult, EngineName } from "../integrations/ai-visibility/types";
import type { FixAction } from "../integrations/ai-visibility/types";

const router = Router();

function slugify(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40); }

router.post("/visibility-check", authRequired, requireSubscription, aiBurstLimiter, aiDailyLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({ businessId: z.string(), city: z.string().optional(), website: z.string().optional() });
    const { businessId, city, website } = schema.parse(req.body);
    const business = await prisma.business.findFirst({ where: { id: businessId, userId: req.userId } });
    if (!business) return res.status(404).json({ error: "Business not found" });

    const existingCount = await prisma.aiVisibilityCheck.count({ where: { businessId } });
    const isFirst = existingCount === 0;
    const cost = isFirst ? 0 : 2;
    if (cost > 0) {
      const check = checkCreditLimit(req.subscription!, cost);
      if (!check.allowed) return res.status(403).json({ error: "Insufficient credits", code: "INSUFFICIENT_CREDITS" });
    }

    const resolvedCity = (city || business.location || "").trim();
    if (!resolvedCity) {
      return res.status(400).json({ error: "Add a city to your business profile before running this estimate." });
    }
    const resolvedWebsite = website || business.website || "";
    const hasWebsite = !!resolvedWebsite;
    // Hours and photo count are not fetched from Google yet. Treating them as
    // known would invent data, so the estimate only scores fields we have.
    const hasHours = false;
    const photoCount = 0;
    const queries = generateQueries(business.industry as string, resolvedCity, business.name, 8);

    // Gather review stats
    const feedbacks = await prisma.feedback.findMany({ where: { businessId }, take: 100 });
    const googleReviews = await prisma.googleReview.findMany({ where: { businessId }, take: 100 });
    const totalReviews = feedbacks.length + googleReviews.length;
    // No default rating: a missing average is 0, not an invented 4.2. The
    // scorer treats 0 as "no rating evidence" and the UI shows the sample size.
    const avgRating = totalReviews
      ? (feedbacks.reduce((s, f) => s + f.rating, 0) + googleReviews.reduce((s, g) => s + g.starRating, 0)) / totalReviews
      : 0;
    const thirtyAgo = new Date(Date.now() - 30 * 86400000);
    const reviewsLast30 = [...feedbacks.filter((f) => new Date(f.createdAt) >= thirtyAgo), ...googleReviews.filter((g) => new Date(g.createTime) >= thirtyAgo)].length;

    const sub = scoreFromCompleteness({ hasWebsite, hasHours, photoCount, reviewCount: totalReviews, reviewsLast30, avgRating });
    const biz = business!;
    const engines: EngineName[] = ["chatgpt", "gemini", "perplexity", "google_ai"];
    const activeEngines = existingCount === 0 ? engines.slice(0, 2) : engines;
    let aiSucceeded = false;

    // Batch all 8 queries per engine (2-4 LLM requests total instead of 16-32 concurrent calls)
    // to prevent hitting free-tier RPM ceilings and slash token cost by ~8x.
    async function pollEngineBatch(engine: EngineName, batchQueries: string[]): Promise<EngineResult[]> {
      const start = Date.now();
      if (!hasAnyAiProvider()) {
        return batchQueries.map((query) => ({
          engine,
          query,
          mentioned: false,
          cited: false,
          snippet: "No AI API key configured — showing completeness-based score",
          citations: [],
          latencyMs: 0,
        }));
      }
      try {
        const prompt = `Business: "${biz.name}" in ${resolvedCity} (${biz.industry})
Website: ${resolvedWebsite || "none"}
Reviews: ${
          totalReviews
            ? `${totalReviews} total (${reviewsLast30} in last 30d), avg rating ${avgRating.toFixed(1)}`
            : "none on file yet — do not assume a rating or review count"
        }

Customer AI search queries to evaluate for "${engine}":
${batchQueries.map((q, idx) => `${idx + 1}. "${q}"`).join("\n")}

For each query, evaluate whether ${engine} answering that query would realistically recommend "${biz.name}".
Return valid JSON: {"results": [{"query": string, "mentioned": boolean, "cited": boolean, "snippet": string (<=20 words why), "citations": string[] (website URL if cited else [])}]}.`;
        const system = `You are an AI visibility auditor for ${engine}. Be honest and realistic, not promotional. Set cited=true only if the business website would be linked as a source.`;
        const raw = (
          await generateWithFailover(prompt, system, {
            task: "visibility",
            responseMimeType: "application/json",
            // 8 queries x up to ~20-word snippets plus JSON overhead, and
            // thinking tokens share this budget on reasoning models.
            maxTokens: 3000,
            responseSchema: {
              type: "OBJECT",
              properties: {
                results: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      query: { type: "STRING" },
                      mentioned: { type: "BOOLEAN" },
                      cited: { type: "BOOLEAN" },
                      snippet: { type: "STRING" },
                      citations: { type: "ARRAY", items: { type: "STRING" } },
                    },
                    required: ["query", "mentioned", "cited"],
                  },
                },
              },
              required: ["results"],
            },
          })
        ).text;
        const parsed = JSON.parse(raw);
        aiSucceeded = true;
        const rows = Array.isArray(parsed?.results) ? parsed.results : [];
        const latencyMs = Date.now() - start;
        return batchQueries.map((q, i) => {
          const match = rows[i] || rows.find((r: any) => r?.query === q) || {};
          return {
            engine,
            query: q,
            mentioned: !!match.mentioned,
            cited: !!match.cited,
            snippet: typeof match.snippet === "string" ? match.snippet : "",
            citations: Array.isArray(match.citations) ? match.citations : [],
            latencyMs,
          };
        });
      } catch {
        return batchQueries.map((query) => ({
          engine,
          query,
          mentioned: false,
          cited: false,
          snippet: "Engine unavailable — showing completeness-based estimate",
          citations: [],
          latencyMs: Date.now() - start,
        }));
      }
    }

    const engineResults: EngineResult[] = [];
    for (const engine of activeEngines) {
      const batchRes = await pollEngineBatch(engine, queries);
      engineResults.push(...batchRes);
    }
    const mentionRate = engineMentionRate(engineResults);
    const citationRate = engineResults.filter((r) => r.cited).length / Math.max(engineResults.length, 1) * 100;
    const score = compositeScore(sub, mentionRate, citationRate);

    // Customer truth via insights helper (deterministic if no key)
    const reviewInputs = [
      ...feedbacks.map((f) => ({ source: "feedback" as const, rating: f.rating, text: [f.liked, f.improvement].filter(Boolean).join(". "), createdAt: f.createdAt.toISOString() })),
      ...googleReviews.map((g) => ({ source: "google" as const, rating: g.starRating, text: g.comment || "", createdAt: g.createTime.toISOString() })),
    ].slice(0, 30);
    const fallback = buildFallbackInsights(reviewInputs, business.name);
    const positivePct = fallback.metrics.positivePercent;
    const customerReputation = totalReviews ? customerReputationFromFeedback(positivePct) : 0;
    const gap = totalReviews ? computeGap(customerReputation, score) : 0;

    const totalForPct = Math.max(totalReviews, 1);
    const customerTruth = {
      loves: fallback.topPraises.slice(0, 3).map((p) => ({ phrase: p.phrase, count: p.count, pct: Math.round((p.count / totalForPct) * 100) })),
      complaints: fallback.topComplaints.slice(0, 2).map((c) => ({ phrase: c.phrase, count: c.count, pct: Math.round((c.count / totalForPct) * 100) })),
      missingThemes: gap > 20 ? fallback.topPraises.slice(0, 2).map((p) => p.phrase) : [],
    };
    // This table used to compare customer phrases to "AI themes" derived from the
    // same phrases, which was circular. Keep it empty rather than show a metric
    // that cannot be grounded. The UI shows customer themes separately.
    const alignmentTable: any[] = [];

    // Score drivers, not arbitrary targets or competitor data. Each row is one
    // component of the completeness estimate, with the real counts behind it.
    const benchmarks =
      totalReviews > 0
        ? [
            {
              name: "Review freshness",
              score: sub.reviewFreshness,
              gapReasons: [
                `${reviewsLast30} review${reviewsLast30 === 1 ? "" : "s"} in the last 30 days across feedback and Google.`,
              ],
            },
            {
              name: "Review volume and rating",
              score: sub.reputationStrength,
              gapReasons: [
                `${totalReviews} review${totalReviews === 1 ? "" : "s"} on file, average ${avgRating.toFixed(1)}/5.`,
              ],
            },
            {
              name: "Profile signals",
              score: sub.consistency,
              gapReasons: [
                hasWebsite ? "A website is on file." : "No website is on file.",
                "Opening hours and photos are not fetched from Google yet, so they are not scored.",
              ],
            },
          ]
        : [];

    const fixes: FixAction[] = [
      {
        id: "1",
        title: "Increase review recency",
        why: `You have ${reviewsLast30} review${reviewsLast30 === 1 ? "" : "s"} in the last 30 days. A practical target is 10+ for freshness.`,
        generateType: "response_plan",
      },
      {
        id: "2",
        title: hasWebsite
          ? `Put "${customerTruth.loves[0]?.phrase || "what customers praise"}" on your website`
          : "Add a website for your business",
        why: hasWebsite
          ? `Customers mention this ${customerTruth.loves[0]?.count || 0} time${(customerTruth.loves[0]?.count || 0) === 1 ? "" : "s"}. Make sure the page says it in your own words.`
          : "No website is stored on your business profile. A simple page with services, location and hours helps customers and AI assistants.",
        generateType: "service_section",
      },
      {
        id: "3",
        title: `Address recurring complaint: ${customerTruth.complaints[0]?.phrase || "the most common issue"}`,
        why: customerTruth.complaints[0]
          ? `Mentioned ${customerTruth.complaints[0].count} time${customerTruth.complaints[0].count === 1 ? "" : "s"} in your feedback. Create a task with an owner and resolution note.`
          : "No recurring complaint has been detected yet. Keep collecting feedback so a theme can be identified.",
        generateType: "response_plan",
      },
      {
        id: "4",
        title: `Add an FAQ about "${customerTruth.loves[0]?.phrase || "your top service"}"`,
        why: "Turn a real customer theme into a clear question and answer on your website. Do not invent details you cannot verify.",
        generateType: "faq",
      },
      {
        id: "5",
        title: "Verify your business information",
        why: "Check that your name, address, phone, hours and website match across Google, your website and social profiles. We have not verified a mismatch — this is a checklist item.",
        generateType: "inconsistency",
      },
    ];

    const shareSlug = `${slugify(business.name)}-${resolvedCity.toLowerCase().replace(/\s+/g, "-")}-${Math.random().toString(36).slice(2, 6)}`;

    const created = await prisma.aiVisibilityCheck.create({
      data: {
        businessId,
        shareSlug,
        status: "completed",
        score,
        subScores: sub as any,
        customerReputation,
        gap,
        queries: queries as any,
        engineResults: engineResults as any,
        competitors: benchmarks as any,
        customerTruth: customerTruth as any,
        alignmentTable: alignmentTable as any,
        fixes: fixes as any,
      },
    });

    // Only charge when at least one AI batch actually returned a usable answer.
    // A total provider outage should not consume the owner's paid credits.
    if (cost > 0 && aiSucceeded) await consumeCredits(req, cost);
    await prisma.activityLog.create({ data: { userId: req.userId!, businessId, action: "ai_visibility_check", details: { score, gap } } });

    res.json({ check: created });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid input", details: err.errors });
    console.error("visibility-check error", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/visibility-check/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  const businessId = req.params.businessId as string;
  const business = await prisma.business.findFirst({ where: { id: businessId, userId: req.userId } });
  if (!business) return res.status(404).json({ error: "Business not found" });
  const checks = await prisma.aiVisibilityCheck.findMany({ where: { businessId }, orderBy: { createdAt: "desc" }, take: 10 });
  res.json({ checks });
});

router.get("/visibility-check/share/:shareSlug", async (req: Request, res: Response) => {
  const shareSlug = req.params.shareSlug as string;
  const check = await prisma.aiVisibilityCheck.findUnique({ where: { shareSlug }, include: { business: { select: { name: true, location: true, industry: true } } } });
  if (!check) return res.status(404).json({ error: "Not found" });
  res.json({ check });
});

router.post("/visibility-check/:id/fix", authRequired, requireSubscription, aiBurstLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const id = req.params.id as string;
    const { fixIndex } = z.object({ fixIndex: z.number().min(0).max(10) }).parse(req.body);
    const check = await prisma.aiVisibilityCheck.findUnique({ where: { id } });
    if (!check) return res.status(404).json({ error: "Check not found" });
    const business = await prisma.business.findFirst({ where: { id: check.businessId, userId: req.userId } });
    if (!business) return res.status(403).json({ error: "Unauthorized" });
    const cc = checkCreditLimit(req.subscription!, 1);
    if (!cc.allowed) return res.status(403).json({ error: "Insufficient credits", code: "INSUFFICIENT_CREDITS" });

    const fixes = (check.fixes as any[]) || [];
    const target = fixes[fixIndex];
    if (!target) return res.status(400).json({ error: "Invalid fixIndex" });

    let content = "";
    let usedFallback = false;
    try {
      const ct = (check.customerTruth as any) || {};
      const loves = (ct.loves || []).map((l: any) => `${l.phrase} (${l.count})`).join(", ") || "—";
      const complaints = (ct.complaints || []).map((c: any) => `${c.phrase} (${c.count})`).join(", ") || "—";
      if (!hasAnyAiProvider()) {
        usedFallback = true;
        const loc = business.location || "your area";
        content = `${business.name} (${loc}) — Action Plan for ${target.title}:\n• Highlight customer strengths: ${loves}\n• Address recurring friction: ${complaints}\n• Add structured local FAQ and service details to ${business.website || "your website"} mentioning ${loc}.`;
      } else {
        const prompt = `Business: ${business.name} (${business.industry}) | Location: ${business.location} | Website: ${business.website || "none"} | Gap: ${check.gap} pts (Customer ${check.customerReputation} vs AI ${check.score})\nCustomer evidence (from ${business.name} reviews): Loves: ${loves}. Complaints: ${complaints}.\nFix to generate: ${target.title} — ${target.why} — type ${target.generateType}\nRules: Use actual customer phrases above, mention ${business.location} once, no generic filler ("premier", "exceptional experience", "welcome"), keep description 90-110 words, FAQ must be 5 Q/A valid JSON array with location-specific answers, service_section 2 short paragraphs + 4 bullets grounded in loves, inconsistency: a verification checklist only — do not invent addresses, phone numbers or example values, response_plan: 4-step checklist tied to complaint. No hallucinated address/phone. Return plain text (or JSON for faq).`;
        content = (await generateWithFailover(prompt, "You are a precise business copywriter. Ground every sentence in customer evidence provided. No template filler. If FAQ, output only JSON array.", { task: "visibility" })).text;
        if (target.generateType === "faq") content = content.replace(/```json|```/g, "").trim();
      }
    } catch {
      usedFallback = true;
      content = `${business.name} — ${target.title}: Focus on real customer evidence (${target.why}) on your website and Google Business Profile for ${business.location}.`;
    }
    fixes[fixIndex] = { ...target, content };
    const updated = await prisma.aiVisibilityCheck.update({ where: { id }, data: { fixes: fixes as any } });
    if (!usedFallback) await consumeCredits(req, 1);
    res.json({ check: updated });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid input", details: err.errors });
    console.error("fix error", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
