/**
 * Pure reputation calculations.
 *
 * Everything here works on real rows. Nothing invents a rating, a benchmark or
 * a review volume: when there is no data the summary reports zero count and a
 * null average so the UI can say "not enough data yet".
 */

export type RatingRow = { rating: number; createdAt: Date };

export interface RatingSummary {
  total: number;
  /** One decimal place, or null when there are no ratings. */
  average: number | null;
  distribution: Array<{ stars: number; count: number; pct: number }>;
  positive: number;
  neutral: number;
  negative: number;
  last30: number;
  previous30: number;
  /** Percent change in review volume, 30d vs the 30d before that. Null when the prior period is empty. */
  velocityChangePct: number | null;
  mostRecentAt: string | null;
  daysSinceMostRecent: number | null;
}

export function summarizeRatings(rows: RatingRow[], now: Date = new Date()): RatingSummary {
  const total = rows.length;
  const average = total
    ? Math.round((rows.reduce((sum, row) => sum + row.rating, 0) / total) * 10) / 10
    : null;

  const distribution = [1, 2, 3, 4, 5].map((stars) => {
    const count = rows.filter((row) => row.rating === stars).length;
    return { stars, count, pct: total ? Math.round((count / total) * 100) : 0 };
  });

  const thirty = 30 * 86400000;
  const nowMs = now.getTime();
  const last30 = rows.filter((row) => nowMs - row.createdAt.getTime() <= thirty).length;
  const previous30 = rows.filter((row) => {
    const age = nowMs - row.createdAt.getTime();
    return age > thirty && age <= thirty * 2;
  }).length;

  const mostRecent = rows.reduce<Date | null>(
    (latest, row) => (!latest || row.createdAt > latest ? row.createdAt : latest),
    null,
  );

  return {
    total,
    average,
    distribution,
    positive: rows.filter((row) => row.rating >= 4).length,
    neutral: rows.filter((row) => row.rating === 3).length,
    negative: rows.filter((row) => row.rating <= 2).length,
    last30,
    previous30,
    velocityChangePct:
      previous30 > 0 ? Math.round(((last30 - previous30) / previous30) * 100) : null,
    mostRecentAt: mostRecent ? mostRecent.toISOString() : null,
    daysSinceMostRecent: mostRecent
      ? Math.max(0, Math.floor((nowMs - mostRecent.getTime()) / 86400000))
      : null,
  };
}

export function normalizeEmailAddress(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase();
}

export function normalizePhoneDigits(value: string | null | undefined): string {
  return (value || "").replace(/\D/g, "");
}

