import { getAiProviderConfig, type AiProviderConfig } from "../config/env";

export type AiProvider =
  | "sarvam"
  | "groq"
  | "gemini"
  | "openrouter-free"
  | "anthropic"
  | "openrouter"
  | "fallback";

export type AiTask = "talking-points" | "review" | "reply" | "insights" | "visibility" | "general";

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface AiGenerationConfig {
  responseMimeType?: string;
  responseSchema?: any;
  task?: AiTask;
  language?: string;
  temperature?: number;
  maxTokens?: number;
  skipRedaction?: boolean;
}

export interface AiCandidate {
  provider: Exclude<AiProvider, "fallback">;
  model: string;
  apiKey: string;
  keySlot?: number;
  isFreeTier: boolean;
}

/**
 * Strip sensitive PII (emails, phone numbers) before sending guest feedback or
 * prompts to external/free-tier LLMs. Preserves prices (₹250, $29), ratings
 * (4.5/5), and wait times (15 min).
 */
export function redactPII(text: string): string {
  if (!text) return text;
  let scrubbed = text.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email]");
  // Match phone numbers with 8+ digits separated by spaces, hyphens, or dots,
  // optionally prefixed with +. Avoid short counts/prices/ratings.
  scrubbed = scrubbed.replace(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}(?=\b|[^\d])/g,
    (match) => {
      const digits = match.replace(/\D/g, "");
      return digits.length >= 8 ? "[phone]" : match;
    }
  );
  return scrubbed;
}

const INDIC_LANGUAGES = new Set([
  "hindi",
  "hinglish",
  "gujarati",
  "gujlish",
  "marathi",
  "tamil",
  "telugu",
  "bengali",
  "kannada",
]);

export function isIndicLanguage(language?: string): boolean {
  return !!language && INDIC_LANGUAGES.has(language.trim().toLowerCase());
}

/**
 * Per-(provider, model, keySlot) cooldown tracker so a rate-limited (429),
 * depleted (402), deprecated (404), or invalid-key model isn't hammered again
 * on every user click.
 */
const cooldowns = new Map<string, { until: number; reason: string }>();

function cooldownKey(c: Pick<AiCandidate, "provider" | "model" | "keySlot">): string {
  return `${c.provider}:${c.model}:${c.keySlot ?? 0}`;
}

export function clearAiCooldowns(): void {
  cooldowns.clear();
}

export function isInCooldown(c: Pick<AiCandidate, "provider" | "model" | "keySlot">, now = Date.now()): boolean {
  const entry = cooldowns.get(cooldownKey(c));
  if (!entry) return false;
  if (entry.until <= now) {
    cooldowns.delete(cooldownKey(c));
    return false;
  }
  return true;
}

export function recordAiFailure(
  c: Pick<AiCandidate, "provider" | "model" | "keySlot">,
  err: any,
  now = Date.now()
): void {
  const status = Number(err?.status || 0);
  const msg = `${err?.message ?? err}`.toLowerCase();

  let ttlMs = 30_000;
  let reason = "transient_error";

  if (status === 401 || status === 403 || /api.?key.?invalid|unauthorized|permission/.test(msg)) {
    ttlMs = 60 * 60 * 1000; // 1 hour — bad/expired key
    reason = "auth_error";
  } else if (status === 404 || /not found|deprecated|no longer supported|model.+does not exist/.test(msg)) {
    ttlMs = 6 * 60 * 60 * 1000; // 6 hours — deprecated/missing model ID
    reason = "model_unavailable";
  } else if (status === 402 || /insufficient.?credits|billing|payment/.test(msg)) {
    ttlMs = 30 * 60 * 1000; // 30 minutes — exhausted credit balance
    reason = "credits_exhausted";
  } else if (status === 429 || /429|rate.?limit|quota|resource.?exhausted|too many requests/.test(msg)) {
    const isDaily = /daily|per.?day|rpd|tpd|quota/.test(msg);
    ttlMs = isDaily ? 15 * 60 * 1000 : 45 * 1000;
    reason = isDaily ? "daily_quota_429" : "rpm_rate_limit_429";
  }

  cooldowns.set(cooldownKey(c), { until: now + ttlMs, reason });
}

