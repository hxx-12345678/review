import { Router, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { getEnv } from "../config/env";
import { authRequired, AuthRequest } from "../middleware/auth";
import { sendReviewRequestEmail } from "../services/email";
import { sendSms } from "../services/sms";
import { normalizePhoneNumber } from "../utils/phone";
import {
  REVIEW_REQUEST_COOLDOWN_DAYS,
  TWILIO_OPTED_OUT_ERROR,
  buildReviewRequestSms,
  normalizeEmailAddress,
  reviewRequestCooldownStart,
} from "../utils/review-request-compliance";
import {
  getBusinessConnection,
  sendTemplateToContact,
  upsertContactWithConsent,
} from "../features/whatsapp/whatsapp.service";
import { toCountryCode } from "../utils/regions";

const whatsappReportSchema = z.object({
  businessId: z.string().min(1),
  frequency: z.enum(["weekly", "monthly", "none"]),
  test: z.boolean().optional(),
  ownerPhone: z.string().min(10).max(20).optional(),
  ownerConsent: z.boolean().optional(),
});

async function getOwnerReportSetup(businessId: string) {
  const [connection, template] = await Promise.all([
    getBusinessConnection(businessId),
    prisma.whatsAppTemplate.findFirst({
      where: {
        businessId,
        status: "APPROVED",
        category: "UTILITY",
        OR: [
          { useCase: "OWNER_REPORT" },
          { name: { contains: "owner", mode: "insensitive" } },
          { name: { contains: "digest", mode: "insensitive" } },
        ],
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  return { connection, template, configured: Boolean(connection && template) };
}



function topKeywords(texts: string[], limit = 5): { phrase: string; count: number }[] {
  const stop = new Set(["the","and","was","were","very","with","for","our","you","your","had","have","has","are","but","not","all","this","that","from","they","them","his","her","its","our","will","would","could","should","there","their","what","when","where","who","how","why","about","into","over","after","before","between","during","than","then","also","just","like","good","nice","great","ok","okay"]);
  const counts = new Map<string, number>();
  for (const t of texts) {
    const words = t.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !stop.has(w));
    // bigrams carry more signal ("waiting time", "staff behaviour")
    for (let i = 0; i < words.length; i++) {
      counts.set(words[i], (counts.get(words[i]) ?? 0) + 1);
      if (i + 1 < words.length) {
        const bi = `${words[i]} ${words[i + 1]}`;
        counts.set(bi, (counts.get(bi) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([phrase, count]) => ({ phrase, count }));
}

const router = Router();

const sendEmailSchema = z.object({
  businessId: z.string().min(1),
  toEmail: z.string().email(),
  customMessage: z.string().max(500).optional(),
  // The owner confirms the customer agreed to be contacted (TCPA / CAN-SPAM / CASL).
  consentConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirm the customer agreed to be contacted before sending." }),
  }),
});

const sendSmsSchema = z.object({
  businessId: z.string().min(1),
  toPhone: z.string().min(5).max(20),
  customMessage: z.string().max(300).optional(),
  consentConfirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirm the customer agreed to receive texts before sending." }),
  }),
});

/** Was a review request already sent to this recipient inside the cooldown? */
async function recentlyRequested(
  businessId: string,
  action: "review_request_email_sent" | "review_request_sms_sent",
  key: "toEmailNormalized" | "toE164",
  value: string,
): Promise<boolean> {
  const hit = await prisma.activityLog.findFirst({
    where: {
      businessId,
      action,
      createdAt: { gte: reviewRequestCooldownStart() },
      details: { path: [key], equals: value },
    },
    select: { id: true },
  });
  return Boolean(hit);
}

function cooldownMessage(channel: "email" | "text"): string {
  return `This customer already got a review request ${channel} in the last ${REVIEW_REQUEST_COOLDOWN_DAYS} days. Asking again too soon gets messages reported as spam.`;
}

function firstZodMessage(err: z.ZodError): string {
  return err.errors[0]?.message || "Invalid input";
}

router.post("/send-email", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = sendEmailSchema.parse(req.body);

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, userId: req.userId },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const toEmailNormalized = normalizeEmailAddress(data.toEmail);
    if (await recentlyRequested(business.id, "review_request_email_sent", "toEmailNormalized", toEmailNormalized)) {
      return res.status(429).json({ error: cooldownMessage("email"), code: "REVIEW_REQUEST_COOLDOWN" });
    }

    const owner = await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true } });

    const env = getEnv();
    const reviewUrl = `${env.FRONTEND_URL.split(",")[0].trim()}/r/${business.slug}?touchpoint=email`;
    const templateToUse = data.customMessage || business.emailTemplate || undefined;

    const result = await sendReviewRequestEmail({
      toEmail: data.toEmail,
      businessName: business.name,
      reviewUrl,
      customTemplate: templateToUse,
      businessLocation: business.location,
      replyTo: owner?.email ?? null,
    });

    if (!result.success) {
      return res.status(502).json({ error: result.error || "Failed to send email" });
    }

    await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        businessId: business.id,
        action: "review_request_email_sent",
        details: { toEmail: data.toEmail, toEmailNormalized, consentConfirmed: true },
      },
    });

    res.json({ success: true, message: `Review request sent to ${data.toEmail}` });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: firstZodMessage(err), details: err.errors });
    }
    console.error("Send email error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/send-sms", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = sendSmsSchema.parse(req.body);

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, userId: req.userId },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const defaultCountry = toCountryCode(business.country) ?? "IN";
    const phone = normalizePhoneNumber(data.toPhone, defaultCountry);
    if (!phone.isValid) {
      return res.status(400).json({ error: "Enter a valid mobile number with country code." });
    }
    if (await recentlyRequested(business.id, "review_request_sms_sent", "toE164", phone.e164)) {
      return res.status(429).json({ error: cooldownMessage("text"), code: "REVIEW_REQUEST_COOLDOWN" });
    }

    const env = getEnv();
    const reviewUrl = `${env.FRONTEND_URL.split(",")[0].trim()}/r/${business.slug}?touchpoint=sms`;

    let message: string;
    if (data.customMessage) {
      message = data.customMessage
        .replace(/\{\{business_name\}\}/g, business.name)
        .replace(/\{\{review_url\}\}/g, reviewUrl);
    } else if (business.smsTemplate) {
      message = business.smsTemplate
        .replace(/\{\{business_name\}\}/g, business.name)
        .replace(/\{\{review_url\}\}/g, reviewUrl);
    } else {
      message = `Share your feedback about ${business.name}: ${reviewUrl}`;
    }

    // Name the sender and add opt-out language everywhere except India
    // (CTIA/10DLC in the US, CASL in Canada, PECR in the UK, Spam Act in Australia).
    // India DLT messages must match a registered template, so they are sent unchanged.
    if (phone.country !== "IN") {
      message = buildReviewRequestSms({ body: message, businessName: business.name, nanpDestination: true });
    } else if (message.length > 300) {
      message = message.substring(0, 297) + "...";
    }

    const result = await sendSms(
      phone.e164,
      message,
      env.SMS_REVIEW_TEMPLATE_ID || undefined,
      defaultCountry
    );

    if (!result.success) {
      if (result.errorCode === TWILIO_OPTED_OUT_ERROR) {
        return res.status(409).json({
          error: "This customer replied STOP and has opted out of texts from this number. Use QR or email instead.",
          code: "RECIPIENT_OPTED_OUT",
        });
      }
      return res.status(502).json({ error: result.error || "Failed to send SMS" });
    }

    await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        businessId: business.id,
        action: "review_request_sms_sent",
        details: { toPhone: data.toPhone, toE164: phone.e164, messageId: result.messageId, consentConfirmed: true },
      },
    });

    res.json({ success: true, message: `Review request SMS sent to ${data.toPhone}` });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: firstZodMessage(err), details: err.errors });
    }
    console.error("Send SMS error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/whatsapp-report/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    const business = await prisma.business.findFirst({ where: { id: businessId, userId: req.userId } });
    if (!business) return res.status(404).json({ error: "Business not found" });

    const last = await prisma.activityLog.findFirst({
      where: { businessId, action: { in: ["whatsapp_report_saved", "whatsapp_report_sent", "whatsapp_report_test", "whatsapp_report_preview"] } },
      orderBy: { createdAt: "desc" },
    });
    const setup = await getOwnerReportSetup(businessId);
    res.json({
      preference: (last?.details as any)?.frequency ?? "none",
      ownerPhone: (last?.details as any)?.ownerPhone ?? null,
      deliveredVia: (last?.details as any)?.deliveredVia ?? null,
      updatedAt: last?.createdAt ?? null,
      whatsappConfigured: setup.configured,
      whatsappConnected: Boolean(setup.connection),
      ownerTemplateApproved: Boolean(setup.template),
      whatsappReason: !setup.connection
        ? "Connect the business's own WhatsApp number in WhatsApp automation."
        : !setup.template
          ? "Create an Owner report Utility template and wait for Meta approval."
          : null,
    });
  } catch (err) {
    console.error("WhatsApp report status error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/whatsapp-report", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = whatsappReportSchema.parse(req.body);

    const business = await prisma.business.findFirst({
      where: { id: data.businessId, userId: req.userId },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    let ownerPhoneE164: string | null = null;
    if (data.ownerPhone) {
      const defaultCountry = toCountryCode(business.country) ?? "IN";
      const norm = normalizePhoneNumber(data.ownerPhone, defaultCountry);
      if (!norm.isValid) {
        return res.status(400).json({ error: "Invalid owner WhatsApp number. Please enter a valid mobile number." });
      }
      ownerPhoneE164 = norm.digits;
    }

    const days = data.frequency === "weekly" ? 7 : data.frequency === "monthly" ? 30 : 7;
    const since = new Date(Date.now() - days * 86400000);

    const [recentFeedback, reviewClicks, prevFeedback, openTasks, escalatedTasks] = await Promise.all([
      prisma.feedback.findMany({ where: { businessId: business.id, createdAt: { gte: since } }, orderBy: { createdAt: "desc" } }),
      prisma.reviewClick.count({ where: { businessId: business.id, createdAt: { gte: since } } }),
      prisma.feedback.findMany({ where: { businessId: business.id, createdAt: { gte: new Date(since.getTime() - days * 86400000), lt: since } } }),
      prisma.reviewTask.count({
        where: { businessId: business.id, status: { in: ["pending", "in_progress", "overdue", "escalated"] } },
      }),
      prisma.reviewTask.count({ where: { businessId: business.id, status: "escalated" } }),
    ]);

    const totalFeedback = recentFeedback.length;
    const avgRating = totalFeedback > 0
      ? Number((recentFeedback.reduce((s, f) => s + f.rating, 0) / totalFeedback).toFixed(1))
      : null;
    const prevAvg = prevFeedback.length > 0 ? prevFeedback.reduce((s, f) => s + f.rating, 0) / prevFeedback.length : null;
    const ratingDelta = avgRating != null && prevAvg != null ? Number((avgRating - prevAvg).toFixed(1)) : null;
    const velocityPerMonth = Number(((totalFeedback / days) * 30).toFixed(1));
    const conversion = totalFeedback > 0 ? Number(((reviewClicks / totalFeedback) * 100).toFixed(1)) : 0;
    const dist = [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: recentFeedback.filter((f) => f.rating === r).length }));
    const unresolved = recentFeedback.filter((f) => f.rating <= 2).length;
    const touchpointMap = new Map<string, number>();
    for (const feedback of recentFeedback) {
      const key = feedback.touchpoint || "unattributed";
      touchpointMap.set(key, (touchpointMap.get(key) || 0) + 1);
    }
    const topTouchpoints = Array.from(touchpointMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([touchpoint, count]) => `${touchpoint} ×${count}`);
    const praises = topKeywords(recentFeedback.filter((f) => f.rating >= 4).map((f) => `${f.liked ?? ""} ${f.improvement ?? ""}`.trim()).filter(Boolean), 3);
    const complaints = topKeywords(recentFeedback.filter((f) => f.rating <= 3).map((f) => `${f.improvement ?? ""} ${f.liked ?? ""}`.trim()).filter(Boolean), 3);

    const lines = [
      `*${business.name} — ${data.frequency === "weekly" ? "Weekly" : data.frequency === "monthly" ? "Monthly" : "Reputation"} Pulse (last ${days}d)*`,
      `Feedback: ${totalFeedback} · Velocity: ~${velocityPerMonth}/mo`,
      `Avg rating: ${avgRating ?? "—"}${ratingDelta != null ? ` (${ratingDelta >= 0 ? "+" : ""}${ratingDelta} vs prior)` : ""}`,
      `Google-post taps: ${reviewClicks} (${conversion}% of feedback)`,
      `Rating split: ${dist.map((d) => `${d.rating}★:${d.count}`).join(" ")}`,
      topTouchpoints.length ? `Top touchpoints: ${topTouchpoints.join(", ")}` : null,
      `Open issues: ${openTasks}${escalatedTasks > 0 ? ` · ${escalatedTasks} escalated` : ""}`,
      praises.length ? `Top praise: ${praises.map((p) => `${p.phrase} (×${p.count})`).join(", ")}` : `Top praise: —`,
      complaints.length ? `Top issue: ${complaints.map((p) => `${p.phrase} (×${p.count})`).join(", ")}` : `Top issue: —`,
      unresolved > 0 ? `Action: ${unresolved} low-rating (1–2★) feedback needs follow-up` : `Action: no unresolved low ratings. Keep the QR visible at billing/checkout.`,
    ].filter((line): line is string => Boolean(line));
    if (data.test) lines.push(`(Preview — not an auto-delivery)`);
    const report = lines.join("\n");

    const setup = await getOwnerReportSetup(business.id);
    const whatsappConfigured = setup.configured;

    let deliveredVia: "whatsapp" | "preview" = "preview";
    let delivery: { success: boolean; messageId?: string; error?: string } = {
      success: false,
      error: setup.configured
        ? "Preview only"
        : "Connect a WhatsApp number and get an Owner report template approved to deliver this report.",
    };

    // Only a Meta-approved Utility template can deliver a business-initiated
    // report. Free-form text is never sent outside a 24-hour service window.
    if (data.test && ownerPhoneE164 && setup.connection && setup.template) {
      if (data.ownerConsent !== true) {
        delivery = {
          success: false,
          error: "Confirm owner opt-in before sending this report on WhatsApp.",
        };
      } else if (setup.template.parameterCount < 1) {
        delivery = {
          success: false,
          error:
            "The Owner report template must have one body variable ({{1}}) for the report text.",
        };
      } else {
        try {
          const contact = await upsertContactWithConsent({
            businessId: business.id,
            phone: ownerPhoneE164,
            name: "Owner",
            source: "owner_settings",
            note: "Owner opted in to receive reputation reports on WhatsApp",
            consentConfirmed: true,
          });
          const variables = Array.from({ length: setup.template.parameterCount }, (_, index) =>
            index === 0 ? report.slice(0, 900) : "—",
          );
          const headerVariables =
            setup.template.headerParameterCount > 0 ? [business.name] : [];
          const message = await sendTemplateToContact({
            businessId: business.id,
            contactId: contact.id,
            templateId: setup.template.id,
            variables,
            headerVariables,
          });
          deliveredVia = "whatsapp";
          delivery = { success: true, messageId: message.metaMessageId || undefined };
        } catch (err: any) {
          delivery = { success: false, error: err?.message || "WhatsApp send failed" };
        }
      }
    }

    await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        businessId: business.id,
        action: data.test ? (deliveredVia === "whatsapp" ? "whatsapp_report_test" : "whatsapp_report_preview") : "whatsapp_report_saved",
        // The owner's own number is stored so the settings form can show it
        // again on reload (it is the same number already kept on their contact
        // record). It is never exposed on a public route.
        details: { frequency: data.frequency, days, totalFeedback, avgRating, velocityPerMonth, conversion, unresolved, ownerPhone: ownerPhoneE164, deliveredVia, messageId: delivery.messageId ?? null },
      },
    });

    res.json({
      success: true,
      report,
      metrics: { totalFeedback, avgRating, ratingDelta, velocityPerMonth, reviewClicks, conversion, dist, unresolved, praises, complaints, openTasks, escalatedTasks, touchpoints: Object.fromEntries(touchpointMap) },
      whatsappConfigured,
      deliveredVia,
      message:
        deliveredVia === "whatsapp"
          ? "Test report delivered to WhatsApp."
          : data.test
            ? `Preview generated. ${delivery.error || "WhatsApp delivery did not run."}`
            : `Report preference saved (${data.frequency}). Automatic WhatsApp delivery is not enabled in this release; use Send preview.`,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("WhatsApp report error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
