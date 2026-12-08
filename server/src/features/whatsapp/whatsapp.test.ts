import assert from "assert";
import crypto from "crypto";
import {
  buildReviewUrl,
  buildSendComponents,
  buildTemplateComponents,
  classifyWhatsAppSendError,
  countPlaceholders,
  isWhatsAppConsentControlMessage,
  isWhatsAppMarketingStopKeyword,
  isWhatsAppStartKeyword,
  isWhatsAppStopKeyword,
  normalizeWhatsAppKeyword,
  parseMessagingLimitTier,
  retryDelayMs,
  validateTemplatePolicy,
} from "./whatsapp.service";
import { canonicalTemplateStatus } from "./whatsapp.webhook";
import { verifyMetaSignature } from "./whatsapp.meta";
import { normalizeEventVariableMap, signEventPayload } from "./whatsapp.events";
import {
  dataKeyFromHeader,
  deterministicImportEventId,
  parseCsvRows,
  parseEventImportRows,
} from "./whatsapp.event-import";
import {
  DEFAULT_AUTO_REPLY_RULES,
  hasEscalationLanguage,
  normalizeAutoReplyText,
  pickRule,
  type AutoReplyRule,
} from "./whatsapp.auto-reply";
import {
  getMediaRoot,
  resolveStoragePath,
  safeStorageFilename,
} from "./whatsapp.media";

function expectThrow(fn: () => void, messagePart: string) {
  let caught: any = null;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  assert(caught, `Expected an error containing "${messagePart}"`);
  assert(
    String(caught.message || "").includes(messagePart),
    `Expected "${caught.message}" to contain "${messagePart}"`,
  );
}

// Placeholder parsing ---------------------------------------------------------
assert.deepStrictEqual(countPlaceholders("Hi {{1}}, order {{2}} is ready."), { count: 2 });
assert.deepStrictEqual(countPlaceholders("No variables here."), { count: 0 });
assert.deepStrictEqual(countPlaceholders("Repeat {{1}} and {{1}}."), { count: 1 });
assert(countPlaceholders("Gap {{1}} then {{3}}.").error, "Gap placeholders should be rejected");
assert(countPlaceholders("Start {{2}} then {{1}}.").error === undefined);

// Template components ---------------------------------------------------------
const built = buildTemplateComponents({
  headerText: "Hi {{1}}",
  bodyText: "Thank you {{1}} for visiting {{2}}.",
  footerText: "Reply STOP to opt out.",
  bodyExamples: ["Riya", "Sunrise Cafe"],
  headerExample: "Riya",
});
assert.strictEqual(built.parameterCount, 2);
assert.strictEqual(built.headerParameterCount, 1);
assert.deepStrictEqual((built.components as any[])[0], {
  type: "HEADER",
  format: "TEXT",
  text: "Hi {{1}}",
  example: { header_text: ["Riya"] },
});
assert.deepStrictEqual((built.components as any[])[1], {
  type: "BODY",
  text: "Thank you {{1}} for visiting {{2}}.",
  example: { body_text: [["Riya", "Sunrise Cafe"]] },
});
assert.deepStrictEqual((built.components as any[])[2], {
  type: "FOOTER",
  text: "Reply STOP to opt out.",
});

expectThrow(
  () =>
    buildTemplateComponents({
      bodyText: "Thank you {{1}} for visiting {{2}}.",
      bodyExamples: ["Riya"],
    }),
  "example value",
);
expectThrow(
  () =>
    buildTemplateComponents({
      headerText: "{{1}} and {{2}}",
      bodyText: "Body",
      headerExample: "Riya",
    }),
  "only one variable",
);
expectThrow(
  () =>
    buildTemplateComponents({
      bodyText: "Hi {{1}}, review here: {{2}}",
    }),
  "cannot start or end with a variable",
);
expectThrow(
  () =>
    buildTemplateComponents({
      bodyText: "{{1}}, thanks for visiting us.",
    }),
  "cannot start or end with a variable",
);