export function getAiRouterStatus(cfg: AiProviderConfig = getAiProviderConfig()) {
  const now = Date.now();
  const activeCooldowns: Array<{ target: string; reason: string; remainingSec: number }> = [];
  for (const [k, v] of cooldowns.entries()) {
    if (v.until > now) {
      activeCooldowns.push({
        target: k,
        reason: v.reason,
        remainingSec: Math.ceil((v.until - now) / 1000),
      });
    } else {
      cooldowns.delete(k);
    }
  }

  const configuredProviders: string[] = [];
  if (cfg.sarvamKey) configuredProviders.push("sarvam");
  if (cfg.groqKey) configuredProviders.push("groq");
  if (cfg.geminiKeys.length > 0) configuredProviders.push("gemini");
  if (cfg.openrouterKey) configuredProviders.push("openrouter");
  if (cfg.anthropicKey) configuredProviders.push("anthropic");

  return {
    configuredProviders,
    hasAnyProvider: configuredProviders.length > 0,
    privacyStrict: cfg.privacyStrict,
    redactPII: cfg.redactPII,
    activeCooldowns,
  };
}

export function hasAnyAiProvider(cfg: AiProviderConfig = getAiProviderConfig()): boolean {
  return Boolean(
    cfg.sarvamKey ||
      cfg.groqKey ||
      cfg.geminiKeys.length > 0 ||
      cfg.openrouterKey ||
      cfg.anthropicKey
  );
}

/**
 * Build the prioritized failover cascade for a given task and language.
 * Users never choose models manually — the backend optimizes cost, quality,
 * free daily quota utilization, and DPDP/FTC privacy automatically.
 */
export function buildCandidateChain(
  cfg: AiProviderConfig,
  opts: { language?: string; task?: AiTask } = {}
): AiCandidate[] {
  const indic = isIndicLanguage(opts.language);
  const candidates: AiCandidate[] = [];

  const pushSarvam = () => {
    if (cfg.sarvamKey && cfg.sarvamModel) {
      candidates.push({ provider: "sarvam", model: cfg.sarvamModel, apiKey: cfg.sarvamKey, isFreeTier: false });
    }
  };
  const pushGroq = () => {
    if (cfg.groqKey) {
      for (const m of cfg.groqModels) {
        candidates.push({ provider: "groq", model: m, apiKey: cfg.groqKey, isFreeTier: true });
      }
    }
  };
  const pushGemini = () => {
    cfg.geminiKeys.forEach((key, idx) => {
      for (const m of cfg.geminiModels) {
        candidates.push({ provider: "gemini", model: m, apiKey: key, keySlot: idx, isFreeTier: true });
      }
    });
  };
  const pushOpenRouterFree = () => {
    if (cfg.openrouterKey && cfg.openrouterTryFreeFirst) {
      for (const m of cfg.openrouterFreeModels) {
        candidates.push({ provider: "openrouter-free", model: m, apiKey: cfg.openrouterKey, isFreeTier: true });
      }
    }
  };
  const pushAnthropic = () => {
    if (cfg.anthropicKey && cfg.anthropicModel) {
      candidates.push({ provider: "anthropic", model: cfg.anthropicModel, apiKey: cfg.anthropicKey, isFreeTier: false });
    }
  };
  const pushOpenRouterPaid = () => {
    if (cfg.openrouterKey && cfg.openrouterModel) {
      candidates.push({ provider: "openrouter", model: cfg.openrouterModel, apiKey: cfg.openrouterKey, isFreeTier: false });
    }
  };

  if (cfg.privacyStrict) {
    // Privacy-strict mode avoids unpaid training tiers first, then falls back if needed.
    if (indic) pushSarvam();
    pushAnthropic();
    pushOpenRouterPaid();
    if (!indic) pushSarvam();
    pushGemini();
    pushGroq();
    pushOpenRouterFree();
    return candidates;
  }

  if (indic) {
    // Indian regional & Hinglish/Gujlish: Sarvam-105B first, then Gemini multi-model free cascade,
    // Groq free tier, OpenRouter free pool, Anthropic, and paid DeepSeek backup.
    pushSarvam();
    pushGemini();
    pushGroq();
    pushOpenRouterFree();
    pushAnthropic();
    pushOpenRouterPaid();
  } else if (opts.task === "insights" || opts.task === "visibility") {
    // Analytical / structured JSON summaries: Gemini multi-model free cascade first (best schema fidelity),
    // then Groq, OpenRouter free, Anthropic, Sarvam, OpenRouter paid.
    pushGemini();
    pushGroq();
    pushOpenRouterFree();
    pushAnthropic();
    pushSarvam();
    pushOpenRouterPaid();
  } else {
    // English / Spanish customer drafts & replies: burn daily resetting free tiers (Groq + Gemini models + OpenRouter :free)
    // before low-cost paid models (Anthropic / Sarvam / OpenRouter DeepSeek).
    pushGroq();
    pushGemini();
    pushOpenRouterFree();
    pushAnthropic();
    pushSarvam();
    pushOpenRouterPaid();
  }

  return candidates;
}

