import { Router, Response } from "express";
import { prisma } from "../config/database";
import { authRequired, AuthRequest } from "../middleware/auth";
import { buildFallbackInsights, type ReviewInput } from "../utils/gemini";
import {
  buildFollowUps,
  countMatchedFeedback,
  normalizeEmailAddress,
  summarizeRatings,
  type ReviewRequestRow,
} from "../features/reputation/reputation-metrics";
import { businessAccessWhere } from "../utils/business-access";

const router = Router();

const EMAIL_ACTIONS = ["review_request_email_sent", "multi_platform_email_sent"];
const SMS_ACTIONS = ["review_request_sms_sent", "multi_platform_sms_sent"];

function detailsOf(value: unknown): Record<string, any> {
  return value && typeof value === "object" ? (value as Record<string, any>) : {};
}

function clampWindow(raw: unknown): number {
  const days = Number(raw);
  if (!Number.isFinite(days)) return 90;
  return Math.min(365, Math.max(14, Math.round(days)));
}

/**
 * GET /api/reputation/overview/:businessId
 *
 * Real reputation data only. Every metric is computed from rows we store:
 * private feedback, synced Google reviews, review requests we sent, and
 * Meta-confirmed WhatsApp statuses. Metrics that cannot be derived from stored
 * data (for example Google reply latency, because reply timestamps are not
 * stored) are returned as null with an explicit reason instead of an estimate.
 */
