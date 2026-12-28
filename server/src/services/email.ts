import { prisma } from "../config/database";
import { getEnv } from "../config/env";
import { escapeHtml } from "../utils/billing";
import type { OwnerDigest } from "../utils/owner-digest";
import { reviewRequestEmailFooter } from "../utils/review-request-compliance";
import { deliverEmail, type SendEmailResult } from "./email-provider";

function frontendUrl(): string {
  return getEnv().FRONTEND_URL.split(",")[0].trim();
}

function logDeliveryFailure(context: string, result: SendEmailResult) {
  if (result.success || result.notConfigured) return;
  console.error(`${context} email delivery failed`, {
    provider: result.provider,
    error: result.error,
  });
}

export async function sendFeedbackNotification(
  userId: string,
  businessName: string,
  rating: number,
  details?: { comment?: string; customerName?: string; purchaseInfo?: string },
  /** Business-level routing address. Falls back to the owner's account email. */
  toEmailOverride?: string | null
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const toEmail = toEmailOverride?.trim() || user?.email;
  if (!toEmail) return;

  const isUrgent = rating <= 2;
  const locSuffix = details?.purchaseInfo ? ` [${details.purchaseInfo}]` : "";
  const subject = isUrgent
    ? `🚨 URGENT: Low Rating Alert (${rating}/5)${locSuffix} for ${businessName}`
    : `New ${rating}-star review${locSuffix} for ${businessName}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, sans-serif; max-width: 600px; border: 1px solid ${isUrgent ? '#ef4444' : '#e2e8f0'}; border-radius: 12px; overflow: hidden;">
      <div style="background: ${isUrgent ? '#ef4444' : '#0d9488'}; padding: 18px 24px; color: white;">
        <h2 style="margin: 0; font-size: 20px;">${isUrgent ? '🚨 Customer Experience Alert' : 'New Feedback Received'}</h2>
        <p style="margin: 4px 0 0; opacity: 0.9; font-size: 14px;">${businessName}</p>
      </div>
      <div style="padding: 24px; background: white;">
        <p style="font-size: 16px; margin: 0 0 12px;">
          <strong>Rating:</strong> <span style="color: ${isUrgent ? '#ef4444' : '#f59e0b'}; font-size: 20px;">${"★".repeat(rating)}${"☆".repeat(5 - rating)}</span>
        </p>
        ${details?.purchaseInfo ? `<p style="margin: 4px 0; color: #475569;"><strong>Location / Attribution:</strong> <span style="background: #f1f5f9; padding: 3px 8px; border-radius: 4px; font-weight: 600; color: #0f172a;">${escapeHtml(details.purchaseInfo)}</span></p>` : ''}
        ${details?.customerName ? `<p style="margin: 4px 0; color: #475569;"><strong>Customer:</strong> ${escapeHtml(details.customerName)}</p>` : ''}
        ${details?.comment ? `
          <div style="background: #f8fafc; border-left: 4px solid ${isUrgent ? '#ef4444' : '#0d9488'}; padding: 12px 16px; margin: 16px 0; border-radius: 4px;">
            <p style="margin: 0; font-size: 14px; color: #1e293b; font-style: italic;">"${escapeHtml(details.comment)}"</p>
          </div>
        ` : ''}
        ${isUrgent ? `
          <p style="color: #b91c1c; font-size: 13px; font-weight: 600; margin: 16px 0;">
            ⚠️ Fast resolution prevents public negative reviews. Check with your on-duty manager immediately.
          </p>
        ` : ''}
        <div style="margin-top: 24px;">
          <a href="${frontendUrl()}/dashboard/inbox" style="display: inline-block; padding: 12px 24px; background: ${isUrgent ? '#ef4444' : '#0d9488'}; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">View In Inbox & Respond</a>
        </div>
      </div>
    </div>
  `;

  const result = await deliverEmail({
    to: toEmail,
    subject,
    html,
    tags: isUrgent ? ["feedback", "urgent"] : ["feedback"],
  });
  logDeliveryFailure("Feedback notification", result);
}