// Published/documented rates per 1M tokens for internal telemetry only (never billing).
const COST_PER_M: Record<Exclude<AiProvider, "fallback">, { in: number; out: number }> = {
  sarvam: { in: 0.11, out: 0.27 }, // ₹10 / ₹25 per 1M
  groq: { in: 0, out: 0 }, // free-tier usage assumed; paid overage tracked by Groq
  "openrouter-free": { in: 0, out: 0 }, // $0 daily free tier
  gemini: { in: 0.15, out: 0.6 }, // Paid fallback rate reference ($0 on free tier)
  anthropic: { in: 0.1, out: 0.5 }, // Haiku tier reference
  openrouter: { in: 0.27, out: 0.41 }, // deepseek/deepseek-chat
};

export function estimateCostUsd(provider: AiProvider, usage?: TokenUsage): number {
  if (!usage || provider === "fallback") return 0;
  const r = COST_PER_M[provider] || COST_PER_M.gemini;
  return Math.round(((usage.inputTokens / 1e6) * r.in + (usage.outputTokens / 1e6) * r.out) * 1e6) / 1e6;
}

function stripJsonFences(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  prompt: string,
  systemInstruction?: string,
  config?: AiGenerationConfig
): Promise<{ text: string; usage?: TokenUsage }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`;
  const isGemma = /^gemma/i.test(model);
  const isGemini25 = /^gemini-2\.5/i.test(model);
  const isGemini3Or4 = /^gemini-[34]/i.test(model);
  const isInsightOrVis = config?.task === "insights" || config?.task === "visibility";

  const combinedPrompt =
    isGemma && systemInstruction
      ? `${systemInstruction}\n\n---\n\n${prompt}`
      : prompt;

  const payload: any = {
    contents: [{ parts: [{ text: combinedPrompt }] }],
  };

  if (systemInstruction && !isGemma) {
    payload.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const genCfg: any = {};
  if (config?.temperature !== undefined) genCfg.temperature = config.temperature;
  if (config?.maxTokens !== undefined) genCfg.maxOutputTokens = config.maxTokens;
  if (!isGemma && config?.responseMimeType) {
    genCfg.responseMimeType = config.responseMimeType;
  }
  if (!isGemma && config?.responseSchema) {
    genCfg.responseSchema = config.responseSchema;
  }
  // Prevent hidden reasoning token burn on short review generation tasks
  if (!isGemma) {
    if (isGemini3Or4 && !/lite/i.test(model)) {
      genCfg.thinkingConfig = { thinkingLevel: isInsightOrVis ? "medium" : "low" };
    } else if (isGemini25) {
      genCfg.thinkingConfig = { thinkingBudget: isInsightOrVis ? 512 : 0 };
    }
  }
  if (Object.keys(genCfg).length > 0) {
    payload.generationConfig = genCfg;
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(18_000),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    const err: any = new Error(`Gemini (${model}) failed with ${res.status}: ${errorBody}`);
    err.status = res.status;
    throw err;
  }

  const data = (await res.json()) as any;
  const parts: any[] = data.candidates?.[0]?.content?.parts || [];
  // Thinking models may emit thought parts before the answer. Always pick the
  // first actual text part that is not a thought.
  const rawText =
    parts.find((p) => typeof p?.text === "string" && !p?.thought)?.text ||
    parts.find((p) => typeof p?.text === "string")?.text;
  if (!rawText) throw new Error(`Empty response from Gemini (${model})`);

  const text = config?.responseMimeType === "application/json" ? stripJsonFences(rawText) : rawText;
  const um = data.usageMetadata as any;
  const usage: TokenUsage | undefined =
    um && (um.promptTokenCount != null || um.candidatesTokenCount != null)
      ? { inputTokens: Number(um.promptTokenCount || 0), outputTokens: Number(um.candidatesTokenCount || 0) }
      : undefined;

  return { text, usage };
}

async function callOpenAiCompatible(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction?: string;
  config?: AiGenerationConfig;
  extraHeaders?: Record<string, string>;
  timeoutMs?: number;
  label: string;
}): Promise<{ text: string; usage?: TokenUsage }> {
  const messages: any[] = [];
  if (opts.systemInstruction) {
    messages.push({ role: "system", content: opts.systemInstruction });
  }
  messages.push({ role: "user", content: opts.prompt });

  const body: any = {
    model: opts.model,
    messages,
    temperature: opts.config?.temperature ?? 0.65,
    max_tokens: opts.config?.maxTokens ?? 600,
  };

  if (opts.config?.responseMimeType === "application/json") {
    body.response_format = { type: "json_object" };
  }

  const res = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
      ...(opts.extraHeaders || {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 18_000),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    const err: any = new Error(`${opts.label} (${opts.model}) failed with ${res.status}: ${errorBody}`);
    err.status = res.status;
    throw err;
  }

  const data: any = await res.json();
  let text: string | undefined = data.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Empty response from ${opts.label} (${opts.model})`);
  if (opts.config?.responseMimeType === "application/json") {
    text = stripJsonFences(text);
  } else {
    text = text.trim();
  }

  const u = data.usage as any;
  const usage: TokenUsage | undefined =
    u && (u.prompt_tokens != null || u.completion_tokens != null)
      ? { inputTokens: Number(u.prompt_tokens || 0), outputTokens: Number(u.completion_tokens || 0) }
      : undefined;

  return { text, usage };
}

