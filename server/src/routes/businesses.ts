import { Router, Response } from "express";
import { z } from "zod";
import { Industry } from "@prisma/client";
import { prisma } from "../config/database";
import { authRequired, AuthRequest } from "../middleware/auth";
import { syncPlacesApiReviews } from "../services/google-business-api";
import { loadEntitledSubscription } from "../services/subscriptions";
import {
  sanitizeCustomReviewTopics,
  sanitizeEnabledCategories,
} from "../utils/review-options";
import { BILLING_CURRENCIES, COUNTRY_CODES, billingCurrency, inferCountryFromLocation, toCountryCode, type BillingCurrency, type CountryCode } from "../utils/regions";
import { businessAccessWhere, ownerOnlyFieldsIn, resolveRole } from "../utils/business-access";

const router = Router();

async function getEffectiveBusinessLimit(userId: string, client: any = prisma): Promise<number> {
  // Only a subscription that actually grants entitlements may raise the limit.
  // The old fallback to "any subscription" let a cancelled/halted Pro plan
  // keep its business limit forever (and a `created` row granted it before
  // payment). Expired cycle-end cancellations are reconciled by the helper.
  const sub = await loadEntitledSubscription(userId, { client });

  if (sub?.businessLimit) return sub.businessLimit;

  const freePlan = await client.subscriptionPlan.findUnique({ where: { slug: "free" } });
  return freePlan?.businessLimit ?? 1;
}

const createBusinessSchema = z.object({
  name: z.string().min(1).max(200),
  industry: z.nativeEnum(Industry),
  googleReviewUrl: z.string().url().optional().or(z.literal("")),
  googlePlaceId: z.string().max(200).optional().or(z.literal("")),
  location: z.string().max(500).optional().or(z.literal("")),
  country: z.enum(COUNTRY_CODES).optional(),
  currency: z.enum(BILLING_CURRENCIES).optional(),
  phoneNumber: z.string().max(20).optional().or(z.literal("")),
  website: z.string().url().optional().or(z.literal("")),
  promptTopics: z.array(z.string().max(80)).max(30).optional(),
  enabledCategories: z.array(z.string().max(50)).max(30).optional(),
  customReviewTopics: z.array(z.string().max(80)).max(20).optional(),
});

const updateBusinessSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  industry: z.nativeEnum(Industry).optional(),
  googleReviewUrl: z.string().url().optional().or(z.literal("")),
  googlePlaceId: z.string().max(200).optional().or(z.literal("")),
  location: z.string().max(500).optional().or(z.literal("")),
  country: z.enum(COUNTRY_CODES).optional(),
  currency: z.enum(BILLING_CURRENCIES).optional(),
  phoneNumber: z.string().max(20).optional().or(z.literal("")),
  website: z.string().url().optional().or(z.literal("")),
  promptTopics: z.array(z.string().max(80)).max(30).optional(),
  enabledCategories: z.array(z.string().max(50)).max(30).optional(),
  customReviewTopics: z.array(z.string().max(80)).max(20).optional(),
  emailTemplate: z.string().max(500).optional().or(z.literal("")),
  smsTemplate: z.string().max(300).optional().or(z.literal("")),
  notificationEmail: z.string().email().max(200).optional().or(z.literal("")),
  // Branding
  logoUrl: z.string().url().optional().or(z.literal("")),
  primaryColor: z.string().max(7).optional().or(z.literal("")),
  backgroundColor: z.string().max(7).optional().or(z.literal("")),
  splashTagline: z.string().max(200).optional().or(z.literal("")),
  showPoweredBy: z.boolean().optional(),
});

export function inferCountryAndCurrency(
  location?: string | null,
  requestedCountry?: string | null,
): { country: CountryCode; currency: BillingCurrency } {
  // An explicit, supported country wins; otherwise read it from the address.
  // Unknown addresses keep the historical India default.
  const country = toCountryCode(requestedCountry) ?? inferCountryFromLocation(location) ?? "IN";
  return { country, currency: billingCurrency(country) };
}

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}

/**
 * Extracts a direct image URL from wrapper URLs (Google imgres, etc.)
 */
function extractImageUrl(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    // Google imgres: https://www.google.com/imgres?imgurl=ENCODED_URL
    if (parsed.hostname.includes("google.") && parsed.pathname.includes("/imgres")) {
      const imgurl = parsed.searchParams.get("imgurl");
      if (imgurl) return decodeURIComponent(imgurl);
    }
    // Google image search: tbm=isch
    if (parsed.hostname.includes("google.") && parsed.searchParams.get("tbm") === "isch") {
      const imgurl = parsed.searchParams.get("imgurl");
      if (imgurl) return decodeURIComponent(imgurl);
    }
    return url;
  } catch {
    return url;
  }
}

