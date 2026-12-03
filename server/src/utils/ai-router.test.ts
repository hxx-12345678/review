import assert from "node:assert/strict";
import test from "node:test";
import {
  redactPII,
  buildCandidateChain,
  hasAnyAiProvider,
  clearAiCooldowns,
  isInCooldown,
  recordAiFailure,
  estimateCostUsd,
  generateWithFailover,
} from "./ai-router";
import type { AiProviderConfig } from "../config/env";
import { buildFallbackReview, deriveTalkingPoints, buildFallbackReply, buildFallbackInsights, extractTalkingPoints } from "./gemini";

function makeCfg(overrides: Partial<AiProviderConfig> = {}): AiProviderConfig {
  return {
    geminiKeys: [],
    geminiModels: ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemma-4-31b-it"],
    groqKey: "",
    groqModels: ["openai/gpt-oss-120b", "llama-3.3-70b-versatile"],
    sarvamKey: "",
    sarvamModel: "sarvam-105b",
    anthropicKey: "",
    anthropicModel: "claude-haiku-5-5",
    openrouterKey: "",
    openrouterModel: "deepseek/deepseek-chat",
    openrouterFreeModels: ["openrouter/free"],
    openrouterTryFreeFirst: true,
    openrouterBaseUrl: "https://openrouter.ai/api/v1",
    openrouterTimeoutMs: 5000,
    openrouterAppUrl: "https://beyondvyu.com",
    openrouterAppName: "BEYONDVYU",
    privacyStrict: false,
    redactPII: true,
    ...overrides,
  };
}

test("redactPII scrubs emails and phone numbers while preserving ratings, prices, and wait times", () => {
  const raw = "Loved the dosa for ₹250 and $12 lassi! Waited 15 mins. Contact Rahul at +91 98765 43210 or rahul.sharma@example.com. Rated 5/5.";
  const cleaned = redactPII(raw);
  assert.doesNotMatch(cleaned, /98765/);
  assert.doesNotMatch(cleaned, /rahul\.sharma@example\.com/);
  assert.match(cleaned, /\[phone\]/);
  assert.match(cleaned, /\[email\]/);
  assert.match(cleaned, /₹250/);
  assert.match(cleaned, /\$12/);
  assert.match(cleaned, /15 mins/);
  assert.match(cleaned, /5\/5/);
});

test("hasAnyAiProvider detects missing keys cleanly", () => {
  assert.equal(hasAnyAiProvider(makeCfg()), false);
  assert.equal(hasAnyAiProvider(makeCfg({ groqKey: "gsk_test" })), true);
  assert.equal(hasAnyAiProvider(makeCfg({ sarvamKey: "srv_test" })), true);
  assert.equal(hasAnyAiProvider(makeCfg({ geminiKeys: ["AIza_test"] })), true);
});

test("Indic languages route Sarvam first; English/Spanish route free daily tiers first", () => {
  const fullCfg = makeCfg({
    sarvamKey: "s1",
    groqKey: "g1",
    geminiKeys: ["gem1"],
    openrouterKey: "or1",
    anthropicKey: "ant1",
  });

  const hinglishChain = buildCandidateChain(fullCfg, { language: "hinglish", task: "review" });
  assert.equal(hinglishChain[0].provider, "sarvam");
  assert.equal(hinglishChain[1].provider, "gemini");

  const spanishChain = buildCandidateChain(fullCfg, { language: "spanish", task: "review" });
  assert.equal(spanishChain[0].provider, "groq");
  assert.equal(spanishChain[2].provider, "gemini");
  assert.equal(spanishChain[spanishChain.length - 1].provider, "openrouter");
});

test("privacyStrict mode avoids free-training tiers ahead of paid zero-retention tiers", () => {
  const strictCfg = makeCfg({
    privacyStrict: true,
    groqKey: "g1",
    geminiKeys: ["gem1"],
    openrouterKey: "or1",
    anthropicKey: "ant1",
  });
  const chain = buildCandidateChain(strictCfg, { language: "english", task: "review" });
  assert.equal(chain[0].provider, "anthropic");
  assert.equal(chain[1].provider, "openrouter");
});

