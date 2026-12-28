/**
 * Team access per location: invite staff as manager or viewer, change roles,
 * remove people, accept invites. Only the location owner manages its team.
 * Seats come from the owner's plan (SubscriptionPlan.teamSeats, owner
 * included) and are counted per person across all of the owner's locations.
 */
import { Router, Response } from "express";
import crypto from "crypto";
import { z } from "zod";
import { BusinessMemberRole } from "@prisma/client";
import { prisma } from "../config/database";
import { getEnv } from "../config/env";
import { authRequired, authOptional, AuthRequest } from "../middleware/auth";
import { authLimiter } from "../middleware/rate-limit";
import { loadEntitledSubscription } from "../services/subscriptions";
import { sendTeamInviteEmail } from "../services/email";
import { MEMBER_ROLE_TO_ROLE, businessAccessWhere, seatsAvailable } from "../utils/business-access";

const router = Router();

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const roleSchema = z.enum(["manager", "viewer"]);
const toMemberRole = (r: "manager" | "viewer"): BusinessMemberRole => (r === "manager" ? "MANAGER" : "VIEWER");

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const normEmail = (e: string) => e.trim().toLowerCase();

function frontendUrl(): string {
  return getEnv().FRONTEND_URL.split(",")[0].trim() || "http://localhost:3000";
}

async function ownedBusiness(businessId: string, userId: string | undefined) {
  return prisma.business.findFirst({
    where: { id: businessId, ...businessAccessWhere(userId, "owner") },
    select: { id: true, name: true, userId: true },
  });
}

async function teamSeatsFor(ownerId: string): Promise<number> {
  const sub: any = await loadEntitledSubscription(ownerId, { include: { plan: true } });
  if (sub?.plan?.teamSeats) return sub.plan.teamSeats;
  const free = await prisma.subscriptionPlan.findUnique({ where: { slug: "free" }, select: { teamSeats: true } });
  return free?.teamSeats ?? 1;
}