/** Last 10 digits, so "+1 512 555 0199" and "5125550199" match. */
function phoneKey(value: string): string {
  const digits = normalizePhoneDigits(value);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export type RequestChannel = "email" | "sms" | "whatsapp";
export type ReviewRequestRow = {
  channel: RequestChannel;
  /** Normalized email or raw phone. Empty identifiers are ignored. */
  identifier: string;
  createdAt: Date;
};

export type FeedbackContactRow = {
  email: string | null;
  phone: string | null;
  createdAt: Date;
};

const MATCH_WINDOW_DAYS = 14;
/** Allow a few seconds of clock skew between the request log and the row insert. */
const CLOCK_SKEW_MS = 60_000;

/**
 * Count feedback submissions that share an email or phone with a request sent
 * in the previous 14 days. This is a lower bound, not full attribution:
 * customers who use a different contact detail, or who scan the QR instead, are
 * not counted.
 */
export function countMatchedFeedback(
  feedback: FeedbackContactRow[],
  requests: ReviewRequestRow[],
): number {
  const byEmail = new Map<string, number[]>();
  const byPhone = new Map<string, number[]>();

  for (const request of requests) {
    const timestamp = request.createdAt.getTime();
    if (request.channel === "email") {
      const key = normalizeEmailAddress(request.identifier);
      if (!key) continue;
      const list = byEmail.get(key) || [];
      list.push(timestamp);
      byEmail.set(key, list);
    } else {
      const key = phoneKey(request.identifier);
      if (key.length < 10) continue;
      const list = byPhone.get(key) || [];
      list.push(timestamp);
      byPhone.set(key, list);
    }
  }

  const windowMs = MATCH_WINDOW_DAYS * 86400000;
  let matched = 0;

  for (const row of feedback) {
    const feedbackAt = row.createdAt.getTime();
    const emailKey = normalizeEmailAddress(row.email);
    const phone = phoneKey(row.phone || "");
    const candidates = [
      ...(emailKey ? byEmail.get(emailKey) || [] : []),
      ...(phone.length >= 10 ? byPhone.get(phone) || [] : []),
    ];
    const isMatch = candidates.some(
      (sentAt) => sentAt <= feedbackAt + CLOCK_SKEW_MS && feedbackAt - sentAt <= windowMs,
    );
    if (isMatch) matched += 1;
  }

  return matched;
}

export type ReputationFollowUp = {
  id: string;
  tone: "urgent" | "attention" | "info";
  title: string;
  detail: string;
  href: string;
  actionLabel: string;
};

export function buildFollowUps(input: {
  googleConnected: boolean;
  googleNeedsReply: number;
  googleOldestWaitingDays: number | null;
  unresolvedLowFeedback: number;
  totalReviews: number;
  requestsSent: number;
  daysSinceMostRecent: number | null;
}): ReputationFollowUp[] {
  const items: ReputationFollowUp[] = [];

  if (input.googleNeedsReply > 0) {
    items.push({
      id: "google-replies",
      tone: input.googleOldestWaitingDays !== null && input.googleOldestWaitingDays >= 7 ? "urgent" : "attention",
      title: `Reply to ${input.googleNeedsReply} Google review${input.googleNeedsReply === 1 ? "" : "s"}`,
      detail:
        input.googleOldestWaitingDays !== null
          ? `The oldest unanswered review is ${input.googleOldestWaitingDays} day${input.googleOldestWaitingDays === 1 ? "" : "s"} old.`
          : "These reviews have no published reply yet.",
      href: "/v2/gbp",
      actionLabel: "Open Google reviews",
    });
  }

  if (input.unresolvedLowFeedback > 0) {
    items.push({
      id: "low-feedback",
      tone: "urgent",
      title: `Follow up on ${input.unresolvedLowFeedback} low-rating customer${input.unresolvedLowFeedback === 1 ? "" : "s"}`,
      detail: "These guests left 1–2 stars and have no completed reply or resolution note.",
      href: "/dashboard/inbox?maxRating=2",
      actionLabel: "Open feedback inbox",
    });
  }

  if (!input.googleConnected) {
    items.push({
      id: "connect-google",
      tone: "info",
      title: "Connect your Google Business Profile",
      detail: "We can only show Google ratings, review velocity and reply backlog after you connect the profile.",
      href: "/dashboard/settings",
      actionLabel: "Connect Google",
    });
  }

  if (input.totalReviews < 3) {
    items.push({
      id: "collect-reviews",
      tone: "info",
      title: "Collect your first reviews",
      detail:
        input.totalReviews === 0
          ? "No private feedback or Google reviews are stored yet. Put the QR at billing or checkout and ask your team to point guests to it."
          : `You have ${input.totalReviews} review${input.totalReviews === 1 ? "" : "s"}. A few more will make the rating and themes meaningful.`,
      href: "/dashboard/qr",
      actionLabel: "Open QR & links",
    });
  }

  if (input.requestsSent === 0) {
    items.push({
      id: "send-requests",
      tone: "info",
      title: "Send your first review request",
      detail: "Send a tracked SMS, email or WhatsApp request from QR & links. Every send records consent before it goes out.",
      href: "/dashboard/qr",
      actionLabel: "Send a request",
    });
  }

  if (
    input.daysSinceMostRecent !== null &&
    input.daysSinceMostRecent >= 30 &&
    input.totalReviews > 0
  ) {
    items.push({
      id: "recency",
      tone: "attention",
      title: "Your newest review is getting old",
      detail: `The most recent review is ${input.daysSinceMostRecent} days old. Recent reviews carry more weight with customers.`,
      href: "/dashboard/qr",
      actionLabel: "Request a review",
    });
  }

  const order = { urgent: 0, attention: 1, info: 2 } as const;
  return items.sort((a, b) => order[a.tone] - order[b.tone]);
}
