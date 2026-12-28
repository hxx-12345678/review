import { Router, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { getEnv } from "../config/env";
import { authRequired, AuthRequest } from "../middleware/auth";
import { businessAccessWhere } from "../utils/business-access";

const router = Router();

const generateDraftSchema = z.object({
  feedbackId: z.string(),
  businessId: z.string(),
});

const saveDraftSchema = z.object({
  feedbackId: z.string(),
  businessId: z.string(),
  content: z.string().min(1).max(5000),
});

router.post("/generate-draft", authRequired, async (req: AuthRequest, res: Response) => {
  // A business writing first-person review text for its customer is exactly what
  // Google's review policy and the FTC review rule warn against.
  if (!getEnv().OWNER_REVIEW_DRAFTS_ENABLED) {
    return res.status(410).json({ error: "Businesses can't write review text for customers. Customers write their own (with optional help) on the review page.", code: "REVIEW_DRAFTS_DISABLED" });
  }
  try {
    const data = generateDraftSchema.parse(req.body);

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

    const draft = buildDraftFromFeedback(feedback);

    const reviewDraft = await prisma.reviewDraft.upsert({
      where: { feedbackId: data.feedbackId },
      create: {
        feedbackId: data.feedbackId,
        businessId: data.businessId,
        content: draft,
      },
      update: { content: draft },
    });

    await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        businessId: data.businessId,
        action: "draft_generated",
        details: { feedbackId: data.feedbackId },
      },
    });

    res.json({ draft: reviewDraft });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Generate draft error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/save-draft", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = saveDraftSchema.parse(req.body);

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, ...businessAccessWhere(req.userId, "manager") },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const reviewDraft = await prisma.reviewDraft.upsert({
      where: { feedbackId: data.feedbackId },
      create: {
        feedbackId: data.feedbackId,
        businessId: data.businessId,
        content: data.content,
      },
      update: { content: data.content },
    });

    res.json({ draft: reviewDraft });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Save draft error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * PUBLIC endpoint — called by the customer (not the business owner) when they
 * tap "Write your review on Google". No auth token is available in the customer
 * flow. Security notes:
 *
 * - feedbackId is a CUID (25-char, cryptographically random) — not guessable.
 * - We look up the businessId FROM the feedback record in the DB, so the caller
 *   cannot spoof a different business.
 * - The only effect is incrementing a click counter and updating feedback status.
 *   No sensitive data is returned or modified in any harmful way.
 * - Rate limiting at the API gateway level (apiLimiter) still applies.
 */
