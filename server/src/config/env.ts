import * as fs from "fs";
import * as path from "path";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  SENTRY_DSN: z.string().optional().default(""),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().optional().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("noreply@beyondvyu.com"),
  // Transactional email. Brevo is the supported provider; keep the generic
  // SMTP_* block as the legacy fallback.
  // auto = Brevo API key → Brevo SMTP key → SMTP_*.
  EMAIL_PROVIDER: z.enum(["auto", "brevo-api", "brevo-smtp", "smtp"]).optional().default("auto"),
  BREVO_API_KEY: z.string().optional().default(""),
  BREVO_SMTP_HOST: z.string().optional().default("smtp-relay.brevo.com"),
  BREVO_SMTP_PORT: z.coerce.number().optional().default(587),
  // The SMTP relay login and the SMTP key — not the API key.
  BREVO_SMTP_USER: z.string().optional().default(""),
  BREVO_SMTP_PASS: z.string().optional().default(""),
  // Must be a sender or domain verified in Brevo, otherwise Brevo rejects sends.
  BREVO_SENDER_EMAIL: z.string().optional().default(""),
  BREVO_SENDER_NAME: z.string().optional().default("BEYONDVYU"),
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  SMS_API_KEY: z.string().optional().default(""),
  SMS_SENDER_ID: z.string().optional().default(""),
  SMS_TEMPLATE_ID: z.string().optional().default(""),
  // DLT template for review-request (service) SMS — must exactly match the
  // registered template text. Carriers block messages without a matching template.
  SMS_REVIEW_TEMPLATE_ID: z.string().optional().default(""),
  SMS_BASE_URL: z.string().optional().default("https://login.smsforyou.biz/V2/http-api.php"),
  // U.S. SMS via Twilio (A2P 10DLC compliant)
  TWILIO_ACCOUNT_SID: z.string().optional().default(""),
  TWILIO_AUTH_TOKEN: z.string().optional().default(""),
  TWILIO_PHONE_NUMBER: z.string().optional().default(""),
  TWILIO_MESSAGING_SERVICE_SID: z.string().optional().default(""),
  // Only for tests: point at a local stand-in for api.twilio.com. Leave unset in production.
  TWILIO_API_BASE: z.string().optional().default("https://api.twilio.com"),
  // A2P 10DLC registration state for the Twilio project. US carriers require a
  // registered Brand + Campaign for 10DLC traffic; anything other than "approved"
  // makes sendSms return a warning so the owner knows filtering/fees may apply.
  TWILIO_A2P_10DLC_STATUS: z.enum(["approved", "pending", "unregistered"]).optional().default("unregistered"),
  // Shared secret for the inbound SMS webhook (STOP/START). When set, the webhook
  // requires it. Signature verification is enabled once the public base URL is set.
  TWILIO_WEBHOOK_TOKEN: z.string().optional().default(""),
  TWILIO_WEBHOOK_BASE_URL: z.string().optional().default(""),
  GEMINI_API_KEY_1: z.string().optional().default(""),
  GEMINI_API_KEY_2: z.string().optional().default(""),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional().default(""),
  GEMINI_MODELS: z
    .string()
    .default("gemini-3.5-flash-lite,gemini-2.5-flash-lite,gemini-4-hydrogen,gemini-3.8-flash,gemma-4-31b-it"),
  // Groq (free-tier quota available — fast inference for English/Spanish & fallback)
  GROQ_API_KEY: z.string().optional().default(""),
  GROQ_MODELS: z
    .string()
    .default("openai/gpt-oss-120b,llama-3.3-70b-versatile,qwen/qwen3.8-27b"),
  // Sarvam AI (India-native, INR billing, Indian data residency)
  SARVAM_API_KEY: z.string().optional().default(""),
  SARVAM_MODEL: z.string().default("sarvam-105b"),
  // Anthropic Claude (low-cost Haiku for strict compliance / English / Spanish)
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  ANTHROPIC_MODEL: z.string().default("claude-haiku-5-5"),
  // OpenRouter failover (supports daily :free models first, then paid deepseek/deepseek-chat)
  OPENROUTER_API_KEY: z.string().optional().default(""),
  OPENROUTER_MODEL: z.string().default("deepseek/deepseek-chat"),
  OPENROUTER_FREE_MODELS: z
    .string()
    .default("openrouter/free,google/gemma-4-31b-it:free"),
  OPENROUTER_TRY_FREE_FIRST: z
    .preprocess((v) => (v === "false" || v === false ? false : true), z.boolean())
    .default(true),
  OPENROUTER_BASE_URL: z.string().default("https://openrouter.ai/api/v1"),
  OPENROUTER_TIMEOUT_MS: z.coerce.number().default(20000),
  OPENROUTER_APP_URL: z.string().default("https://beyondvyu.com"),
  OPENROUTER_APP_NAME: z.string().default("BEYONDVYU"),
  // AI privacy & cost controls
  AI_PRIVACY_STRICT: z
    .preprocess((v) => v === "true" || v === true, z.boolean())
    .default(false),
  // Full customer-voice review drafts (/api/ai/generate-review, /api/reviews/generate-draft).
  // Off by default: Google treats business-proposed review text as a policy risk and the
  // product promises customers write their own words. Talking points stay available.
  // Customer review writing help (drafts from the customer's own input, voice tidy-up).
  // On unless explicitly set to "false".
  AI_REVIEW_DRAFTS_ENABLED: z.preprocess((v) => !(v === "false" || v === false), z.boolean()),
  // Owner-generated first-person review text for a customer (dashboard). Off: a business
  // writing its customers' reviews is what the FTC review rule and Google policy prohibit.
  OWNER_REVIEW_DRAFTS_ENABLED: z.preprocess((v) => v === "true" || v === true, z.boolean()),
  AI_REDACT_PII: z
    .preprocess((v) => (v === "false" || v === false ? false : true), z.boolean())
    .default(true),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().optional().default("http://localhost:4000/api/google-reviews/oauth/callback"),
  // Dedicated callback for user login OAuth (distinct from GBP google-reviews flow).
  // Defaults to <FRONTEND_URL>/api/auth/google/callback when unset.
  GOOGLE_OAUTH_AUTH_REDIRECT_URI: z.string().optional().default(""),
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(""),
  GOOGLE_PLACES_API_KEY: z.string().optional().default(""),

  // WhatsApp Business Platform — multi-tenant Tech Provider setup.
  //
  // Each business connects its OWN WhatsApp Business Account (Messaging
  // account) and phone number through Meta Embedded Signup v4. We never use a
  // single shared BEYONDVYU number for client-to-customer messaging, and we do
  // not bill Meta message fees: the business adds its own payment method in
  // WhatsApp Manager and Meta charges it directly.
  WHATSAPP_APP_ID: z.string().optional().default(""),
  WHATSAPP_APP_SECRET: z.string().optional().default(""),
  WHATSAPP_ES_CONFIG_ID: z.string().optional().default(""),
  WHATSAPP_ES_VERSION: z.string().default("v4"),
  // Enables Meta's WhatsApp Business app coexistence option inside Embedded
  // Signup. Set to an empty string to force a Cloud API-only number.
  WHATSAPP_ES_FEATURE_TYPE: z.string().optional().default("whatsapp_business_app_onboarding"),
  WHATSAPP_API_VERSION: z.string().default("v25.0"),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(""),
  // Official Meta destinations shown to business owners. Billing is always the
  // business's own Meta Billing Hub account; BEYONDVYU never pays Meta for it.
  WHATSAPP_BILLING_URL: z
    .string()
    .url()
    .optional()
    .default("https://business.facebook.com/billing_hub/accounts/"),
  WHATSAPP_MANAGER_URL: z
    .string()
    .url()
    .optional()
    .default("https://business.facebook.com/wa/manage/home/"),
  // Secret for POST /api/v2/whatsapp/process-due if you prefer an external
  // scheduler. The in-process scheduler also runs when the Meta app is
  // configured, so this is optional.
  WHATSAPP_CRON_SECRET: z.string().optional().default(""),
  // Durable media directory. Set this to a mounted persistent disk in
  // production; otherwise uploads live on the container's ephemeral disk.
  WHATSAPP_MEDIA_DIR: z.string().optional().default(""),

  // Instagram Graph API
  INSTAGRAM_APP_ID: z.string().optional().default(""),
  INSTAGRAM_APP_SECRET: z.string().optional().default(""),
  INSTAGRAM_WEBHOOK_TOKEN: z.string().optional().default(""),
  INSTAGRAM_BUSINESS_ACCOUNT_ID: z.string().optional().default(""),
  // Instagram Graph API token is separate from WhatsApp. Older builds reused
  // WHATSAPP_API_TOKEN here by mistake; set INSTAGRAM_ACCESS_TOKEN explicitly.
  INSTAGRAM_ACCESS_TOKEN: z.string().optional().default(""),

  // Razorpay
  RAZORPAY_KEY_ID: z.string().optional().default("").transform((s) => s.trim()),
  RAZORPAY_KEY_SECRET: z.string().optional().default("").transform((s) => s.trim()),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default("").transform((s) => s.trim()),

  // Billing / GST invoice identity (used on receipts and tax invoices).
  COMPANY_LEGAL_NAME: z.string().default("BEYONDVYU"),
  COMPANY_GSTIN: z.string().optional().default(""),
  COMPANY_ADDRESS: z.string().optional().default(""),
  COMPANY_STATE: z.string().optional().default(""),
  COMPANY_STATE_CODE: z.string().optional().default(""),
  COMPANY_SAC: z.string().default("998314"),
  // Applicable GST percentage. Plans are treated as GST-inclusive at the
  // collected amount, so this drives the tax breakup shown on invoices.
  GST_RATE_PERCENT: z.coerce.number().min(0).max(28).default(18),

  // Super Admin
  ADMIN_EMAIL: z.string().email().default("admin@beyondvyu.com"),
  ADMIN_PASSWORD_HASH: z.string().min(16).default(""), // bcrypt hash of admin password
  ADMIN_JWT_SECRET: z.string().min(16).default(""),
  ADMIN_PATH_PREFIX: z.string().default("admin"), // frontend path prefix for admin pages
});

