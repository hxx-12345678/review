import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFollowUps,
  countMatchedFeedback,
  normalizeEmailAddress,
  normalizePhoneDigits,
  summarizeRatings,
} from "./reputation-metrics";

const day = 86400000;
const now = new Date("2026-12-10T12:00:00.000Z");

test("empty ratings report no average instead of an invented one", () => {
  const summary = summarizeRatings([], now);
  assert.equal(summary.total, 0);
  assert.equal(summary.average, null);
  assert.equal(summary.daysSinceMostRecent, null);
  assert.deepEqual(
    summary.distribution.map((row) => row.count),
    [0, 0, 0, 0, 0],
  );
});

test("rating summary uses real counts for distribution, velocity and recency", () => {
  const rows = [
    { rating: 5, createdAt: new Date(now.getTime() - 2 * day) },
    { rating: 4, createdAt: new Date(now.getTime() - 10 * day) },
    { rating: 1, createdAt: new Date(now.getTime() - 45 * day) },
    { rating: 5, createdAt: new Date(now.getTime() - 50 * day) },
  ];
  const summary = summarizeRatings(rows, now);
  assert.equal(summary.total, 4);
  assert.equal(summary.average, 3.8);
  assert.equal(summary.last30, 2);
  assert.equal(summary.previous30, 2);
  assert.equal(summary.velocityChangePct, 0);
  assert.equal(summary.daysSinceMostRecent, 2);
  assert.deepEqual(summary.distribution.map((row) => row.count), [1, 0, 0, 1, 2]);
  assert.equal(summary.negative, 1);
});

test("velocity is null when there is no prior period", () => {
  const summary = summarizeRatings([{ rating: 5, createdAt: new Date(now.getTime() - day) }], now);
  assert.equal(summary.velocityChangePct, null);
});

test("contact normalisation is stable", () => {
  assert.equal(normalizeEmailAddress("  Guest@Example.COM "), "guest@example.com");
  assert.equal(normalizePhoneDigits("+1 (512) 555-0199"), "15125550199");
});

test("email request matches feedback inside the 14-day window only", () => {
  const requests = [
    { channel: "email" as const, identifier: "Guest@Example.com", createdAt: new Date(now.getTime() - 10 * day) },
  ];
  const inside = countMatchedFeedback(
    [{ email: "guest@example.com", phone: null, createdAt: new Date(now.getTime() - 8 * day) }],
    requests,
  );
  assert.equal(inside, 1);

  const beforeRequest = countMatchedFeedback(
    [{ email: "guest@example.com", phone: null, createdAt: new Date(now.getTime() - 12 * day) }],
    requests,
  );
  assert.equal(beforeRequest, 0);

  const tooOld = countMatchedFeedback(
    [{ email: "guest@example.com", phone: null, createdAt: new Date(now.getTime() - 2 * day) }],
    [{ channel: "email" as const, identifier: "guest@example.com", createdAt: new Date(now.getTime() - 30 * day) }],
  );
  assert.equal(tooOld, 0);

  const otherGuest = countMatchedFeedback(
    [{ email: "other@example.com", phone: null, createdAt: new Date(now.getTime() - 8 * day) }],
    requests,
  );
  assert.equal(otherGuest, 0);
});

test("phone matching compares the last 10 digits", () => {
  const requests = [
    { channel: "whatsapp" as const, identifier: "+91 98765 43210", createdAt: new Date(now.getTime() - 3 * day) },
  ];
  const matched = countMatchedFeedback(
    [{ email: null, phone: "9876543210", createdAt: new Date(now.getTime() - day) }],
    requests,
  );
  assert.equal(matched, 1);
});

test("follow-ups are ordered urgent first and driven by real counts", () => {
  const items = buildFollowUps({
    googleConnected: false,
    googleNeedsReply: 0,
    googleOldestWaitingDays: null,
    unresolvedLowFeedback: 2,
    totalReviews: 1,
    requestsSent: 0,
    daysSinceMostRecent: 45,
  });
  assert.equal(items[0].id, "low-feedback");
  assert.equal(items[0].tone, "urgent");
  assert.ok(items.some((item) => item.id === "connect-google"));
  assert.ok(items.some((item) => item.id === "send-requests"));
  assert.ok(items.some((item) => item.id === "recency"));
});

test("no follow-ups are invented when everything is healthy", () => {
  const items = buildFollowUps({
    googleConnected: true,
    googleNeedsReply: 0,
    googleOldestWaitingDays: null,
    unresolvedLowFeedback: 0,
    totalReviews: 25,
    requestsSent: 10,
    daysSinceMostRecent: 3,
  });
  assert.deepEqual(items, []);
});