router.post("/track-click", async (req: Request, res: Response) => {
  try {
    // Accept optional review content to save as the actual posted review.
    const { feedbackId, content } = z
      .object({
        feedbackId: z
          .string()
          .min(20)
          .max(30)
          .regex(/^c[a-z0-9]+$/, "Invalid feedback ID format"),
        content: z.string().max(5000).optional(),
      })
      .parse(req.body);

    // Look up the feedback to resolve the businessId server-side.
    // This prevents any caller from associating a click with an arbitrary business.
    const feedback = await prisma.feedback.findUnique({
      where: { id: feedbackId },
      select: {
        id: true,
        businessId: true,
        status: true,
        business: { select: { id: true, userId: true } },
      },
    });

    if (!feedback) {
      // Return 200 to avoid leaking whether an ID exists (prevents enumeration).
      return res.json({ success: true });
    }

    // Idempotent: if already redirected, don't double-count.
    if (feedback.status === "REDIRECTED_TO_GOOGLE") {
      return res.json({ success: true });
    }

    await prisma.$transaction(async (tx) => {
      await tx.reviewClick.create({
        data: {
          feedbackId: feedback.id,
          businessId: feedback.businessId,
          type: "google_redirect",
        },
      });
      await tx.feedback.update({
        where: { id: feedback.id },
        data: { status: "REDIRECTED_TO_GOOGLE" },
      });
      await tx.activityLog.create({
        data: {
          userId: feedback.business.userId,
          businessId: feedback.businessId,
          action: "google_click",
          details: { feedbackId: feedback.id },
        },
      });
      // Save the actual posted review text if provided.
      if (content && content.trim().length >= 3) {
        await tx.reviewDraft.upsert({
          where: { feedbackId: feedback.id },
          create: {
            feedbackId: feedback.id,
            businessId: feedback.businessId,
            content: content.trim(),
          },
          update: { content: content.trim() },
        });
      }
    });

    res.json({ success: true });
  } catch (err) {
    if (err instanceof z.ZodError) {
      // Return generic error — don't expose internal field names.
      return res.status(400).json({ error: "Invalid request" });
    }
    console.error("Track click error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/stats/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "viewer") },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const [
      totalFeedback,
      totalDrafts,
      totalClicks,
      ratingDistribution,
      recentGoogleReviews,
    ] = await Promise.all([
      prisma.feedback.count({ where: { businessId: business.id } }),
      prisma.reviewDraft.count({ where: { businessId: business.id } }),
      prisma.reviewClick.count({ where: { businessId: business.id } }),
      prisma.feedback.groupBy({
        by: ["rating"],
        where: { businessId: business.id },
        _count: true,
      }),
      prisma.googleReview.findMany({
        where: { businessId: business.id },
        orderBy: { createTime: "desc" },
        take: 10,
      }),
    ]);

    let recentFeedback: any[] = [];
    try {
      recentFeedback = await prisma.feedback.findMany({
        where: { businessId: business.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { reviewDraft: true },
      });
    } catch (fbErr: any) {
      if (fbErr?.code === "P2022") {
        recentFeedback = await prisma.feedback.findMany({
          where: { businessId: business.id },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            businessId: true,
            rating: true,
            liked: true,
            improvement: true,
            purchaseInfo: true,
            touchpoint: true,
            createdAt: true,
            reviewDraft: true,
          },
        });
      } else {
        throw fbErr;
      }
    }

    const conversionRate = totalFeedback > 0
      ? Math.round((totalClicks / totalFeedback) * 100)
      : 0;

    // Per-touchpoint funnel (last 90 days). ReviewClick belongs to a Feedback
    // row, so we can report feedback volume and Google-post taps per placement.
    const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000);
    const touchpointRows = await prisma.feedback.findMany({
      where: { businessId: business.id, createdAt: { gte: ninetyDaysAgo } },
      select: { touchpoint: true, _count: { select: { reviewClicks: true } } },
    });
    const touchpointMap = new Map<string, { feedback: number; clicks: number }>();
    for (const row of touchpointRows) {
      const key = row.touchpoint || "unattributed";
      const current = touchpointMap.get(key) || { feedback: 0, clicks: 0 };
      current.feedback += 1;
      current.clicks += row._count.reviewClicks;
      touchpointMap.set(key, current);
    }
    const touchpointBreakdown = Array.from(touchpointMap.entries())
      .map(([touchpoint, counts]) => ({
        touchpoint,
        feedback: counts.feedback,
        clicks: counts.clicks,
        conversionRate:
          counts.feedback > 0 ? Math.round((counts.clicks / counts.feedback) * 100) : 0,
      }))
      .sort((a, b) => b.feedback - a.feedback);

    res.json({
      stats: {
        totalFeedback,
        totalDrafts,
        totalClicks,
        conversionRate,
        ratingDistribution: ratingDistribution.map((r) => ({
          rating: r.rating,
          count: r._count,
        })),
        touchpointBreakdown,
      },
      recentFeedback,
      recentGoogleReviews,
    });
  } catch (err) {
    console.error("Get stats error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/trend/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "viewer") },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [allFeedback, allClicks] = await Promise.all([
      prisma.feedback.findMany({
        where: { businessId, createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true },
      }),
      prisma.reviewClick.findMany({
        where: { businessId, createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true },
      }),
    ]);

    const feedbackMap = new Map<string, number>();
    const clickMap = new Map<string, number>();

    for (const f of allFeedback) {
      const key = f.createdAt.toISOString().slice(0, 10);
      feedbackMap.set(key, (feedbackMap.get(key) || 0) + 1);
    }
    for (const c of allClicks) {
      const key = c.createdAt.toISOString().slice(0, 10);
      clickMap.set(key, (clickMap.get(key) || 0) + 1);
    }

    const result: { day: string; requests: number; reviews: number }[] = [];
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const month = d.toLocaleString("en-US", { month: "short" });
      const day = d.getDate();
      result.push({
        day: `${month} ${day}`,
        requests: feedbackMap.get(dateKey) || 0,
        reviews: clickMap.get(dateKey) || 0,
      });
    }

    res.json({ trend: result });
  } catch (err) {
    console.error("Get trend error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

function buildDraftFromFeedback(feedback: any): string {
  const parts: string[] = [];

  if (feedback.purchaseInfo) {
    parts.push(`I recently visited and ${feedback.purchaseInfo.toLowerCase()}.`);
  }

  if (feedback.liked) {
    parts.push(`What stood out to me was ${feedback.liked.toLowerCase()}.`);
  }

  if (feedback.rating >= 4) {
    parts.push("I had a great experience and would recommend them.");
  } else if (feedback.rating === 3) {
    parts.push("It was a decent experience overall.");
  } else {
    parts.push("There is room for improvement in their service.");
  }

  return parts.join(" ");
}

export default router;