async function callAnthropicModel(
  model: string,
  apiKey: string,
  prompt: string,
  systemInstruction?: string,
  config?: AiGenerationConfig
): Promise<{ text: string; usage?: TokenUsage }> {
  const body: any = {
    model,
    max_tokens: config?.maxTokens ?? 600,
    temperature: config?.temperature ?? 0.65,
    messages: [{ role: "user", content: prompt }],
  };
  if (systemInstruction) {
    body.system = [
      {
        type: "text",
        text: systemInstruction,
        cache_control: { type: "ephemeral" },
      },
    ];
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18_000),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    const err: any = new Error(`Anthropic (${model}) failed with ${res.status}: ${errorBody}`);
    err.status = res.status;
    throw err;
  }

  const data: any = await res.json();
  // Extended-thinking responses may include thinking blocks before the answer.
  // Pick the first actual text block, not content[0] blindly.
  const textBlock = Array.isArray(data.content)
    ? data.content.find((b: any) => b?.type === "text" && typeof b?.text === "string")
    : null;
  let text: string | undefined = textBlock?.text;
  if (!text) throw new Error(`Empty response from Anthropic (${model})`);
  if (config?.responseMimeType === "application/json") {
    text = stripJsonFences(text);
  } else {
    text = text.trim();
  }

  const u = data.usage as any;
  const usage: TokenUsage | undefined =
    u && (u.input_tokens != null || u.output_tokens != null)
      ? { inputTokens: Number(u.input_tokens || 0), outputTokens: Number(u.output_tokens || 0) }
      : undefined;

  return { text, usage };
}

