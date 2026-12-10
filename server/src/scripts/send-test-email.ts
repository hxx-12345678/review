/**
 * Send one real transactional email through the configured provider.
 *
 *   npx tsx src/scripts/send-test-email.ts hempatel777@yahoo.com
 *   npx tsx src/scripts/send-test-email.ts hempatel777@yahoo.com --dry-run
 *
 * Prints the resolved provider (never credentials) and the provider message id.
 * A `201` + messageId from Brevo means Brevo accepted the message; it is not
 * proof of inbox delivery. Confirm delivery in Brevo → Transactional → Logs.
 */
import { deliverEmail, getEmailProviderStatus } from "../services/email-provider";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const recipient = args.find((a) => !a.startsWith("--"));

  if (!recipient || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) {
    console.error("Usage: npx tsx src/scripts/send-test-email.ts <recipient@example.com> [--dry-run]");
    process.exit(1);
  }

  const status = getEmailProviderStatus();
  console.log("Email provider:", status.provider);
  console.log("Configured:", status.configured);
  console.log("Sender:", status.sender ? `${status.sender.name || ""} <${status.sender.email}>`.trim() : "none");
  console.log("Reason:", status.reason);
  if (!status.configured) {
    console.log("Missing env vars:", status.missing.join(", ") || "none");
    console.log("Set BREVO_API_KEY or BREVO_SMTP_USER + BREVO_SMTP_PASS in server/.env, then retry.");
    process.exit(2);
  }

  if (dryRun) {
    console.log("Dry run — no email sent to", recipient);
    return;
  }

  const sentAt = new Date().toISOString();
  const result = await deliverEmail({
    to: recipient,
    subject: "BEYONDVYU email delivery test",
    text: `This is a transactional email delivery test from BEYONDVYU.\n\nProvider: ${status.provider}\nSent at: ${sentAt}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 32px;">
          <h2 style="margin: 0 0 12px; color: #0f172a;">Email delivery test</h2>
          <p style="color: #334155; line-height: 1.6;">This message confirms that BEYONDVYU can send transactional email through its configured provider.</p>
          <p style="color: #475569; font-size: 14px; margin: 16px 0 0;"><strong>Provider:</strong> ${status.provider}</p>
          <p style="color: #475569; font-size: 14px; margin: 4px 0 0;"><strong>Sent at:</strong> ${sentAt}</p>
        </div>
      </div>
    `,
    tags: ["test"],
  });

  console.log("Success:", result.success);
  console.log("Provider:", result.provider);
  if (result.messageId) console.log("Message id:", result.messageId);
  if (result.error) console.log("Error:", result.error);

  if (!result.success) process.exit(1);
  console.log("Accepted by the provider. Verify actual delivery in the provider's transactional log.");
}

main().catch((err) => {
  console.error("Test email failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
