import { Router, Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { getEnv } from "../../config/env";
import { authRequired, AuthRequest } from "../../middleware/auth";
import { sendReviewRequestByEmail, sendReviewRequestText } from "../../services/review-request-send";
import { sendWhatsAppReviewFlow } from "../whatsapp-flows/whatsapp-flows.service";
import { businessAccessWhere } from "../../utils/business-access";

const router = Router();

const sendMultiSchema = z.object({
  businessId: z.string().min(1),
  channels: z.array(z.enum(["sms", "whatsapp", "email"])).min(1),
  phoneNumber: z.string().optional(),
  email: z.string().email().optional(),
  customerName: z.string().max(100).optional(),
  customMessage: z.string().max(300).optional(),
  consentConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirm the customer agreed to be contacted before sending." }),
  }),
});

const sendSequentialSchema = z.object({
  businessId: z.string().min(1),
  phoneNumber: z.string().min(5).max(20).optional(),
  email: z.string().email().optional(),
  customerName: z.string().max(100).optional(),
  // Accepted for older clients and ignored: we no longer send follow-ups.
  delayMinutes: z.number().min(1).max(4320).optional(),
  consentConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirm the customer agreed to be contacted before sending." }),
  }),
});

router.post("/send", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = sendMultiSchema.parse(req.body);

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, ...businessAccessWhere(req.userId, "manager") },
    });
    if (!business) return res.status(404).json({ error: "Business not found" });

    const env = getEnv();
    const reviewUrl = `${env.FRONTEND_URL.split(",")[0].trim()}/r/${business.slug}`;
    const results: Record<string, any> = {};

    // Send via selected channels in parallel
    const promises: Promise<void>[] = [];

    // Text and email go through the same rules as every other send:
    // business country, one ask per customer per window, STOP wording, opt-outs.
    if (data.channels.includes("sms") && data.phoneNumber) {
      promises.push(
        (async () => {
          const out = await sendReviewRequestText({ business, userId: req.userId!, toPhone: data.phoneNumber!, customMessage: data.customMessage });
          results.sms = out.ok ? { success: true, messageId: out.messageId, warning: out.warning } : { success: false, error: out.error, code: out.code };
          if (out.ok) {
            await prisma.crossPlatformMessage.create({
              data: {
                businessId: business.id,
                platform: "sms",
                externalId: out.messageId,
                direction: "outbound",
                authorName: business.name,
                content: out.body || "",
                contentType: "text",
                status: "read",
              },
            });
          }
        })(),
      );
    }

    if (data.channels.includes("email") && data.email) {
      promises.push(
        (async () => {
          const out = await sendReviewRequestByEmail({ business, userId: req.userId!, toEmail: data.email!, customMessage: data.customMessage });
          results.email = out.ok ? { success: true } : { success: false, error: out.error, code: out.code };
          if (out.ok) {
            await prisma.crossPlatformMessage.create({
              data: {
                businessId: business.id,
                platform: "email",
                direction: "outbound",
                authorName: business.name,
                content: data.customMessage || `Review request sent to ${data.email}`,
                contentType: "text",
                status: "read",
              },
            });
          }
        })(),
      );
    }

    if (data.channels.includes("whatsapp") && data.phoneNumber) {
      promises.push(
        (async () => {
          const result = await sendWhatsAppReviewFlow(
            business.id,
            data.phoneNumber!,
            data.customerName,
          );
          results.whatsapp = result;

          if (result.success) {
            await prisma.activityLog.create({
              data: {
                userId: req.userId!,
                businessId: business.id,
                action: "multi_platform_whatsapp_sent",
                details: { channel: "whatsapp", templateBased: true },
              },
            });
          }
        })(),
      );
    }

    await Promise.all(promises);

    res.json({
      success: true,
      results,
      channelsSent: Object.keys(results).filter((k) => results[k]?.success).length,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Multi-platform send error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/send-sequential", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = sendSequentialSchema.parse(req.body);

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, ...businessAccessWhere(req.userId, "manager") },
    });
    if (!business) return res.status(404).json({ error: "Business not found" });

    // This used to promise a text, then WhatsApp a day later, then email,
    // but nothing ever sent the follow-ups, and asking one customer three
    // times is what gets numbers reported as spam. It now sends one request
    // on the best available channel and says so.
    if (!data.phoneNumber && !data.email) {
      return res.status(400).json({ error: "Add a phone number or an email." });
    }
    const out = data.phoneNumber
      ? await sendReviewRequestText({ business, userId: req.userId!, toPhone: data.phoneNumber })
      : await sendReviewRequestByEmail({ business, userId: req.userId!, toEmail: data.email! });
    if (!out.ok) return res.status(out.status).json({ error: out.error, code: out.code });
    const channel = data.phoneNumber ? "sms" : "email";
    res.json({
      success: true,
      schedule: [{ channel, to: out.to, scheduledAt: new Date() }],
      message: `Review request sent by ${channel === "sms" ? "text" : "email"}. We ask each customer once, with no automatic follow-ups.`,
      warning: out.ok ? out.warning : undefined,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Sequential send error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/logs/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "viewer") },
    });
    if (!business) return res.status(404).json({ error: "Business not found" });

    const logs = await prisma.activityLog.findMany({
      where: {
        businessId,
        action: { in: ["multi_platform_sms_sent", "multi_platform_email_sent", "multi_platform_whatsapp_sent", "review_request_email_sent", "review_request_sms_sent"] },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    res.json({ logs });
  } catch (err) {
    console.error("List logs error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;