export async function sendWelcomeEmail(email: string, name: string) {
  const html = `
    <div style="font-family: sans-serif; max-width: 600px;">
      <h2>Welcome to BEYONDVYU!</h2>
      <p>Hi ${escapeHtml(name || "there")},</p>
      <p>Your account is ready. Start collecting authentic reviews from your customers today.</p>
      <ul>
        <li>Create your business profile</li>
        <li>Generate QR codes for review collection</li>
        <li>Manage and respond to reviews</li>
      </ul>
      <a href="${frontendUrl()}/onboarding" style="display: inline-block; padding: 12px 24px; background: #0d9488; color: white; text-decoration: none; border-radius: 6px;">Get Started</a>
    </div>
  `;

  const result = await deliverEmail({
    to: email,
    subject: "Welcome to BEYONDVYU",
    html,
    tags: ["account"],
  });
  logDeliveryFailure("Welcome", result);
}

export async function sendPasswordResetEmail(email: string, name: string, resetLink: string) {
  const html = `
    <div style="font-family: sans-serif; max-width: 560px;">
      <h2>Reset your BEYONDVYU password</h2>
      <p>Hi ${escapeHtml(name || "there")},</p>
      <p>We received a request to reset the password for your BEYONDVYU account. Click the button below to set a new password. This link expires in 15 minutes.</p>
      <a href="${escapeHtml(resetLink)}" style="display: inline-block; padding: 12px 24px; background: #0d9488; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">Reset Password</a>
      <p style="margin-top: 24px; color: #666; font-size: 13px;">If you did not request a password reset, please ignore this email. No changes have been made to your account.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
      <p style="color: #9ca3af; font-size: 12px;">This link expires in 15 minutes. If it has expired, request a new reset from the BEYONDVYU login page.</p>
    </div>
  `;

  const result = await deliverEmail({
    to: email,
    subject: "Reset your BEYONDVYU password",
    html,
    tags: ["account", "password-reset"],
  });
  logDeliveryFailure("Password reset", result);
}

interface SendReviewRequestOptions {
  toEmail: string;
  businessName: string;
  reviewUrl: string;
  customTemplate?: string;
  businessId?: string;
  /** Business address for the footer (CAN-SPAM sender identification). */
  businessLocation?: string | null;
  /** Owner's email, so customer replies such as "unsubscribe" reach the business. */
  replyTo?: string | null;
}

export async function sendReviewRequestEmail(
  options: SendReviewRequestOptions,
): Promise<{ success: boolean; error?: string; provider?: string; messageId?: string }> {
  let messageBody: string;

  if (options.customTemplate) {
    messageBody = options.customTemplate
      .replace(/\{\{business_name\}\}/g, options.businessName)
      .replace(/\{\{review_url\}\}/g, options.reviewUrl);
  } else {
    messageBody = `Hi there,

We'd love to hear your feedback on your recent visit to ${options.businessName}.

Please take 1 minute to share your experience here:
${options.reviewUrl}

Thank you!
- The ${options.businessName} Team`;
  }

  // CAN-SPAM: say why they got it, who sent it and where, and how to stop.
  const footer = reviewRequestEmailFooter({
    businessName: options.businessName,
    businessLocation: options.businessLocation,
  });
  const textBody = `${messageBody}\n\n--\n${footer}`;

  // Owner templates are plain text, not HTML: escape before wrapping.
  const htmlBody = messageBody
    .split("\n")
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : "<br>"))
    .join("\n");
  const htmlFooter = footer
    .split("\n")
    .map((line) => `<p style="margin: 4px 0;">${escapeHtml(line)}</p>`)
    .join("\n");

  const styledHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
      <div style="background: #f9fafb; border-radius: 12px; padding: 32px; border: 1px solid #e5e7eb;">
        ${htmlBody}
        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #6b7280;">
          ${htmlFooter}
          <p style="margin: 12px 0 0; color: #9ca3af; text-align: center;">Powered by BEYONDVYU</p>
        </div>
      </div>
    </div>
  `;

  const result = await deliverEmail({
    to: options.toEmail,
    subject: `How was your visit to ${options.businessName}?`,
    text: textBody,
    html: styledHtml,
    replyTo: options.replyTo || null,
    // Replies (including "unsubscribe") go to the business, not a no-reply box.
    headers: options.replyTo
      ? {
          "List-Unsubscribe": `<mailto:${options.replyTo}?subject=unsubscribe>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
      : undefined,
    tags: ["review-request"],
  });

  if (result.notConfigured) {
    return { success: false, error: result.error || "Email provider not configured" };
  }
  if (!result.success) {
    logDeliveryFailure("Review request", result);
    return { success: false, error: result.error || "Failed to send email" };
  }
  return { success: true, provider: result.provider, messageId: result.messageId };
}