router.get("/overview/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    const windowDays = clampWindow(req.query.days);
    const now = new Date();
    const windowStart = new Date(now.getTime() - windowDays * 86400000);

    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "viewer") },
      select: { id: true, name: true, slug: true, location: true, industry: true, website: true },
    });
    if (!business) return res.status(404).json({ error: "Business not found" });

    const [
      feedbackRows,
      googleReviewRows,
      googleAccount,
      requestLogs,
      whatsappRequests,
      latestCheck,
    ] = await Promise.all([
      prisma.feedback.findMany({
        where: { businessId, createdAt: { gte: windowStart } },
        orderBy: { createdAt: "desc" },
        take: 1000,
        select: {
          id: true,
          rating: true,
          liked: true,
          improvement: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          touchpoint: true,
          status: true,
          createdAt: true,
          generatedReply: { select: { status: true, updatedAt: true } },
        },
      }),
      prisma.googleReview.findMany({
        where: { businessId },
        orderBy: { createTime: "desc" },
        take: 500,
        select: {
          id: true,
          reviewerName: true,
          starRating: true,
          comment: true,
          createTime: true,
          syncedAt: true,
          reviewReply: true,
          replyStatus: true,
        },
      }),
      prisma.googleAccount.findUnique({
        where: { businessId },
        select: { id: true, googleLocationId: true, updatedAt: true },
      }),
      prisma.activityLog.findMany({
        where: {
          businessId,
          createdAt: { gte: windowStart },
          action: { in: [...EMAIL_ACTIONS, ...SMS_ACTIONS] },
        },
        select: { action: true, details: true, createdAt: true },
        take: 3000,
      }),
      prisma.whatsAppMessage.findMany({
        where: {
          businessId,
          direction: "OUTBOUND",
          createdAt: { gte: windowStart },
          template: { is: { useCase: "REVIEW_REQUEST" } },
        },
        select: {
          id: true,
          status: true,
          createdAt: true,
          contact: { select: { phone: true } },
        },
        take: 3000,
      }),
      prisma.aiVisibilityCheck.findFirst({
        where: { businessId, status: "completed" },
        orderBy: { createdAt: "desc" },
        select: { id: true, score: true, shareSlug: true, createdAt: true, subScores: true },
      }),
    ]);

    const feedbackRatings = feedbackRows.map((row) => ({ rating: row.rating, createdAt: row.createdAt }));
    const googleRatings = googleReviewRows
      .filter((row) => row.createTime >= windowStart)
      .map((row) => ({ rating: row.starRating, createdAt: row.createTime }));

    const ratings = {
      combined: summarizeRatings([...feedbackRatings, ...googleRatings], now),
      feedback: summarizeRatings(feedbackRatings, now),
      google: summarizeRatings(googleRatings, now),
    };

    // ── Response backlog ──────────────────────────────────────────────────────
    const googleReplied = googleReviewRows.filter(
      (row) => row.replyStatus === "REPLIED" || Boolean(row.reviewReply),
    );
    const googleNeedsReply = googleReviewRows.filter(
      (row) => row.replyStatus !== "REPLIED" && !row.reviewReply,
    );
    const oldestGoogleWaiting = googleNeedsReply.reduce<Date | null>(
      (oldest, row) => (!oldest || row.createTime < oldest ? row.createTime : oldest),
      null,
    );
    const googleOldestWaitingDays = oldestGoogleWaiting
      ? Math.max(0, Math.floor((now.getTime() - oldestGoogleWaiting.getTime()) / 86400000))
      : null;

    const feedbackReplied = feedbackRows.filter((row) => row.generatedReply?.status === "REPLIED");
    const lowRatingUnresolved = feedbackRows.filter(
      (row) => row.rating <= 2 && row.generatedReply?.status !== "REPLIED",
    );

    // ── Review requests sent ──────────────────────────────────────────────────
    const emailRequests = requestLogs.filter((log) => EMAIL_ACTIONS.includes(log.action));
    const smsRequests = requestLogs.filter((log) => SMS_ACTIONS.includes(log.action));
    const whatsappStatusCounts = {
      sent: whatsappRequests.filter((row) => row.status === "SENT").length,
      delivered: whatsappRequests.filter((row) => row.status === "DELIVERED").length,
      read: whatsappRequests.filter((row) => row.status === "READ").length,
      failed: whatsappRequests.filter((row) => row.status === "FAILED").length,
    };

    const requestRows: ReviewRequestRow[] = [
      ...emailRequests.map((log) => {
        const details = detailsOf(log.details);
        return {
          channel: "email" as const,
          identifier: normalizeEmailAddress(details.toEmailNormalized || details.toEmail || details.email),
          createdAt: log.createdAt,
        };
      }),
      ...smsRequests.map((log) => {
        const details = detailsOf(log.details);
        return {
          channel: "sms" as const,
          identifier: String(details.toE164 || details.toPhone || details.phoneNumber || ""),
          createdAt: log.createdAt,
        };
      }),
      ...whatsappRequests.map((row) => ({
        channel: "whatsapp" as const,
        identifier: row.contact?.phone || "",
        createdAt: row.createdAt,
      })),
    ];

    const requestsSent =
      emailRequests.length + smsRequests.length + whatsappRequests.length;
    const matchedFeedback = countMatchedFeedback(
      feedbackRows.map((row) => ({
        email: row.customerEmail,
        phone: row.customerPhone,
        createdAt: row.createdAt,
      })),
      requestRows,
    );

    // ── Themes from real review text ──────────────────────────────────────────
    const reviewInputs: ReviewInput[] = [
      ...feedbackRows.map((row) => ({
        source: "feedback" as const,
        rating: row.rating,
        text: [row.liked, row.improvement].filter(Boolean).join(". "),
        createdAt: row.createdAt.toISOString(),
      })),
      ...googleReviewRows
        .filter((row) => row.createTime >= windowStart)
        .map((row) => ({
          source: "google" as const,
          rating: row.starRating,
          text: row.comment || "",
          createdAt: row.createTime.toISOString(),
        })),
    ].filter((row) => row.text.trim().length > 0);

    const insights = buildFallbackInsights(reviewInputs, business.name);

    const lastReviewAt = googleReviewRows.reduce<Date | null>(
      (latest, row) => (!latest || row.createTime > latest ? row.createTime : latest),
      null,
    );
    const lastSyncAt = googleReviewRows.reduce<Date | null>(
      (latest, row) => (!latest || row.syncedAt > latest ? row.syncedAt : latest),
      null,
    );

    const followUps = buildFollowUps({
      googleConnected: Boolean(googleAccount),
      googleNeedsReply: googleNeedsReply.length,
      googleOldestWaitingDays,
      unresolvedLowFeedback: lowRatingUnresolved.length,
      totalReviews: ratings.combined.total,
      requestsSent,
      daysSinceMostRecent: ratings.combined.daysSinceMostRecent,
    });

    res.json({
      business,
      windowDays,
      generatedAt: now.toISOString(),
      ratings,
      responses: {
        google: {
          total: googleReviewRows.length,
          replied: googleReplied.length,
          needsReply: googleNeedsReply.length,
          responseRatePct: googleReviewRows.length
            ? Math.round((googleReplied.length / googleReviewRows.length) * 100)
            : null,
          oldestWaitingDays: googleOldestWaitingDays,
          medianResponseHours: null,
          medianResponseReason:
            "Google reply timestamps are not stored, so response time cannot be calculated yet. Response rate and backlog are exact.",
        },
        feedback: {
          total: feedbackRows.length,
          replied: feedbackReplied.length,
          needsFollowUp: feedbackRows.length - feedbackReplied.length,
          lowRatingUnresolved: lowRatingUnresolved.length,
          responseRatePct: feedbackRows.length
            ? Math.round((feedbackReplied.length / feedbackRows.length) * 100)
            : null,
          medianResponseHours: null,
          medianResponseReason:
            "Private feedback replies do not record a sent time, so response time cannot be calculated yet.",
        },
      },
      requests: {
        sent: requestsSent,
        byChannel: {
          email: emailRequests.length,
          sms: smsRequests.length,
          whatsapp: whatsappRequests.length,
        },
        whatsappStatus: whatsappStatusCounts,
        matchedFeedback,
        // One request can produce several feedback rows, and a feedback row can
        // match more than one request, so this is capped at 100%.
        matchRatePct: requestsSent
          ? Math.min(100, Math.round((matchedFeedback / requestsSent) * 100))
          : null,
        note:
          "A match means the feedback used the same email or last 10 phone digits as a request sent in the previous 14 days. It is a lower bound: QR scans and customers who use another contact detail are not counted.",
      },
      themes: {
        summary: insights.summary,
        praises: insights.topPraises.slice(0, 5),
        complaints: insights.topComplaints.slice(0, 5),
        analysedReviews: reviewInputs.length,
      },
      google: {
        connected: Boolean(googleAccount),
        locationId: googleAccount?.googleLocationId || null,
        reviewsSynced: googleReviewRows.length,
        lastReviewAt: lastReviewAt ? lastReviewAt.toISOString() : null,
        lastSyncedAt: lastSyncAt ? lastSyncAt.toISOString() : null,
      },
      aiVisibility: latestCheck
        ? {
            id: latestCheck.id,
            score: latestCheck.score,
            shareSlug: latestCheck.shareSlug,
            createdAt: latestCheck.createdAt.toISOString(),
            live: (latestCheck.subScores as any)?.method === "live",
            namedAnswers: (latestCheck.subScores as any)?.namedAnswers ?? null,
            totalAnswers: (latestCheck.subScores as any)?.totalAnswers ?? null,
          }
        : null,
      followUps,
      methodology: {
        sources: [
          "Private feedback collected through your QR, links and requests",
          "Google reviews synced from your connected Business Profile",
          "Review requests you sent by email, SMS and WhatsApp",
          "Meta message-status webhooks for WhatsApp delivery",
        ],
        excluded: [
          "No competitor data is fetched or inferred",
          "No review is counted twice; Google reviews are keyed by Google review id",
          "Delivery is never inferred from an accepted API request — only from a Meta DELIVERED/READ webhook",
        ],
      },
    });
  } catch (err) {
    console.error("Reputation overview error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