async function invokeCandidate(
  candidate: AiCandidate,
  cfg: AiProviderConfig,
  prompt: string,
  systemInstruction?: string,
  config?: AiGenerationConfig
): Promise<{ text: string; usage?: TokenUsage }> {
  switch (candidate.provider) {
    case "gemini":
      return callGeminiModel(candidate.model, candidate.apiKey, prompt, systemInstruction, config);
    case "groq":
      return callOpenAiCompatible({
        baseUrl: "https://api.groq.com/openai/v1",
        apiKey: candidate.apiKey,
        model: candidate.model,
        prompt,
        systemInstruction,
        config,
        label: "Groq",
      });
    case "sarvam":
      return callOpenAiCompatible({
        baseUrl: "https://api.sarvam.ai/v1",
        apiKey: candidate.apiKey,
        model: candidate.model,
        prompt,
        systemInstruction,
        config,
        label: "Sarvam",
      });
    case "anthropic":
      return callAnthropicModel(candidate.model, candidate.apiKey, prompt, systemInstruction, config);
    case "openrouter-free":
    case "openrouter":
      return callOpenAiCompatible({
        baseUrl: cfg.openrouterBaseUrl,
        apiKey: candidate.apiKey,
        model: candidate.model,
        prompt,
        systemInstruction,
        config,
        timeoutMs: cfg.openrouterTimeoutMs,
        extraHeaders: {
          "HTTP-Referer": cfg.openrouterAppUrl,
          "X-Title": cfg.openrouterAppName,
        },
        label: candidate.provider === "openrouter-free" ? "OpenRouterFree" : "OpenRouter",
      });
  }
}

/**
 * Unified AI execution router with automatic PII scrubbing, task+language routing,
 * quota/429 circuit breaker, and multi-model + multi-provider failover.
 */
export async function generateWithFailover(
  prompt: string,
  systemInstruction?: string,
  config?: AiGenerationConfig
): Promise<{ text: string; provider: AiProvider; model: string; usage?: TokenUsage }> {
  const cfg = getAiProviderConfig();
  const chain = buildCandidateChain(cfg, { language: config?.language, task: config?.task });

  if (chain.length === 0) {
    throw new Error("No AI provider API keys are configured in server environment");
  }

  const safePrompt = cfg.redactPII && !config?.skipRedaction ? redactPII(prompt) : prompt;
  const safeSystem = cfg.redactPII && !config?.skipRedaction && systemInstruction ? redactPII(systemInstruction) : systemInstruction;

  let lastError: any = null;
  const activeChain = chain.filter((c) => !isInCooldown(c));
  // If every candidate is currently cooled down, allow retrying the first candidate as last resort
  const candidatesToTry = activeChain.length > 0 ? activeChain : chain.slice(0, 1);

  for (const candidate of candidatesToTry) {
    try {
      const res = await invokeCandidate(candidate, cfg, safePrompt, safeSystem, config);
      return {
        text: res.text,
        provider: candidate.provider,
        model: candidate.model,
        usage: res.usage,
      };
    } catch (err: any) {
      lastError = err;
      recordAiFailure(candidate, err);
      console.warn(
        `AI provider failed [${candidate.provider}/${candidate.model}]: ${String(err?.message || err).slice(0, 140)}`
      );
    }
  }

  throw lastError || new Error("All configured AI providers failed");
}