// Policy guards ---------------------------------------------------------------
validateTemplatePolicy({
  category: "UTILITY",
  useCase: "REVIEW_REQUEST",
  bodyText: "Hi {{1}}, thanks for visiting {{2}}. Would you share an honest review?",
});
expectThrow(
  () =>
    validateTemplatePolicy({
      category: "UTILITY",
      useCase: "REVIEW_REQUEST",
      bodyText: "Get 20% off for leaving a 5-star review.",
    }),
  "incentives",
);
expectThrow(
  () =>
    validateTemplatePolicy({
      category: "UTILITY",
      useCase: "OFFER",
      bodyText: "Sale this weekend.",
    }),
  "Marketing category",
);
expectThrow(
  () =>
    validateTemplatePolicy({
      category: "MARKETING",
      useCase: "PAYMENT_REMINDER",
      bodyText: "Your payment is pending.",
    }),
  "Utility category",
);
// Meta may treat a review request as Marketing. It is allowed, but the send
// path requires separate marketing opt-in for that category.
validateTemplatePolicy({
  category: "MARKETING",
  useCase: "REVIEW_REQUEST",
  bodyText: "Hi {{1}}, would you share an honest review of your visit to {{2}}?",
});
expectThrow(
  () =>
    validateTemplatePolicy({
      category: "UTILITY",
      useCase: "REVIEW_REQUEST",
      bodyText: "Please review us.",
    }),
  "at least one variable",
);
validateTemplatePolicy({
  category: "MARKETING",
  useCase: "CUSTOM",
  bodyText: "A general announcement.",
});

// Webhook signature -----------------------------------------------------------
process.env.WHATSAPP_APP_SECRET = "test_app_secret_for_signature";
const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
const validSignature =
  "sha256=" + crypto.createHmac("sha256", process.env.WHATSAPP_APP_SECRET).update(body).digest("hex");
assert.strictEqual(verifyMetaSignature(body, validSignature), true);
assert.strictEqual(verifyMetaSignature(body, "sha256=deadbeef"), false);
assert.strictEqual(verifyMetaSignature(body, undefined), false);
assert.strictEqual(
  verifyMetaSignature(body, validSignature.replace("sha256=", "")),
  false,
  "Signature must include the sha256= prefix",
);

// Review links ----------------------------------------------------------------
assert.strictEqual(
  buildReviewUrl("http://localhost:3000,https://beyondvyu.com", "sunrise-cafe"),
  "http://localhost:3000/r/sunrise-cafe",
  "Comma-separated FRONTEND_URL must use the first origin, not the whole string",
);
assert.strictEqual(
  buildReviewUrl("https://beyondvyu.com/", "sunrise-cafe"),
  "https://beyondvyu.com/r/sunrise-cafe",
  "Trailing slash must not create a double slash",
);
assert.strictEqual(
  buildReviewUrl("https://beyondvyu.com", "sunrise-cafe", "https://g.page/r/example"),
  "https://g.page/r/example",
  "A direct Google review URL wins over the internal review page",
);

// Send component guards -------------------------------------------------------
// Carousel templates require one image per card. The send endpoint accepts
// per-card media IDs, but must fail loudly when the caller omits a card.
expectThrow(
  () =>
    buildSendComponents(
      {
        parameterCount: 1,
        headerParameterCount: 0,
        components: [
          { type: "BODY", text: "Choose a look: {{1}}" },
          {
            type: "CAROUSEL",
            cards: [
              { components: [{ type: "HEADER", format: "IMAGE" }] },
              { components: [{ type: "HEADER", format: "IMAGE" }] },
            ],
          },
        ],
      },
      ["Spring collection"],
      [],
      {},
    ),
  "exactly one image per card",
);

const carouselTemplate = {
  parameterCount: 1,
  headerParameterCount: 0,
  components: [
    { type: "BODY", text: "Choose a look: {{1}}" },
    {
      type: "CAROUSEL",
      cards: [
        {
          components: [
            { type: "HEADER", format: "IMAGE" },
            { type: "BODY", text: "Card one" },
          ],
        },
        {
          components: [
            { type: "HEADER", format: "IMAGE" },
            { type: "BODY", text: "Card two" },
          ],
        },
      ],
    },
  ],
};
const carouselPayload = buildSendComponents(
  carouselTemplate,
  ["Spring collection"],
  [],
  undefined,
  [
    { mediaId: "img-1", mediaType: "IMAGE" },
    { mediaId: "img-2", mediaType: "IMAGE" },
  ],
) as any[];
assert.deepStrictEqual(carouselPayload[0], {
  type: "body",
  parameters: [{ type: "text", text: "Spring collection" }],
});
assert.strictEqual(carouselPayload[1].type, "carousel");
assert.strictEqual(carouselPayload[1].cards.length, 2);
assert.deepStrictEqual(carouselPayload[1].cards[0], {
  card_index: 0,
  components: [
    { type: "header", parameters: [{ type: "image", image: { id: "img-1" } }] },
  ],
});
assert.deepStrictEqual(carouselPayload[1].cards[1], {
  card_index: 1,
  components: [
    { type: "header", parameters: [{ type: "image", image: { id: "img-2" } }] },
  ],
});