export type Env = z.infer<typeof envSchema>;

let env: Env;

// Dependency-free .env loader (tsx doesn't auto-load dotenv, and the runtime
// previously never read server/.env at all — pasted keys were silently ignored).
// Real environment variables always win; .env only fills gaps. Exported for tests.
export function applyDotEnvFile(envPath: string, target: Record<string, string>): string[] {
  const applied: string[] = [];
  try {
    if (!fs.existsSync(envPath)) return applied;
    for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      const eqIdx = trimmed.indexOf("=");
      let key = trimmed.slice(0, eqIdx).trim();
      if (key.startsWith("export ")) key = key.slice(7).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
        (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
      ) {
        value = value.slice(1, -1);
      }
      if (key && target[key] === undefined) {
        target[key] = value;
        applied.push(key);
      }
    }
  } catch {
    // .env is best-effort; missing/unreadable file must never crash boot
  }
  return applied;
}

export function loadEnv(): Env {
  if (!env) {
    const processed: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined) {
        processed[key] = value;
      }
    }
    // Fill gaps from server/.env (same dir in dev src/ and prod dist/ layouts)
    const candidates = [
      path.resolve(__dirname, "../../.env"),
      path.resolve(process.cwd(), ".env"),
    ];
    for (const p of candidates) {
      applyDotEnvFile(p, processed);
    }
    // Support legacy EMAIL_HOST / EMAIL_USER / EMAIL_PASSWORD naming
    if (processed["EMAIL_HOST"] && !processed["SMTP_HOST"]) {
      processed["SMTP_HOST"] = processed["EMAIL_HOST"];
    }
    if (processed["EMAIL_USER"] && !processed["SMTP_USER"]) {
      processed["SMTP_USER"] = processed["EMAIL_USER"];
    }
    if (processed["EMAIL_PASSWORD"] && !processed["SMTP_PASS"]) {
      processed["SMTP_PASS"] = processed["EMAIL_PASSWORD"];
    }
    if (processed["EMAIL_PORT"] && !processed["SMTP_PORT"]) {
      processed["SMTP_PORT"] = processed["EMAIL_PORT"];
    }
    if (processed["EMAIL_SECURE"] && !processed["SMTP_SECURE"]) {
      processed["SMTP_SECURE"] = processed["EMAIL_SECURE"];
    }
    if (processed["GEMINI_API_KEY_1"] && !processed["GOOGLE_GENERATIVE_AI_API_KEY"]) {
      processed["GOOGLE_GENERATIVE_AI_API_KEY"] = processed["GEMINI_API_KEY_1"];
    }
    if (processed["GOOGLE_CLIENT_ID"] && !processed["GOOGLE_OAUTH_CLIENT_ID"]) {
      processed["GOOGLE_OAUTH_CLIENT_ID"] = processed["GOOGLE_CLIENT_ID"];
    }
    if (processed["GOOGLE_CLIENT_SECRET"] && !processed["GOOGLE_OAUTH_CLIENT_SECRET"]) {
      processed["GOOGLE_OAUTH_CLIENT_SECRET"] = processed["GOOGLE_CLIENT_SECRET"];
    }
    if (processed["GOOGLE_REDIRECT_URI"] && !processed["GOOGLE_OAUTH_REDIRECT_URI"]) {
      processed["GOOGLE_OAUTH_REDIRECT_URI"] = processed["GOOGLE_REDIRECT_URI"];
    }
    // Accept the META_* names commonly shown in Meta tutorials. The
    // WHATSAPP_* names win when both are present. These are platform-level app
    // credentials only; each client's WABA token is stored encrypted in the DB.
    const metaAliases: Array<[string, string]> = [
      ["META_APP_ID", "WHATSAPP_APP_ID"],
      ["META_APP_SECRET", "WHATSAPP_APP_SECRET"],
      ["META_GRAPH_API_VERSION", "WHATSAPP_API_VERSION"],
      ["META_EMBEDDED_SIGNUP_CONFIG_ID", "WHATSAPP_ES_CONFIG_ID"],
      ["META_CONFIG_ID", "WHATSAPP_ES_CONFIG_ID"],
      ["META_WEBHOOK_VERIFY_TOKEN", "WHATSAPP_WEBHOOK_VERIFY_TOKEN"],
      ["WHATSAPP_CONFIG_ID", "WHATSAPP_ES_CONFIG_ID"],
    ];
    for (const [from, to] of metaAliases) {
      if (processed[from] && !processed[to]) {
        processed[to] = processed[from];
      }
    }
    const result = envSchema.safeParse(processed);
    if (!result.success) {
      console.error("Invalid environment variables:", result.error.format());
      process.exit(1);
    }
    env = result.data;

    // RBI Apr-2018 data localization: payment/transaction data must stay in
    // India. Managed providers (Render/Fly) often hide the region in the URL, so
    // this is a loud warning rather than a hard failure — ops must confirm the
    // DB region, or set DATA_REGION_CONFIRMED=india once verified.
    if (
      process.env.NODE_ENV === "production" &&
      env.DATABASE_URL &&
      process.env.DATA_REGION_CONFIRMED !== "india" &&
      !/ap-south-1|central-india|mumbai|india/i.test(env.DATABASE_URL)
    ) {
      console.error(
        "FATAL: DATABASE_URL does not look like an India region (ap-south-1 / Central India). " +
          "RBI Apr-2018 localization requires production payment data to stay in India. " +
          "Confirm the region and set DATA_REGION_CONFIRMED=india to silence this.",
      );
    }
  }
  return env;
}

