import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBrevoPayload,
  parseSender,
  resolveProvider,
  resolveSender,
  getEmailProviderStatus,
} from "./email-provider";

const base = {
  EMAIL_PROVIDER: "auto",
  SMTP_HOST: "",
  SMTP_PORT: 587,
  SMTP_USER: "",
  SMTP_PASS: "",
  SMTP_FROM: "noreply@beyondvyu.com",
  BREVO_API_KEY: "",
  BREVO_SMTP_HOST: "smtp-relay.brevo.com",
  BREVO_SMTP_PORT: 587,
  BREVO_SMTP_USER: "",
  BREVO_SMTP_PASS: "",
  BREVO_SENDER_EMAIL: "",
  BREVO_SENDER_NAME: "BEYONDVYU",
};

test("auto prefers the Brevo API key over SMTP", () => {
  const resolved = resolveProvider({
    ...base,
    BREVO_API_KEY: "xkeysib-test",
    SMTP_HOST: "smtp.gmail.com",
    SMTP_USER: "owner@example.com",
    SMTP_PASS: "app-password",
  });
  assert.equal(resolved.kind, "brevo-api");
});

test("auto uses the Brevo relay when only an SMTP key is set", () => {
  const resolved = resolveProvider({
    ...base,
    BREVO_SMTP_USER: "12345@smtp-brevo.com",
    BREVO_SMTP_PASS: "xsmtpsib-test",
  });
  assert.equal(resolved.kind, "brevo-smtp");
});

test("placeholder credentials are ignored", () => {
  const resolved = resolveProvider({
    ...base,
    BREVO_SMTP_USER: "you@example.com",
    BREVO_SMTP_PASS: "NEED_BREVO_SMTP_KEY",
  });
  assert.equal(resolved.kind, "none");
  assert.ok(resolved.missing.includes("BREVO_API_KEY"));
});

test("explicit provider mode never silently falls back", () => {
  const resolved = resolveProvider({
    ...base,
    EMAIL_PROVIDER: "brevo-api",
    SMTP_HOST: "smtp.gmail.com",
    SMTP_USER: "owner@example.com",
    SMTP_PASS: "app-password",
  });
  assert.equal(resolved.kind, "none");
  assert.match(resolved.reason, /BREVO_API_KEY/);
});

test("sender parses display names and rejects garbage", () => {
  assert.deepEqual(parseSender('"Cafe X" <hello@cafex.com>'), { email: "hello@cafex.com", name: "Cafe X" });
  assert.deepEqual(parseSender("hello@cafex.com"), { email: "hello@cafex.com", name: "BEYONDVYU" });
  assert.equal(parseSender("not-an-email"), null);
  assert.equal(parseSender(""), null);
});

test("BREVO_SENDER_EMAIL wins over SMTP_FROM and keeps the sender name", () => {
  const sender = resolveSender({ ...base, SMTP_FROM: "cptjacksprw@gmail.com", BREVO_SENDER_EMAIL: "reviews@beyondvyu.com" });
  assert.deepEqual(sender, { email: "reviews@beyondvyu.com", name: "BEYONDVYU" });
});

test("status reports missing env names, never values", () => {
  const status = getEmailProviderStatus({ ...base, BREVO_API_KEY: "xkeysib-secret" });
  assert.equal(status.provider, "brevo-api");
  assert.equal(status.configured, true);
  assert.ok(!JSON.stringify(status).includes("xkeysib-secret"));
});

test("Brevo payload carries sender, reply-to, text and tags", () => {
  const payload = buildBrevoPayload(
    {
      to: "customer@example.com",
      subject: "How was your visit?",
      html: "<p>hi</p>",
      text: "hi",
      replyTo: "owner@cafex.com",
      tags: ["review-request"],
    },
    { email: "reviews@beyondvyu.com", name: "Cafe X" },
  );
  assert.deepEqual(payload.sender, { email: "reviews@beyondvyu.com", name: "Cafe X" });
  assert.deepEqual(payload.to, [{ email: "customer@example.com" }]);
  assert.equal(payload.replyTo?.email, "owner@cafex.com");
  assert.equal(payload.textContent, "hi");
  assert.deepEqual(payload.tags, ["review-request"]);
});
