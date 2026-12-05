/**
 * Plan feature copy is seeded into the database and the seed is insert-only.
 * Production rows can therefore keep strings from older product versions that
 * no longer describe what the product does. Sanitise on read so every client
 * (web, billing, admin) sees the same honest capabilities without rewriting
 * rows an operator may have edited.
 *
 * Keep this list deliberately small: only replace claims we know are false or
 * misleading. Unknown feature strings pass through unchanged.
 */
const PLAN_FEATURE_REPLACEMENTS: Record<string, string | null> = {
  "Team roles (5 users)": null,
  "Team roles (15 users)": null,
  "Full Multi-Unit Command Center": "Multi-location dashboards",
  "Closed-Loop Guest Recovery": "Feedback-to-resolution workflow",
  "Complaint-to-Task Engine (2h/12h SLA)": "Task workflow with 24h/48h follow-up targets",
  "Table & Server attribution analytics": "Touchpoint attribution analytics",
  "Multi-unit unified inbox": "Per-location review inbox",
  "WhatsApp review collection": null,
  "Operational Task SLA alerts": "Task & resolution workflow",
  "Dedicated account manager": "Priority support",
  "Dedicated support": "Priority support",
  "VIP Priority SLA": "Priority support",
  "Custom AI training on your data": "Custom onboarding & workflow configuration",
};

export function sanitizePlanFeatures(features: unknown): string[] {
  if (!Array.isArray(features)) return [];
  const out: string[] = [];
  for (const feature of features) {
    if (typeof feature !== "string" || !feature.trim()) continue;
    const replacement = Object.prototype.hasOwnProperty.call(PLAN_FEATURE_REPLACEMENTS, feature)
      ? PLAN_FEATURE_REPLACEMENTS[feature]
      : feature;
    if (replacement === null) continue;
    if (!out.includes(replacement)) out.push(replacement);
  }
  return out;
}

export function withSanitizedFeatures<T extends { features?: unknown }>(plan: T): T & { features: string[] } {
  return { ...plan, features: sanitizePlanFeatures(plan.features) };
}