export function getEnv(): Env {
  if (!env) {
    return loadEnv();
  }
  return env;
}

// Hot-pickup for keys pasted into server/.env AFTER boot: if the cached env has
// no OpenRouter key, re-scan the .env files (real process env still wins) and
// update the cache. Lets "paste key → works" without restarting the server.
export function getOpenRouterConfig(): {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  appUrl: string;
  appName: string;
} {
  const e = getEnv();
  let apiKey = process.env.OPENROUTER_API_KEY || e.OPENROUTER_API_KEY;
  let model = process.env.OPENROUTER_MODEL || e.OPENROUTER_MODEL;
  if (!apiKey) {
    const fresh: Record<string, string> = {};
    for (const p of [path.resolve(__dirname, "../../.env"), path.resolve(process.cwd(), ".env")]) {
      applyDotEnvFile(p, fresh);
    }
    if (fresh.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY) {
      e.OPENROUTER_API_KEY = fresh.OPENROUTER_API_KEY;
      apiKey = fresh.OPENROUTER_API_KEY;
    }
    if (fresh.OPENROUTER_MODEL && !process.env.OPENROUTER_MODEL) {
      e.OPENROUTER_MODEL = fresh.OPENROUTER_MODEL;
      model = fresh.OPENROUTER_MODEL;
    }
  }
  return {
    apiKey,
    model,
    baseUrl: process.env.OPENROUTER_BASE_URL || e.OPENROUTER_BASE_URL,
    timeoutMs: e.OPENROUTER_TIMEOUT_MS,
    appUrl: process.env.OPENROUTER_APP_URL || e.OPENROUTER_APP_URL,
    appName: process.env.OPENROUTER_APP_NAME || e.OPENROUTER_APP_NAME,
  };
}

