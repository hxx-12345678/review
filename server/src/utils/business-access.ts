/**
 * Location-level team access.
 *
 * Every business has exactly one owner (Business.userId). Other people get
 * access to a single location through a BusinessMember row:
 *
 *   owner   – everything, including billing, deleting the location, Google /
 *             WhatsApp / SMS connections, data export and managing the team.
 *   manager – runs the location day to day: feedback, tasks, replies, review
 *             requests and the review-form settings. No billing, no team,
 *             no connections, no deletion.
 *   viewer  – read-only dashboards, feedback, reviews and reports.
 *
 * Routes never compare userIds by hand any more: they spread
 * `businessAccessWhere(req.userId, "<min role>")` into the Prisma `where` of
 * the business lookup, so a member of location A can never reach location B.
 */
import { BusinessMemberRole } from "@prisma/client";

export type BusinessRole = "owner" | "manager" | "viewer";

const RANK: Record<BusinessRole, number> = { viewer: 1, manager: 2, owner: 3 };

export const MEMBER_ROLE_TO_ROLE: Record<BusinessMemberRole, BusinessRole> = {
  MANAGER: "manager",
  VIEWER: "viewer",
};

export function roleAtLeast(role: BusinessRole | null | undefined, min: BusinessRole): boolean {
  if (!role) return false;
  return RANK[role] >= RANK[min];
}

/** Member roles (never the owner) that satisfy `min`. */
export function memberRolesFor(min: BusinessRole): BusinessMemberRole[] {
  return (Object.keys(MEMBER_ROLE_TO_ROLE) as BusinessMemberRole[]).filter((r) =>
    roleAtLeast(MEMBER_ROLE_TO_ROLE[r], min),
  );
}

/** A filter that never matches: used when there is no authenticated user. */
const NO_MATCH = { id: "__no_access__" } as const;

/**
 * Prisma `where` fragment for "businesses this user may act on at `min`".
 * Spread it next to the id: `{ id: businessId, ...businessAccessWhere(uid, "manager") }`.
 *
 * Never returns `{ userId: undefined }` (Prisma treats undefined as "no
 * filter", which would match every tenant's business).
 */
export function businessAccessWhere(userId: string | null | undefined, min: BusinessRole = "viewer") {
  if (!userId) return { ...NO_MATCH };
  const roles = memberRolesFor(min);
  if (roles.length === 0) return { userId };
  return {
    OR: [{ userId }, { members: { some: { userId, role: { in: roles } } } }],
  };
}

/** Resolve the caller's role on a business from its owner id and member rows. */
export function resolveRole(
  userId: string | null | undefined,
  business: { userId: string; members?: Array<{ userId: string; role: BusinessMemberRole }> },
): BusinessRole | null {
  if (!userId) return null;
  if (business.userId === userId) return "owner";
  const m = business.members?.find((x) => x.userId === userId);
  return m ? MEMBER_ROLE_TO_ROLE[m.role] : null;
}

/**
 * Business fields only the owner may change. They decide which Google listing
 * the location is, which country's rules and prices apply, and where owner
 * alerts go, so a manager must not be able to repoint them.
 */
export const OWNER_ONLY_BUSINESS_FIELDS = [
  "name",
  "industry",
  "googleReviewUrl",
  "googlePlaceId",
  "location",
  "country",
  "currency",
  "phoneNumber",
  "website",
  "notificationEmail",
] as const;

const blank = (v: unknown) => (v === undefined || v === null || v === "" ? null : v);

/**
 * Owner-only fields this update would actually change. Sending the current
 * value back (the settings form always posts the whole profile) is allowed,
 * so a manager can save review topics without tripping the guard.
 */
export function ownerOnlyFieldsIn(data: Record<string, unknown>, current: Record<string, unknown> = {}): string[] {
  return OWNER_ONLY_BUSINESS_FIELDS.filter(
    (f) => data[f] !== undefined && blank(data[f]) !== blank(current[f]),
  );
}

/** Seats include the owner: a plan with teamSeats = 5 allows 4 other people. */
export function seatsAvailable(teamSeats: number | null | undefined, usedByOthers: number): number {
  const total = Math.max(1, teamSeats ?? 1);
  return Math.max(0, total - 1 - usedByOthers);
}