expectThrow(
  () =>
    buildSendComponents(
      {
        parameterCount: 0,
        headerParameterCount: 0,
        components: [
          {
            type: "CAROUSEL",
            cards: [
              { components: [{ type: "HEADER", format: "VIDEO" }] },
              { components: [{ type: "HEADER", format: "VIDEO" }] },
            ],
          },
        ],
      },
      [],
      [],
      undefined,
      [
        { mediaId: "vid-1", mediaType: "VIDEO" },
        { mediaId: "vid-2", mediaType: "VIDEO" },
      ],
    ),
  "Video carousel cards are not supported",
);

expectThrow(
  () =>
    buildSendComponents(
      {
        parameterCount: 0,
        headerParameterCount: 0,
        components: [{ type: "HEADER", format: "DOCUMENT" }],
      },
      [],
      [],
      {},
    ),
  "Attach a PDF",
);

expectThrow(
  () =>
    buildSendComponents(
      {
        parameterCount: 0,
        headerParameterCount: 0,
        components: [{ type: "HEADER", format: "TEXT", text: "Hello" }],
      },
      [],
      [],
      { mediaId: "123", mediaType: "IMAGE" },
    ),
  "no image or document header",
);

// Retry and terminal-state classification ------------------------------------
// Only transient transport/rate-limit failures are retried. Payment, consent,
// template and recipient failures must stop and wait for a human fix.
assert.deepStrictEqual(classifyWhatsAppSendError({ metaCode: "131042" }), {
  action: "ACTION_REQUIRED",
  code: "131042",
  terminalReason: "PAYMENT_OR_ELIGIBILITY",
});
assert.strictEqual(classifyWhatsAppSendError({ code: "CONSENT_REQUIRED" }).action, "SKIP");
assert.strictEqual(classifyWhatsAppSendError({ code: "MARKETING_OPT_OUT" }).action, "SKIP");
assert.strictEqual(classifyWhatsAppSendError({ code: "TEMPLATE_NOT_APPROVED" }).action, "SKIP");
assert.strictEqual(classifyWhatsAppSendError({ metaCode: "130429" }).action, "RETRY");
assert.strictEqual(classifyWhatsAppSendError({ message: "socket hang up" }).action, "RETRY");
assert.strictEqual(classifyWhatsAppSendError({ metaCode: "131026" }).action, "FAIL");
assert.strictEqual(classifyWhatsAppSendError({ metaCode: "131026" }).terminalReason, "MESSAGE_NOT_SENDABLE");
assert.strictEqual(classifyWhatsAppSendError({ metaCode: "999999" }).action, "FAIL");
assert.strictEqual(classifyWhatsAppSendError({ metaCode: "999999" }).terminalReason, "META_SEND_ERROR");

assert.strictEqual(retryDelayMs(1), 60_000);
assert.strictEqual(retryDelayMs(2), 5 * 60_000);
assert.strictEqual(retryDelayMs(3), 15 * 60_000);
assert.strictEqual(retryDelayMs(4), 60 * 60_000);
assert.strictEqual(retryDelayMs(99), 60 * 60_000, "Attempts are clamped to the last backoff step");