router.get("/", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    // Owned locations plus the ones this user was invited to as staff. Each
    // row carries the caller's role so the dashboard can hide owner-only UI.
    const rows = await prisma.business.findMany({
      where: businessAccessWhere(req.userId, "viewer"),
      include: {
        _count: {
          select: { feedback: true, qrCodes: true, reviewClicks: true },
        },
        members: { where: { userId: req.userId }, select: { userId: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const businesses = rows.map(({ members, ...b }) => ({ ...b, role: resolveRole(req.userId, { userId: b.userId, members }) }));
    res.json({ businesses });
  } catch (err) {
    console.error("Get businesses error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/check-duplicate", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const { placeId, name, location } = req.query as { placeId?: string; name?: string; location?: string };
    if (!placeId && !name) {
      return res.status(400).json({ error: "placeId or name required" });
    }
    const matches: any[] = [];
    if (placeId) {
      const byPlace = await prisma.business.findFirst({
        where: { googlePlaceId: placeId },
        select: { id: true, name: true, slug: true, location: true, googlePlaceId: true, userId: true, createdAt: true },
      });
      if (byPlace) {
        matches.push({
          business: byPlace,
          matchType: "exact_placeid",
          confidence: 100,
          isOwnBusiness: byPlace.userId === req.userId,
        });
      }
    }
    // Fuzzy name+location check only if no exact placeId match found
    if (matches.length === 0 && name && name.length > 2) {
      const candidates = await prisma.business.findMany({
        where: {
          OR: [
            { name: { contains: name, mode: "insensitive" as const } },
            ...(location && location.length > 2 ? [{ location: { contains: location, mode: "insensitive" as const } }] : []),
          ],
        },
        select: { id: true, name: true, slug: true, location: true, googlePlaceId: true, userId: true, createdAt: true },
        take: 5,
      });
      for (const c of candidates) {
        const nameScore = c.name.toLowerCase() === name.toLowerCase() ? 100 : c.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(c.name.toLowerCase()) ? 80 : 0;
        if (nameScore >= 80) {
          // location must also partially match if provided
          if (location && c.location) {
            const locMatch = c.location.toLowerCase().includes(location.toLowerCase()) || location.toLowerCase().includes(c.location.toLowerCase());
            if (!locMatch) continue;
          }
          matches.push({ business: c, matchType: "fuzzy_name_address", confidence: nameScore, isOwnBusiness: c.userId === req.userId });
        }
      }
    }
    res.json({ matches });
  } catch (err) {
    console.error("Check duplicate error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id/export", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.id as string;
    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "owner") },
    });
    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const [feedback, reviewTasks, qrCodes, reviewClicks, reviewDrafts, generatedReplies, googleReviews] =
      await Promise.all([
        prisma.feedback.findMany({ where: { businessId }, orderBy: { createdAt: "asc" } }),
        prisma.reviewTask.findMany({ where: { businessId }, orderBy: { createdAt: "asc" } }),
        prisma.qrCode.findMany({ where: { businessId }, orderBy: { createdAt: "asc" } }),
        prisma.reviewClick.findMany({ where: { businessId }, orderBy: { createdAt: "asc" } }),
        prisma.reviewDraft.findMany({ where: { businessId }, orderBy: { createdAt: "asc" } }),
        prisma.generatedReply.findMany({ where: { businessId }, orderBy: { createdAt: "asc" } }),
        prisma.googleReview.findMany({ where: { businessId }, orderBy: { createTime: "asc" } }),
      ]);

    // Deliberately excludes encrypted Google OAuth tokens, sessions, payment
    // credentials and internal AI logs. This is the owner's guest-experience
    // record, not a credential dump.
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      business,
      counts: {
        feedback: feedback.length,
        reviewTasks: reviewTasks.length,
        qrCodes: qrCodes.length,
        reviewClicks: reviewClicks.length,
        reviewDrafts: reviewDrafts.length,
        generatedReplies: generatedReplies.length,
        googleReviews: googleReviews.length,
      },
      feedback,
      reviewTasks,
      qrCodes,
      reviewClicks,
      reviewDrafts,
      generatedReplies,
      googleReviews,
    };

    const date = new Date().toISOString().slice(0, 10);
    const filename = `beyondvyu-${business.slug || business.id}-${date}.json`;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error("Export business data error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/:id", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.id as string;
    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "viewer") },
      include: {
        _count: {
          select: { feedback: true, qrCodes: true, reviewClicks: true },
        },
        members: { where: { userId: req.userId }, select: { userId: true, role: true } },
      },
    });

    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const { members, ...rest } = business;
    res.json({ business: { ...rest, role: resolveRole(req.userId, { userId: business.userId, members }) } });
  } catch (err) {
    console.error("Get business error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const data = createBusinessSchema.parse(req.body);

    const result = await prisma.$transaction(async (tx) => {
      const limit = await getEffectiveBusinessLimit(req.userId!, tx);

      const count = await tx.business.count({
        where: { userId: req.userId },
      });
      if (count >= limit) {
        throw Object.assign(
          new Error(`Your plan covers ${limit} business${limit === 1 ? "" : "es"}. Upgrade to add more.`),
          { statusCode: 403, code: "BUSINESS_LIMIT_REACHED", limit, current: count }
        );
      }

      // ── Duplicate PlaceID detection (global) — justice for original owner ──
      // Google allows only ONE verified GBP per PlaceID. First claimant wins.
      if (data.googlePlaceId) {
        const placeOwner = await tx.business.findFirst({
          where: { googlePlaceId: data.googlePlaceId },
          select: { id: true, userId: true, name: true, slug: true, googlePlaceId: true },
        });
        if (placeOwner) {
          if (placeOwner.userId === req.userId) {
            throw Object.assign(
              new Error(`You already have a business "${placeOwner.name}" for this Google location. Use that business instead of creating a duplicate.`),
              { statusCode: 409, code: "PLACEID_ALREADY_OWNED_BY_YOU", conflictingBusiness: placeOwner }
            );
          } else {
            throw Object.assign(
              new Error(`This Google location is already registered by another account. If you own this business on Google, connect your Google Business Profile to request ownership.`),
              { statusCode: 409, code: "PLACEID_ALREADY_CLAIMED", conflictingBusinessId: placeOwner.id }
            );
          }
        }
        // Also check googleReviewUrl-derived PlaceID for cross-field dupes
        if (data.googleReviewUrl) {
          try {
            const urlPid = new URL(data.googleReviewUrl).searchParams.get("placeid") || new URL(data.googleReviewUrl).searchParams.get("place_id");
            if (urlPid && urlPid !== data.googlePlaceId) {
              const urlOwner = await tx.business.findFirst({
                where: { googlePlaceId: urlPid },
                select: { id: true, userId: true, name: true },
              });
              if (urlOwner) {
                throw Object.assign(
                  new Error(`The Place ID in your Google Review URL is already registered. Please correct the URL or request ownership.`),
                  { statusCode: 409, code: "PLACEID_URL_CONFLICT", conflictingBusiness: urlOwner }
                );
              }
            }
          } catch {}
        }
      }

      let slug = generateSlug(data.name);

      const existing = await tx.business.findUnique({ where: { slug } });
      if (existing) {
        slug = `${slug}-${Date.now().toString(36)}`;
      }

      const { country, currency } = inferCountryAndCurrency(data.location, data.country);

      const business = await tx.business.create({
        data: {
          userId: req.userId!,
          name: data.name,
          slug,
          industry: data.industry,
          country,
          currency,
          googleReviewUrl: data.googleReviewUrl || null,
          googlePlaceId: data.googlePlaceId || null,
          location: data.location || null,
          phoneNumber: data.phoneNumber || null,
          website: data.website || null,
          promptTopics: data.promptTopics || [],
          enabledCategories: sanitizeEnabledCategories(data.industry, data.enabledCategories),
          customReviewTopics: sanitizeCustomReviewTopics(data.customReviewTopics),
        },
      });

      await tx.activityLog.create({
        data: {
          userId: req.userId!,
          businessId: business.id,
          action: "business_created",
          details: { name: business.name },
        },
      });

      return business;
    });

    // Auto-sync public reviews via Places API (fire-and-forget) so Review Gap
    // has last-review + synced count immediately after signup. No GBP approval needed.
    if (result.googlePlaceId) {
      syncPlacesApiReviews(result.id).catch((e) => console.warn("Auto Places sync failed:", (e as Error).message));
    }

    res.status(201).json({ business: result });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    if ((err as any).statusCode === 403 || (err as any).statusCode === 409) {
      return res.status((err as any).statusCode).json({
        error: (err as any).message,
        code: (err as any).code,
        limit: (err as any).limit,
        current: (err as any).current,
        conflictingBusiness: (err as any).conflictingBusiness,
        conflictingBusinessId: (err as any).conflictingBusinessId,
      });
    }
    console.error("Create business error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/:id", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.id as string;
    const data = updateBusinessSchema.parse(req.body);

    // Convert empty strings to null for clean DB values
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      let v = value === "" ? null : value;
      // Extract direct image URL from wrapper URLs (Google imgres, etc.)
      if (key === "logoUrl" && typeof v === "string") {
        v = extractImageUrl(v);
      }
      cleaned[key] = v;
    }

    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "manager") },
    });

    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    // Managers may tune the review form, templates and branding, but not
    // repoint the listing, country, contact details or owner alerts.
    if (business.userId !== req.userId) {
      const blocked = ownerOnlyFieldsIn(cleaned, business as unknown as Record<string, unknown>);
      if (blocked.length > 0) {
        return res.status(403).json({
          error: "Only the location owner can change these settings.",
          code: "OWNER_ONLY_FIELDS",
          fields: blocked,
        });
      }
    }

    // Review-option config is industry-scoped: drop IDs from another industry,
    // and reset to defaults when the owner changes the industry elsewhere.
    if (data.enabledCategories !== undefined) {
      cleaned.enabledCategories = sanitizeEnabledCategories(
        data.industry ?? business.industry,
        data.enabledCategories,
      );
    } else if (data.industry !== undefined && data.industry !== business.industry) {
      cleaned.enabledCategories = [];
    }
    if (data.customReviewTopics !== undefined) {
      cleaned.customReviewTopics = sanitizeCustomReviewTopics(data.customReviewTopics);
    }

    // ── Guard: prevent updating googlePlaceId to one already owned by another business ──
    if (cleaned.googlePlaceId) {
      const owner = await prisma.business.findFirst({
        where: { googlePlaceId: cleaned.googlePlaceId, id: { not: businessId } },
        select: { id: true, userId: true, name: true },
      });
      if (owner) {
        if (owner.userId === req.userId) {
          return res.status(409).json({ error: `You already have a business "${owner.name}" for this Google location.`, code: "PLACEID_ALREADY_OWNED_BY_YOU", conflictingBusiness: owner });
        } else {
          return res.status(409).json({ error: `This Google location is already registered by another account.`, code: "PLACEID_ALREADY_CLAIMED", conflictingBusinessId: owner.id });
        }
      }
    }

    if (cleaned.location !== undefined || (data as any).country !== undefined) {
      const { country, currency } = inferCountryAndCurrency(cleaned.location ?? business.location, (data as any).country ?? (business as any).country);
      cleaned.country = country;
      cleaned.currency = currency;
    }

    const updated = await prisma.business.update({
      where: { id: businessId },
      data: cleaned,
    });

    await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        businessId: updated.id,
        action: "business_updated",
        details: { changes: Object.keys(data) },
      },
    });

    res.json({ business: updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Invalid input", details: err.errors });
    }
    console.error("Update business error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/:id", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.id as string;
    const business = await prisma.business.findFirst({
      where: { id: businessId, ...businessAccessWhere(req.userId, "owner") },
    });

    if (!business) {
      return res.status(404).json({ error: "Business not found" });
    }

    const count = await prisma.business.count({ where: { userId: req.userId } });
    if (count <= 1) {
      return res.status(400).json({ error: "Cannot delete your last business. You must have at least one business." });
    }

    await prisma.$transaction([
      prisma.reviewDraft.deleteMany({ where: { businessId } }),
      prisma.feedback.deleteMany({ where: { businessId } }),
      prisma.qrCode.deleteMany({ where: { businessId } }),
      prisma.reviewClick.deleteMany({ where: { businessId } }),
      prisma.generatedReply.deleteMany({ where: { businessId } }),
      prisma.googleReview.deleteMany({ where: { businessId } }),
      prisma.reviewTask.deleteMany({ where: { businessId } }),
      prisma.instagramMention.deleteMany({ where: { businessId } }),
      prisma.crossPlatformMessage.deleteMany({ where: { businessId } }),
      prisma.whatsAppTemplate.deleteMany({ where: { businessId } }),
      prisma.whatsAppFlow.deleteMany({ where: { businessId } }),
      prisma.whatsAppFlowResponse.deleteMany({ where: { businessId } }),
      prisma.activityLog.deleteMany({ where: { businessId } }),
      prisma.aiRequestLog.deleteMany({ where: { businessId } }),
      prisma.googleAccount.deleteMany({ where: { businessId } }),
      prisma.business.delete({ where: { id: businessId } }),
    ]);

    res.json({ success: true });
  } catch (err) {
    console.error("Delete business error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
