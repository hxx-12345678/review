import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_SMS_LENGTH,
  REVIEW_REQUEST_COOLDOWN_DAYS,
  buildReviewRequestSms,
  normalizeEmailAddress,
  reviewRequestCooldownStart,
  reviewRequestEmailFooter,
} from "./review-request-compliance";

test("US SMS names the sender and adds opt-out language", () => {
  const sms = buildReviewRequestSms({ body: "How was your visit? https://x.co/r/a", businessName: "Joe's Dental", nanpDestination: true });
  assert.ok(sms.startsWith("Joe's Dental: "));
  assert.ok(sms.endsWith("Reply STOP to opt out."));
});

test("does not duplicate the business name or the opt-out line", () => {
  const body = "Thanks for visiting Joe's Dental! Review: https://x.co. Text STOP to end.";
  const sms = buildReviewRequestSms({ body, businessName: "Joe's Dental", nanpDestination: true });
  assert.equal(sms, body);
});

test("non-NANP messages get no STOP footer", () => {
  const sms = buildReviewRequestSms({ body: "Feedback for Cafe X: link", businessName: "Cafe X", nanpDestination: false });
  assert.equal(sms, "Feedback for Cafe X: link");
});

test("long bodies are shortened but the opt-out line survives", () => {
  const sms = buildReviewRequestSms({ body: "a ".repeat(400), businessName: "B", nanpDestination: true });
  assert.ok(sms.length <= MAX_SMS_LENGTH);
  assert.ok(sms.endsWith("Reply STOP to opt out."));
});

test("cooldown window and email normalisation", () => {
  const now = new Date("2026-12-09T00:00:00.000Z");
  assert.equal(now.getTime() - reviewRequestCooldownStart(now).getTime(), REVIEW_REQUEST_COOLDOWN_DAYS * 86400000);
  assert.equal(normalizeEmailAddress("  Jane@Example.COM "), "jane@example.com");
});

test("email footer identifies the sender, address and how to stop", () => {
  const footer = reviewRequestEmailFooter({ businessName: "Joe's Dental", businessLocation: "12 Main St, Austin, TX" });
  assert.match(footer, /Joe's Dental, 12 Main St, Austin, TX/);
  assert.match(footer, /unsubscribe/);
});