/** Distinct people (by email) holding or invited to a seat on any of the owner's locations. */
async function seatHolders(ownerId: string): Promise<Set<string>> {
  const now = new Date();
  const [members, invites] = await Promise.all([
    prisma.businessMember.findMany({
      where: { business: { userId: ownerId } },
      select: { user: { select: { email: true } } },
    }),
    prisma.businessInvite.findMany({
      where: { business: { userId: ownerId }, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      select: { email: true },
    }),
  ]);
  const set = new Set<string>();
  for (const m of members) set.add(normEmail(m.user.email));
  for (const i of invites) set.add(normEmail(i.email));
  return set;
}

async function logActivity(userId: string, businessId: string, action: string, details: Record<string, unknown>) {
  await prisma.activityLog
    .create({ data: { userId, businessId, action, details: details as any } })
    .catch(() => undefined);
}

// ── Owner: list team ────────────────────────────────────────────────────────
router.get("/:businessId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const business = await ownedBusiness(req.params.businessId as string, req.userId);
    if (!business) return res.status(404).json({ error: "Business not found" });

    const [owner, members, invites, seats, holders] = await Promise.all([
      prisma.user.findUnique({ where: { id: business.userId }, select: { id: true, email: true, name: true } }),
      prisma.businessMember.findMany({
        where: { businessId: business.id },
        include: { user: { select: { id: true, email: true, name: true } } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.businessInvite.findMany({
        where: { businessId: business.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      teamSeatsFor(business.userId),
      seatHolders(business.userId),
    ]);

    res.json({
      business: { id: business.id, name: business.name },
      owner,
      members: members.map((m) => ({
        id: m.id,
        role: MEMBER_ROLE_TO_ROLE[m.role],
        user: m.user,
        createdAt: m.createdAt,
      })),
      invites: invites.map((i) => ({ ...i, role: MEMBER_ROLE_TO_ROLE[i.role] })),
      seats: { total: seats, used: holders.size + 1, available: seatsAvailable(seats, holders.size) },
    });
  } catch (err) {
    console.error("Team list error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Owner: invite ───────────────────────────────────────────────────────────
const inviteSchema = z.object({ email: z.string().email().max(200), role: roleSchema });

router.post("/:businessId/invites", authRequired, authLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const { email: rawEmail, role } = inviteSchema.parse(req.body);
    const email = normEmail(rawEmail);
    const business = await ownedBusiness(req.params.businessId as string, req.userId);
    if (!business) return res.status(404).json({ error: "Business not found" });

    const owner = await prisma.user.findUnique({ where: { id: business.userId }, select: { email: true, name: true } });
    if (owner && normEmail(owner.email) === email) {
      return res.status(400).json({ error: "You already own this location.", code: "INVITE_SELF" });
    }

    const existingMember = await prisma.businessMember.findFirst({
      where: { businessId: business.id, user: { email: { equals: email, mode: "insensitive" } } },
      select: { id: true },
    });
    if (existingMember) {
      return res.status(409).json({ error: "This person already has access. Change their role instead.", code: "ALREADY_MEMBER" });
    }

    const [seats, holders] = await Promise.all([teamSeatsFor(business.userId), seatHolders(business.userId)]);
    if (!holders.has(email) && seatsAvailable(seats, holders.size) <= 0) {
      return res.status(403).json({
        error: `Your plan includes ${seats} team seat${seats === 1 ? "" : "s"} (you included). Upgrade to invite more people.`,
        code: "TEAM_SEATS_FULL",
        seats,
      });
    }

    // One live invite per email per location: a re-invite replaces the old link.
    await prisma.businessInvite.updateMany({
      where: { businessId: business.id, email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const token = crypto.randomBytes(32).toString("base64url");
    const invite = await prisma.businessInvite.create({
      data: {
        businessId: business.id,
        email,
        role: toMemberRole(role),
        tokenHash: hashToken(token),
        invitedById: req.userId!,
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    });

    // Fragment, not query: the token never reaches server/CDN logs or Referer.
    const acceptUrl = `${frontendUrl()}/team/accept#token=${encodeURIComponent(token)}`;
    const mail = await sendTeamInviteEmail({
      toEmail: email,
      businessName: business.name,
      role,
      inviterName: owner?.name ?? null,
      acceptUrl,
    });

    await logActivity(req.userId!, business.id, "team_invite_sent", { email, role, emailed: mail.success });

    // The owner may copy the link if email delivery is not configured. It is
    // only usable by someone signed in with the invited address.
    res.status(201).json({
      invite: { ...invite, role: MEMBER_ROLE_TO_ROLE[invite.role] },
      emailed: mail.success,
      acceptUrl,
    });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid input", details: err.errors });
    console.error("Team invite error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Owner: revoke invite ────────────────────────────────────────────────────
router.delete("/:businessId/invites/:inviteId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const business = await ownedBusiness(req.params.businessId as string, req.userId);
    if (!business) return res.status(404).json({ error: "Business not found" });
    const out = await prisma.businessInvite.updateMany({
      where: { id: req.params.inviteId as string, businessId: business.id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (out.count === 0) return res.status(404).json({ error: "Invite not found" });
    await logActivity(req.userId!, business.id, "team_invite_revoked", { inviteId: req.params.inviteId });
    res.json({ ok: true });
  } catch (err) {
    console.error("Team revoke error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Owner: change role ──────────────────────────────────────────────────────
router.patch("/:businessId/members/:memberId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const { role } = z.object({ role: roleSchema }).parse(req.body);
    const business = await ownedBusiness(req.params.businessId as string, req.userId);
    if (!business) return res.status(404).json({ error: "Business not found" });
    const out = await prisma.businessMember.updateMany({
      where: { id: req.params.memberId as string, businessId: business.id },
      data: { role: toMemberRole(role) },
    });
    if (out.count === 0) return res.status(404).json({ error: "Member not found" });
    await logActivity(req.userId!, business.id, "team_role_changed", { memberId: req.params.memberId, role });
    res.json({ ok: true, role });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid input", details: err.errors });
    console.error("Team role error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Owner removes a member, or a member leaves ──────────────────────────────
router.delete("/:businessId/members/:memberId", authRequired, async (req: AuthRequest, res: Response) => {
  try {
    const businessId = req.params.businessId as string;
    const member = await prisma.businessMember.findFirst({
      where: { id: req.params.memberId as string, businessId },
      include: { business: { select: { userId: true } } },
    });
    const isOwner = member?.business.userId === req.userId;
    const isSelf = member?.userId === req.userId;
    if (!member || (!isOwner && !isSelf)) return res.status(404).json({ error: "Member not found" });

    await prisma.businessMember.delete({ where: { id: member.id } });
    await logActivity(req.userId!, businessId, isSelf ? "team_member_left" : "team_member_removed", {
      memberUserId: member.userId,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error("Team remove error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Invite preview (before sign-in) and accept ──────────────────────────────
async function liveInvite(token: string) {
  const invite = await prisma.businessInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { business: { select: { id: true, name: true, userId: true } } },
  });
  if (!invite) return { invite: null, status: "invalid" as const };
  if (invite.acceptedAt) return { invite, status: "accepted" as const };
  if (invite.revokedAt) return { invite, status: "revoked" as const };
  if (invite.expiresAt.getTime() <= Date.now()) return { invite, status: "expired" as const };
  return { invite, status: "pending" as const };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 2)}${"*".repeat(Math.max(1, local.length - 2))}@${domain}`;
}

const tokenSchema = z.string().min(20).max(200);

router.get("/invites/preview", authOptional, authLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const token = tokenSchema.parse(req.query.token);
    const { invite, status } = await liveInvite(token);
    if (!invite) return res.status(404).json({ status });
    res.json({
      status,
      businessName: invite.business.name,
      role: MEMBER_ROLE_TO_ROLE[invite.role],
      email: maskEmail(invite.email),
    });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ status: "invalid" });
    console.error("Invite preview error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/invites/accept", authRequired, authLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const token = tokenSchema.parse(req.body?.token);
    const { invite, status } = await liveInvite(token);
    if (!invite || status !== "pending") {
      return res.status(410).json({ error: "This invite is no longer valid. Ask the owner to send a new one.", code: `INVITE_${status.toUpperCase()}` });
    }

    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { id: true, email: true } });
    if (!user) return res.status(401).json({ error: "Authentication required" });
    // A forwarded link must not grant access to someone else.
    if (normEmail(user.email) !== normEmail(invite.email)) {
      return res.status(403).json({
        error: `This invite was sent to ${maskEmail(invite.email)}. Sign in with that email to accept it.`,
        code: "INVITE_EMAIL_MISMATCH",
      });
    }
    if (invite.business.userId === user.id) {
      return res.status(400).json({ error: "You already own this location.", code: "INVITE_SELF" });
    }

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.businessInvite.updateMany({
        where: { id: invite.id, acceptedAt: null, revokedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count === 0) throw new Error("INVITE_RACE");
      await tx.businessMember.upsert({
        where: { businessId_userId: { businessId: invite.businessId, userId: user.id } },
        create: { businessId: invite.businessId, userId: user.id, role: invite.role, invitedById: invite.invitedById },
        update: { role: invite.role },
      });
    });

    await logActivity(user.id, invite.businessId, "team_invite_accepted", { role: MEMBER_ROLE_TO_ROLE[invite.role] });
    res.json({ ok: true, business: { id: invite.business.id, name: invite.business.name }, role: MEMBER_ROLE_TO_ROLE[invite.role] });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "Invalid input" });
    if (err instanceof Error && err.message === "INVITE_RACE") {
      return res.status(410).json({ error: "This invite is no longer valid.", code: "INVITE_ACCEPTED" });
    }
    console.error("Invite accept error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