test("cooldown circuit breaker isolates 429/404 models cleanly", () => {
  clearAiCooldowns();
  const c1 = { provider: "gemini" as const, model: "gemini-3.5-flash-lite", keySlot: 0 };
  const c2 = { provider: "gemini" as const, model: "gemini-2.5-flash-lite", keySlot: 0 };

  assert.equal(isInCooldown(c1), false);
  recordAiFailure(c1, { status: 429, message: "Daily quota exhausted" });
  assert.equal(isInCooldown(c1), true);
  assert.equal(isInCooldown(c2), false);
  clearAiCooldowns();
});

test("generateWithFailover switches automatically on 429 daily quota and 404 deprecated model", async () => {
  clearAiCooldowns();
  const origEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test_gem_key";
  process.env.GEMINI_MODELS = "gemini-old-deprecated,gemini-3.5-flash-lite";
  process.env.GROQ_API_KEY = "test_groq_key";
  process.env.GROQ_MODELS = "openai/gpt-oss-120b";
  process.env.OPENROUTER_API_KEY = "test_or_key";
  process.env.OPENROUTER_FREE_MODELS = "openrouter/free";
  process.env.OPENROUTER_TRY_FREE_FIRST = "true";

  const calls: string[] = [];
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url);
    calls.push(u);
    if (u.includes("api.groq.com")) {
      return new Response("Rate limit exceeded daily TPD", { status: 429 });
    }
    if (u.includes("gemini-old-deprecated")) {
      return new Response("Model not found", { status: 404 });
    }
    if (u.includes("gemini-3.5-flash-lite")) {
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Authentic coffee and quick service." }] } }],
          usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 18 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("Unexpected", { status: 500 });
  }) as any;

  try {
    const res1 = await generateWithFailover("Great espresso, call +1 555 234 5678", "Draft review", {
      language: "english",
      task: "review",
    });
    assert.equal(res1.provider, "gemini");
    assert.equal(res1.model, "gemini-3.5-flash-lite");
    assert.match(res1.text, /Authentic coffee/);
    assert.equal(res1.usage?.inputTokens, 120);

    // Second call must skip cooled-down groq & deprecated gemini directly to gemini-3.5-flash-lite!
    calls.length = 0;
    const res2 = await generateWithFailover("Second espresso visit", "Draft review", {
      language: "english",
      task: "review",
    });
    assert.equal(res2.provider, "gemini");
    assert.equal(calls.length, 1);
    assert.ok(calls[0].includes("gemini-3.5-flash-lite"));
  } finally {
    globalThis.fetch = origFetch;
    process.env = origEnv;
    clearAiCooldowns();
  }
});

test("offline deterministic fallbacks work seamlessly with zero API keys", () => {
  const tp = deriveTalkingPoints("Great cold brew, friendly barista, cozy seating", ["Coffee & Tea"]);
  assert.ok(tp.length >= 2);

  const esDraft = buildFallbackReview({
    highlights: "Excelente corte y atención rápida",
    businessName: "Bella Salon",
    rating: 5,
    language: "spanish",
  });
  assert.match(esDraft, /Bella Salon/);
  assert.match(esDraft, /satisfecho/);

  const reply = buildFallbackReply(5, "cold brew", null, "friendly");
  assert.match(reply, /cold brew/i);

  const insights = buildFallbackInsights(
    [
      { source: "google", rating: 5, text: "Great coffee and clean seating", createdAt: new Date().toISOString() },
      { source: "feedback", rating: 2, text: "Long wait at reception", createdAt: new Date().toISOString() },
    ],
    "Test Cafe"
  );
  assert.equal(insights.metrics.totalReviews, 2);
  assert.equal(insights.metrics.positivePercent, 50);

  const extracted = extractTalkingPoints({ bullets: ["• Clean shop", "2. Quick check-in"] });
  assert.deepEqual(extracted, ["Clean shop", "Quick check-in"]);
});

test("estimateCostUsd computes zero on free providers and expected telemetry on paid", () => {
  assert.equal(estimateCostUsd("groq", { inputTokens: 1000, outputTokens: 500 }), 0);
  assert.equal(estimateCostUsd("openrouter-free", { inputTokens: 1000, outputTokens: 500 }), 0);
  assert.equal(estimateCostUsd("fallback", { inputTokens: 1000, outputTokens: 500 }), 0);
  assert.ok(estimateCostUsd("sarvam", { inputTokens: 100000, outputTokens: 50000 }) > 0);
});