export interface AiProviderConfig {
  geminiKeys: string[];
  geminiModels: string[];
  groqKey: string;
  groqModels: string[];
  sarvamKey: string;
  sarvamModel: string;
  anthropicKey: string;
  anthropicModel: string;
  openrouterKey: string;
  openrouterModel: string;
  openrouterFreeModels: string[];
  openrouterTryFreeFirst: boolean;
  openrouterBaseUrl: string;
  openrouterTimeoutMs: number;
  openrouterAppUrl: string;
  openrouterAppName: string;
  privacyStrict: boolean;
  redactPII: boolean;
}

function splitCsv(value: string | undefined): string[] {
  return (value || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Resolve all AI provider keys & settings dynamically. Real environment variables
 * take precedence; if a key isn't in `process.env` or cached `env`, we re-scan
 * `server/.env` so pasted keys work without restarting, and empty keys are cleanly ignored.
 */
export function getAiProviderConfig(): AiProviderConfig {
  const e = getEnv();
  const fresh: Record<string, string> = {};
  for (const p of [path.resolve(__dirname, "../../.env"), path.resolve(process.cwd(), ".env")]) {
    applyDotEnvFile(p, fresh);
  }
  const pick = (key: keyof Env, fallback = ""): string => {
    const pVal = process.env[key as string];
    if (pVal !== undefined) return pVal.trim();
    const eVal = String((e as any)[key] ?? "").trim();
    if (eVal) return eVal;
    return (fresh[key as string] ?? fallback).trim();
  };

  const geminiKeys = Array.from(
    new Set(
      [
        pick("GOOGLE_GENERATIVE_AI_API_KEY"),
        pick("GEMINI_API_KEY_1"),
        pick("GEMINI_API_KEY_2"),
      ].filter(Boolean)
    )
  );

  const tryFreeRaw = pick("OPENROUTER_TRY_FREE_FIRST", String(e.OPENROUTER_TRY_FREE_FIRST));
  const privacyRaw = pick("AI_PRIVACY_STRICT", String(e.AI_PRIVACY_STRICT));
  const redactRaw = pick("AI_REDACT_PII", String(e.AI_REDACT_PII));

  return {
    geminiKeys,
    geminiModels: splitCsv(pick("GEMINI_MODELS", e.GEMINI_MODELS)),
    groqKey: pick("GROQ_API_KEY"),
    groqModels: splitCsv(pick("GROQ_MODELS", e.GROQ_MODELS)),
    sarvamKey: pick("SARVAM_API_KEY"),
    sarvamModel: pick("SARVAM_MODEL", e.SARVAM_MODEL),
    anthropicKey: pick("ANTHROPIC_API_KEY"),
    anthropicModel: pick("ANTHROPIC_MODEL", e.ANTHROPIC_MODEL),
    openrouterKey: pick("OPENROUTER_API_KEY"),
    openrouterModel: pick("OPENROUTER_MODEL", e.OPENROUTER_MODEL),
    openrouterFreeModels: splitCsv(pick("OPENROUTER_FREE_MODELS", e.OPENROUTER_FREE_MODELS)),
    openrouterTryFreeFirst: tryFreeRaw !== "false",
    openrouterBaseUrl: pick("OPENROUTER_BASE_URL", e.OPENROUTER_BASE_URL),
    openrouterTimeoutMs: e.OPENROUTER_TIMEOUT_MS,
    openrouterAppUrl: pick("OPENROUTER_APP_URL", e.OPENROUTER_APP_URL),
    openrouterAppName: pick("OPENROUTER_APP_NAME", e.OPENROUTER_APP_NAME),
    privacyStrict: privacyRaw === "true",
    redactPII: redactRaw !== "false",
  };
}