// Opt-out and opt-in keyword normalization -----------------------------------
assert.strictEqual(normalizeWhatsAppKeyword("  STOP.  "), "stop");
assert.strictEqual(normalizeWhatsAppKeyword("opt-out"), "opt out");
assert.strictEqual(isWhatsAppStopKeyword("STOP."), true);
assert.strictEqual(isWhatsAppStopKeyword("unsubscribe!"), true);
assert.strictEqual(isWhatsAppStopKeyword("please stop calling me"), false);
assert.strictEqual(isWhatsAppStartKeyword("START."), true);
assert.strictEqual(isWhatsAppStartKeyword("opt-in"), true);
assert.strictEqual(isWhatsAppMarketingStopKeyword("stop promotions"), true);
assert.strictEqual(isWhatsAppStopKeyword("stop promotions"), false, "Marketing stop must not block service");
assert.strictEqual(isWhatsAppConsentControlMessage("STOP."), true);
assert.strictEqual(isWhatsAppConsentControlMessage("I will stop by tomorrow"), false);

// Meta messaging-limit tiers -------------------------------------------------
assert.strictEqual(parseMessagingLimitTier("TIER_250"), 250);
assert.strictEqual(parseMessagingLimitTier("TIER_1K"), 1000);
assert.strictEqual(parseMessagingLimitTier("TIER_10K"), 10000);
assert.strictEqual(parseMessagingLimitTier("TIER_100K"), 100000);
assert.strictEqual(parseMessagingLimitTier("TIER_UNLIMITED"), null);
assert.strictEqual(parseMessagingLimitTier(null), null);

// Template status webhook events map to a sendable/non-sendable status --------
assert.strictEqual(canonicalTemplateStatus("REINSTATED"), "APPROVED");
assert.strictEqual(canonicalTemplateStatus("UNARCHIVED"), "APPROVED");
assert.strictEqual(canonicalTemplateStatus("FLAGGED"), "APPROVED");
assert.strictEqual(canonicalTemplateStatus("LOCKED"), "APPROVED");
assert.strictEqual(canonicalTemplateStatus("PAUSED"), "PAUSED");
assert.strictEqual(canonicalTemplateStatus("DISABLED"), "DISABLED");
assert.strictEqual(canonicalTemplateStatus("ARCHIVED"), "DISABLED");
assert.strictEqual(canonicalTemplateStatus("DELETED"), "DISABLED");
assert.strictEqual(canonicalTemplateStatus("IN_APPEAL"), "PAUSED");
assert.strictEqual(canonicalTemplateStatus("SOMETHING_NEW"), null);

// Signed event variable mapping ----------------------------------------------
const eventMap = normalizeEventVariableMap(
  [
    { type: "EVENT", value: "data.orderId" },
    { type: "TOKEN", value: "CUSTOMER_NAME" },
    { type: "TEXT", value: "fixed text" },
  ],
  "Body variables",
);
assert.strictEqual(eventMap.length, 3);
assert.strictEqual(eventMap[0].type, "EVENT");
expectThrow(
  () => normalizeEventVariableMap([{ type: "TOKEN", value: "ORDER_ID" }], "Body variables"),
  "valid Body variables token",
);
expectThrow(
  () => normalizeEventVariableMap([{ type: "EVENT", value: "orderId" }], "Body variables"),
  "must look like data.orderId",
);
const signingSecret = "whsec_test_secret";
const rawEventBody = Buffer.from('{"eventType":"order.delivered"}', "utf8");
assert.strictEqual(
  signEventPayload(signingSecret, "1700000000", rawEventBody),
  crypto
    .createHmac("sha256", signingSecret)
    .update("1700000000.")
    .update(rawEventBody)
    .digest("hex"),
  "Event signatures must match `${timestamp}.${rawBody}`",
);

// Auto-replies are off and owner-written by default ---------------------------
assert.strictEqual(normalizeAutoReplyText("Hi, what are your HOURS?"), "hi what are your hours");
assert(
  DEFAULT_AUTO_REPLY_RULES.every((rule) => rule.enabled === false),
  "Auto-reply intents must be off until the owner enables them",
);
assert(
  DEFAULT_AUTO_REPLY_RULES.every((rule) => rule.reply === ""),
  "Auto-reply replies must be owner-written, never prefilled with invented facts",
);

// Auto-reply escalation and intent preference ---------------------------------
assert.strictEqual(hasEscalationLanguage("I want a refund"), true);
assert.strictEqual(hasEscalationLanguage("This is a complaint"), true);
assert.strictEqual(hasEscalationLanguage("What are your hours?"), false);
assert.strictEqual(hasEscalationLanguage("I would like to book an appointment"), false);

