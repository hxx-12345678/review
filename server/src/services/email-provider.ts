import nodemailer from "nodemailer";
import { getEnv, type Env } from "../config/env";

/**
 * Transactional email delivery.
 *
 * Brevo is the supported production provider. Two credential types exist and
 * they are NOT interchangeable:
 *   - API key  → HTTPS `POST https://api.brevo.com/v3/smtp/email` (header `api-key`)
 *   - SMTP key → SMTP relay login on smtp-relay.brevo.com (port 587 or 465)
 *
 * The API path is preferred when `BREVO_API_KEY` is present because it returns a
 * `messageId` we can correlate with Brevo's delivery events. The SMTP path is
 * used when only a SMTP key is configured, which also keeps the existing
 * `nodemailer` dependency useful. No automatic fallback between the two: if the
 * API call times out after Brevo accepted the message, retrying over SMTP would
 * send a duplicate.
 *
 * We never log message bodies, recipients or credentials here.
 */

export type EmailProviderKind = "brevo-api" | "brevo-smtp" | "smtp" | "none";

export interface EmailSender {
  email: string;
  name?: string;
}

export interface TransactionalEmail {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Where customer replies go (e.g. the business owner). */
  replyTo?: string | null;
  /** Overrides the configured sender for one message. */
  from?: EmailSender;
  headers?: Record<string, string>;
  /** Brevo tags, useful for filtering delivery stats per feature. */
  tags?: string[];
}

export interface ProviderResolution {
  kind: EmailProviderKind;
  reason: string;
  /** Env var names that are missing, for diagnostics. Never values. */
  missing: string[];
}

export interface SendEmailResult {
  success: boolean;
  provider: EmailProviderKind;
  messageId?: string;
  error?: string;
  /** True when nothing is configured at all (a config problem, not a send failure). */
  notConfigured?: boolean;
}

export interface EmailProviderStatus {
  provider: EmailProviderKind;
  configured: boolean;
  sender: EmailSender | null;
  reason: string;
  missing: string[];
}

interface ProviderConfig {
  EMAIL_PROVIDER: string;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_USER: string;
  SMTP_PASS: string;
  SMTP_FROM: string;
  BREVO_API_KEY: string;
  BREVO_SMTP_HOST: string;
  BREVO_SMTP_PORT: number;
  BREVO_SMTP_USER: string;
  BREVO_SMTP_PASS: string;
  BREVO_SENDER_EMAIL: string;
  BREVO_SENDER_NAME: string;
}

const PLACEHOLDER = /^(NEED_|CHANGE_ME|your[-_]|<)/i;

function isSet(value: string | undefined | null): value is string {
  const v = (value || "").trim();
  return Boolean(v) && !PLACEHOLDER.test(v);
}

/**
 * Accepts `"Name <user@example.com>"`, `"user@example.com"` or a bare address.
 * Brevo rejects senders that are not verified under the account, so falling back
 * to a generic no-reply address silently would only produce a confusing 400.
 */