/**
 * Email the owner a secure top-up link when auto top-up triggers. Without
 * notifying anyone the generated link is useless — the previous implementation
 * created the link silently and no one ever saw it.
 */
export async function sendTopUpLinkEmail(
  userId: string,
  credits: number,
  amountPaise: number,
  linkUrl: string,
): Promise<{ success: boolean; error?: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true },
  });
  if (!user?.email) return { success: false, error: "No email on file" };

  const amount = (amountPaise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  const result = await deliverEmail({
    to: user.email,
    subject: `Your BEYONDVYU AI credits are running low`,
    tags: ["billing", "credits"],
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <div style="background: #f9fafb; border-radius: 12px; padding: 32px; border: 1px solid #e5e7eb;">
          <h2 style="margin: 0 0 12px; color: #0f172a;">Running low on AI credits</h2>
          <p style="color: #334155; line-height: 1.6;">Hi ${escapeHtml(user.name || "there")},</p>
          <p style="color: #334155; line-height: 1.6;">
            You asked us to remind you when your balance drops below your threshold.
            Add <strong>${credits.toLocaleString("en-IN")} credits</strong> for
            <strong>₹${escapeHtml(amount)}</strong> using the secure link below.
          </p>
          <p style="margin: 24px 0;">
            <a href="${escapeHtml(linkUrl)}" style="display: inline-block; padding: 12px 24px; background: #0d9488; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600;">Top up now</a>
          </p>
          <p style="font-size: 12px; color: #94a3b8; line-height: 1.6;">
            This is a reminder only — no payment is taken automatically. If you didn't request it, ignore this email.
          </p>
        </div>
      </div>
    `,
  });

  if (result.notConfigured) {
    console.warn("Auto top-up link created but no email provider is configured; user was not notified.");
    return { success: false, error: "Email provider not configured" };
  }
  if (!result.success) {
    logDeliveryFailure("Top-up link", result);
    return { success: false, error: result.error || "Failed to send email" };
  }
  return { success: true };
}

export async function sendOwnerDigestEmail(
  userId: string,
  digest: OwnerDigest,
): Promise<{ success: boolean; error?: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  if (!user?.email) return { success: false, error: "No email on file" };

  const result = await deliverEmail({
    to: user.email,
    subject: digest.subject,
    text: digest.text,
    html: digest.html,
    tags: ["owner-digest"],
  });

  if (result.notConfigured) return { success: false, error: "Email provider not configured" };
  if (!result.success) {
    logDeliveryFailure("Owner digest", result);
    return { success: false, error: result.error || "Failed to send email" };
  }
  return { success: true };
}

export async function sendTeamInviteEmail(params: {
  toEmail: string;
  businessName: string;
  role: "manager" | "viewer";
  inviterName: string | null;
  acceptUrl: string;
}): Promise<SendEmailResult> {
  const roleLine =
    params.role === "manager"
      ? "As a manager you can work on guest feedback, tasks, replies and review requests for this location."
      : "As a viewer you can see this location's feedback, reviews and reports.";
  const html = `
    <div style="font-family: sans-serif; max-width: 560px;">
      <h2>You're invited to ${escapeHtml(params.businessName)} on BEYONDVYU</h2>
      <p>${escapeHtml(params.inviterName || "The location owner")} invited you to join <strong>${escapeHtml(params.businessName)}</strong> as a ${params.role}.</p>
      <p>${roleLine}</p>
      <a href="${escapeHtml(params.acceptUrl)}" style="display: inline-block; padding: 12px 24px; background: #0d9488; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">Accept invite</a>
      <p style="margin-top: 24px; color: #666; font-size: 13px;">Sign in or create a free account with this email address to accept. The link expires in 7 days.</p>
      <p style="color: #9ca3af; font-size: 12px;">If you weren't expecting this, you can ignore this email.</p>
    </div>
  `;
  const result = await deliverEmail({
    to: params.toEmail,
    subject: `Join ${params.businessName} on BEYONDVYU`,
    html,
    tags: ["account", "team-invite"],
  });
  logDeliveryFailure("Team invite", result);
  return result;
}