const autoReplyRules: AutoReplyRule[] = [
  {
    intent: "GREETING",
    keywords: ["hi"],
    reply: "Hello!",
    includeEscalationHint: true,
    enabled: true,
  },
  {
    intent: "HOURS",
    keywords: ["hours"],
    reply: "We are open 10am to 8pm.",
    includeEscalationHint: true,
    enabled: true,
  },
];
assert.strictEqual(pickRule("hi, what are your hours?", autoReplyRules)?.intent, "HOURS");
assert.strictEqual(pickRule("hi there", autoReplyRules)?.intent, "GREETING");
assert.strictEqual(pickRule("hello there", autoReplyRules), null);

// Media storage path safety ---------------------------------------------------
assert.throws(
  () => resolveStoragePath("../escape.pdf"),
  /Invalid media storage path/,
  "Storage keys must never escape the media root",
);
assert(
  resolveStoragePath("business/file.pdf").startsWith(getMediaRoot()),
  "A normal storage key must stay under the media root",
);
const safeFilename = safeStorageFilename("../../evil.pdf", "DOCUMENT");
assert(!safeFilename.includes("/") && !safeFilename.includes("\\"));
assert(safeFilename.endsWith(".pdf"));

// CSV / Excel event import ----------------------------------------------------
const csvRows = parseCsvRows(
  '\uFEFFevent_type,phone,event_id,order_id,note\r\n' +
    'order.delivered,+919876543210,ord_1,ORD-1,"Please, call first"\r\n' +
    'order.delivered,+919876543211,,ORD-2,"He said ""thanks"""\r\n',
);
assert.strictEqual(csvRows.length, 3);
assert.strictEqual(csvRows[1][1], "+919876543210");
assert.strictEqual(csvRows[1][4], "Please, call first");
assert.strictEqual(csvRows[2][4], 'He said "thanks"');

const parsedImport = parseEventImportRows({
  rows: csvRows,
  businessId: "biz_test",
  defaultCountry: "IN",
});
assert.strictEqual(parsedImport.errors.length, 0);
assert.strictEqual(parsedImport.records.length, 2);
assert.strictEqual(parsedImport.records[0].eventType, "order.delivered");
assert.strictEqual(parsedImport.records[0].normalizedPhone, "919876543210");
assert.strictEqual(parsedImport.records[0].eventId, "ord_1");
assert.deepStrictEqual(parsedImport.records[0].data, {
  order_id: "ORD-1",
  note: "Please, call first",
});
assert(parsedImport.records[1].eventId.startsWith("csv_"));
assert.strictEqual(
  parsedImport.records[1].eventId,
  deterministicImportEventId({
    businessId: "biz_test",
    eventType: "order.delivered",
    normalizedPhone: "919876543211",
    data: { order_id: "ORD-2", note: 'He said "thanks"' },
  }),
  "Blank event IDs must be deterministic so re-imports do not send twice",
);
assert.notStrictEqual(
  deterministicImportEventId({
    businessId: "biz_test",
    eventType: "order.delivered",
    normalizedPhone: "919876543211",
    data: { order_id: "ORD-2" },
  }),
  deterministicImportEventId({
    businessId: "biz_test",
    eventType: "order.delivered",
    normalizedPhone: "919876543211",
    data: { order_id: "ORD-3" },
  }),
);

assert.throws(
  () =>
    parseEventImportRows({
      rows: [["phone"], ["+919876543210"]],
      businessId: "biz_test",
      defaultCountry: "IN",
    }),
  /must include event_type and phone/,
);
assert.strictEqual(dataKeyFromHeader("data.orderId"), "orderId");
assert.strictEqual(dataKeyFromHeader("order id"), "order_id");
assert.strictEqual(dataKeyFromHeader("123abc"), "field_123abc");

const badPhoneImport = parseEventImportRows({
  rows: [
    ["event_type", "phone"],
    ["order.delivered", "not-a-phone"],
  ],
  businessId: "biz_test",
  defaultCountry: "IN",
});
assert.strictEqual(badPhoneImport.records.length, 0);
assert.strictEqual(badPhoneImport.errors.length, 1);
assert.match(badPhoneImport.errors[0].message, /valid Indian number/);

console.log("WhatsApp unit tests passed");