export function parseSender(raw: string, fallbackName = "BEYONDVYU"): EmailSender | null {
  const value = (raw || "").trim().replace(/^"|"$/g, "");
  if (!value) return null;
  const angled = value.match(/^(.*?)<([^<>\s]+@[^<>\s]+)>$/);
  if (angled) {
    const name = angled[1].trim().replace(/^"|"$/g, "");
    return { email: angled[2].trim(), name: name || fallbackName };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return null;
  return { email: value, name: fallbackName };
}

export function resolveProvider(config: ProviderConfig): ProviderResolution {
  const mode = (config.EMAIL_PROVIDER || "auto").trim().toLowerCase();
  const hasApiKey = isSet(config.BREVO_API_KEY);
  const hasSmtpUser = isSet(config.BREVO_SMTP_USER) || isSet(config.SMTP_USER);
  const hasSmtpPass = isSet(config.BREVO_SMTP_PASS) || isSet(config.SMTP_PASS);
  const hasGenericSmtp = isSet(config.SMTP_HOST) && isSet(config.SMTP_USER) && isSet(config.SMTP_PASS);

  if (mode === "brevo-api") {
    return hasApiKey
      ? { kind: "brevo-api", reason: "EMAIL_PROVIDER=brevo-api", missing: [] }
      : { kind: "none", reason: "EMAIL_PROVIDER=brevo-api but BREVO_API_KEY is missing", missing: ["BREVO_API_KEY"] };
  }

  if (mode === "brevo-smtp") {
    return hasSmtpUser && hasSmtpPass
      ? { kind: "brevo-smtp", reason: "EMAIL_PROVIDER=brevo-smtp", missing: [] }
      : { kind: "none", reason: "EMAIL_PROVIDER=brevo-smtp but the relay credentials are missing", missing: ["BREVO_SMTP_USER", "BREVO_SMTP_PASS"] };
  }

  if (mode === "smtp") {
    return hasGenericSmtp
      ? { kind: "smtp", reason: "EMAIL_PROVIDER=smtp", missing: [] }
      : { kind: "none", reason: "EMAIL_PROVIDER=smtp but SMTP_HOST/SMTP_USER/SMTP_PASS are incomplete", missing: ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"] };
  }

  // auto: prefer the Brevo API, then the Brevo relay, then any SMTP server.
  if (hasApiKey) return { kind: "brevo-api", reason: "BREVO_API_KEY is set", missing: [] };
  if (hasSmtpPass && isSet(config.BREVO_SMTP_USER)) {
    return { kind: "brevo-smtp", reason: "BREVO_SMTP_USER and a SMTP key are set", missing: [] };
  }
  if (hasGenericSmtp) return { kind: "smtp", reason: "SMTP_HOST/SMTP_USER/SMTP_PASS are set", missing: [] };

  return {
    kind: "none",
    reason: "No email provider configured (set BREVO_API_KEY or BREVO_SMTP_USER + BREVO_SMTP_PASS)",
    missing: ["BREVO_API_KEY", "BREVO_SMTP_USER", "BREVO_SMTP_PASS"],
  };
}

export function resolveSender(config: ProviderConfig): EmailSender | null {
  const explicit = parseSender(config.BREVO_SENDER_EMAIL, config.BREVO_SENDER_NAME || "BEYONDVYU");
  if (explicit) {
    return { email: explicit.email, name: config.BREVO_SENDER_NAME || explicit.name || "BEYONDVYU" };
  }
  return parseSender(config.SMTP_FROM, config.BREVO_SENDER_NAME || "BEYONDVYU");
}

export function buildBrevoPayload(message: TransactionalEmail, sender: EmailSender) {
  return {
    sender: { email: sender.email, ...(sender.name ? { name: sender.name } : {}) },
    to: [{ email: message.to }],
    subject: message.subject,
    htmlContent: message.html,
    ...(message.text ? { textContent: message.text } : {}),
    ...(message.replyTo ? { replyTo: { email: message.replyTo } } : {}),
    ...(message.headers ? { headers: message.headers } : {}),
    ...(message.tags?.length ? { tags: message.tags } : {}),
  };
}

function configFromEnv(env: Env): ProviderConfig {
  return {
    EMAIL_PROVIDER: env.EMAIL_PROVIDER,
    SMTP_HOST: env.SMTP_HOST,
    SMTP_PORT: env.SMTP_PORT,
    SMTP_USER: env.SMTP_USER,
    SMTP_PASS: env.SMTP_PASS,
    SMTP_FROM: env.SMTP_FROM,
    BREVO_API_KEY: env.BREVO_API_KEY,
    BREVO_SMTP_HOST: env.BREVO_SMTP_HOST,
    BREVO_SMTP_PORT: env.BREVO_SMTP_PORT,
    BREVO_SMTP_USER: env.BREVO_SMTP_USER || env.SMTP_USER,
    BREVO_SMTP_PASS: env.BREVO_SMTP_PASS,
    BREVO_SENDER_EMAIL: env.BREVO_SENDER_EMAIL,
    BREVO_SENDER_NAME: env.BREVO_SENDER_NAME,
  };
}

export function getEmailProviderStatus(config?: ProviderConfig): EmailProviderStatus {
  const cfg = config || configFromEnv(getEnv());
  const resolved = resolveProvider(cfg);
  const sender = resolveSender(cfg);
  const configured = resolved.kind !== "none" && Boolean(sender);
  const reason = !resolved.kind || resolved.kind === "none"
    ? resolved.reason
    : sender
      ? resolved.reason
      : "No usable sender address (set BREVO_SENDER_EMAIL to an address verified in Brevo)";
  return {
    provider: resolved.kind,
    configured,
    sender,
    reason,
    missing: sender ? resolved.missing : [...resolved.missing, "BREVO_SENDER_EMAIL"],
  };
}

let cachedTransport: { key: string; transport: nodemailer.Transporter } | null = null;

function getSmtpTransport(kind: "brevo-smtp" | "smtp", cfg: ProviderConfig): nodemailer.Transporter {
  const host = kind === "brevo-smtp" ? cfg.BREVO_SMTP_HOST || "smtp-relay.brevo.com" : cfg.SMTP_HOST;
  const port = kind === "brevo-smtp" ? cfg.BREVO_SMTP_PORT || 587 : cfg.SMTP_PORT || 587;
  const user = kind === "brevo-smtp" ? cfg.BREVO_SMTP_USER || cfg.SMTP_USER : cfg.SMTP_USER;
  const pass = kind === "brevo-smtp" ? cfg.BREVO_SMTP_PASS || cfg.SMTP_PASS : cfg.SMTP_PASS;
  // The key intentionally excludes the password so a rotated key rebuilds the pool.
  const key = `${kind}:${host}:${port}:${user}:${getEnv().NODE_ENV}`;
  if (cachedTransport?.key === key) return cachedTransport.transport;

  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    // Brevo's relay presents a public certificate; certificate verification is
    // only relaxed for a local development relay. Production never relaxes it.
    tls: kind === "smtp" && getEnv().NODE_ENV !== "production" ? { rejectUnauthorized: false } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  cachedTransport = { key, transport };
  return transport;
}

interface BrevoApiError {
  code?: string;
  message?: string;
}

async function readBrevoError(res: Response): Promise<string> {
  let detail = "";
  try {
    const body = (await res.json()) as BrevoApiError;
    detail = body?.message || body?.code || "";
  } catch {
    detail = "";
  }
  return `Brevo API ${res.status}${detail ? `: ${detail}` : ""}`;
}

async function sendViaBrevoApi(
  message: TransactionalEmail,
  sender: EmailSender,
  apiKey: string,
): Promise<SendEmailResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(buildBrevoPayload(message, sender)),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { success: false, provider: "brevo-api", error: await readBrevoError(res) };
    }

    const body = (await res.json().catch(() => ({}))) as { messageId?: string };
    return { success: true, provider: "brevo-api", messageId: body?.messageId };
  } catch (err: any) {
    const error = err?.name === "AbortError" ? "Brevo API timed out after 15s" : err?.message || "Brevo API request failed";
    return { success: false, provider: "brevo-api", error };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Send one transactional email through the configured provider.
 * Callers must check `success`; configuration problems are reported as
 * `notConfigured` instead of throwing.
 */
export async function deliverEmail(message: TransactionalEmail): Promise<SendEmailResult> {
  const cfg = configFromEnv(getEnv());
  const resolved = resolveProvider(cfg);
  const sender = message.from || resolveSender(cfg);

  if (resolved.kind === "none") {
    return { success: false, provider: "none", notConfigured: true, error: resolved.reason };
  }
  if (!sender) {
    return { success: false, provider: resolved.kind, notConfigured: true, error: "No sender address configured" };
  }

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(message.to.trim())) {
    return { success: false, provider: resolved.kind, error: "Invalid recipient email address" };
  }

  if (resolved.kind === "brevo-api") {
    return sendViaBrevoApi(message, sender, cfg.BREVO_API_KEY);
  }

  try {
    const transport = getSmtpTransport(resolved.kind, cfg);
    const info = await transport.sendMail({
      from: sender.name ? `"${sender.name.replace(/"/g, "")}" <${sender.email}>` : sender.email,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
    });
    return { success: true, provider: resolved.kind, messageId: info?.messageId };
  } catch (err: any) {
    return { success: false, provider: resolved.kind, error: err?.message || "SMTP send failed" };
  }
}

/** Escape hatch for tests: forget the pooled SMTP transport. */
export function resetEmailTransportForTests() {
  cachedTransport = null;
}
