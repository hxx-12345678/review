/**
 * International plan catalogue (USD, CAD, GBP). India (INR) is priced
 * separately in the seed and is not touched here.
 *
 * The US list ($29 / $59 / $99 / $249) is the anchor: it is priced for easy
 * acquisition, level with the ~$29 budget review tools. Canada and the UK are
 * the US price converted at the current rate and rounded DOWN to the nearest
 * local price ending in 9, so every region pays the same or slightly less in
 * real terms. Research and sources: docs/REGIONAL-PRICING-2026-12-25.md.
 * The client pricing page reads the same numbers from
 * client/lib/regional-pricing.ts; regional-plans.test.ts fails on drift.
 *
 * Prices are in the currency's smallest unit (cents / pence). Annual billing
 * is 10x monthly, i.e. two months free. Credits, seats and locations are the
 * same in every currency.
 */

export type IntlCurrency = "USD" | "CAD" | "GBP";
export type IntlTier = "starter" | "growth" | "pro" | "restaurant-group";

export const INTL_CURRENCIES: readonly IntlCurrency[] = ["USD", "CAD", "GBP"];
/** Display order (by price). */
export const INTL_TIERS: readonly IntlTier[] = ["starter", "growth", "pro", "restaurant-group"];

/** Rates used to derive CAD and GBP from the USD anchor (December 2026). */
export const FX_FROM_USD: Record<IntlCurrency, number> = { USD: 1, CAD: 1.4, GBP: 0.77 };

/** Monthly price in minor units. */
export const INTL_MONTHLY_PRICE: Record<IntlCurrency, Record<IntlTier, number>> = {
  USD: { starter: 2900, growth: 5900, pro: 9900, "restaurant-group": 24900 },
  CAD: { starter: 3900, growth: 7900, pro: 12900, "restaurant-group": 33900 },
  GBP: { starter: 1900, growth: 3900, pro: 6900, "restaurant-group": 18900 },
};

export const ANNUAL_MULTIPLIER = 10;

const SYMBOL: Record<IntlCurrency, string> = { USD: "$", CAD: "C$", GBP: "£" };
const SORT_BASE: Record<IntlCurrency, number> = { USD: 10, CAD: 20, GBP: 30 };

type TierSpec = {
  name: string;
  creditsLimit: number;
  businessLimit: number;
  teamSeats: number;
  description: string;
  features: string[];
};

export const INTL_TIER_SPEC: Record<IntlTier, TierSpec> = {
  starter: {
    name: "Starter",
    creditsLimit: 300,
    businessLimit: 1,
    teamSeats: 2,
    description: "For single-location businesses ready to grow.",
    features: ["1 business location", "300 AI credits / month", "AI reply drafting", "AI review insights", "Touchpoint attribution & QR", "Priority support"],
  },
  growth: {
    name: "Growth",
    creditsLimit: 1500,
    businessLimit: 3,
    teamSeats: 5,
    description: "For growing businesses and small chains.",
    features: ["Up to 3 locations", "1,500 AI credits / month", "Everything in Starter", "Google Business Profile sync", "Task & resolution workflow", "Priority support"],
  },
  pro: {
    name: "Pro",
    creditsLimit: 5000,
    businessLimit: 10,
    teamSeats: 15,
    description: "For multi-location businesses.",
    features: ["Up to 10 locations", "5,000 AI credits / month", "Everything in Growth", "Multi-location dashboards", "Feedback-to-resolution workflow", "Priority support"],
  },
  "restaurant-group": {
    name: "Restaurant Group",
    creditsLimit: 15000,
    businessLimit: 15,
    teamSeats: 20,
    description: "For restaurant groups with 11–15 locations or high guest volume.",
    features: ["Up to 15 locations", "15,000 AI credits / month", "Task workflow with 24h/48h follow-up targets", "Touchpoint attribution analytics", "Per-location review inbox", "Priority support"],
  },
};

export function intlSlug(tier: IntlTier, currency: IntlCurrency, interval: "month" | "year"): string {
  return `${tier}${interval === "year" ? "-yearly" : ""}-${currency.toLowerCase()}`;
}

function money(minor: number, currency: IntlCurrency): string {
  const major = minor / 100;
  return `${SYMBOL[currency]}${Number.isInteger(major) ? major.toLocaleString("en-US") : major.toFixed(2)}`;
}

export type IntlPlanRow = {
  name: string;
  slug: string;
  price: number;
  currency: IntlCurrency;
  interval: "month" | "year";
  sortOrder: number;
  creditsLimit: number;
  businessLimit: number;
  teamSeats: number;
  features: string[];
  description: string;
};

/** Every international plan row, monthly and yearly, in display order. */
export function buildIntlPlans(): IntlPlanRow[] {
  const rows: IntlPlanRow[] = [];
  for (const currency of INTL_CURRENCIES) {
    INTL_TIERS.forEach((tier, i) => {
      const spec = INTL_TIER_SPEC[tier];
      const monthly = INTL_MONTHLY_PRICE[currency][tier];
      const yearly = monthly * ANNUAL_MULTIPLIER;
      const saved = money(monthly * 12 - yearly, currency);
      const limits = { creditsLimit: spec.creditsLimit, businessLimit: spec.businessLimit, teamSeats: spec.teamSeats };
      rows.push({
        name: spec.name,
        slug: intlSlug(tier, currency, "month"),
        price: monthly,
        currency,
        interval: "month",
        sortOrder: SORT_BASE[currency] + i * 2,
        ...limits,
        features: spec.features,
        description: spec.description,
      });
      rows.push({
        name: `${spec.name} (Yearly)`,
        slug: intlSlug(tier, currency, "year"),
        price: yearly,
        currency,
        interval: "year",
        sortOrder: SORT_BASE[currency] + i * 2 + 1,
        ...limits,
        features: [spec.features[0], spec.features[1], `Everything in ${spec.name} monthly`, `Save 2 months free (${saved} saved)`, "Billed annually"],
        description: `Billed annually. Save ${saved} vs monthly.`,
      });
    });
  }
  return rows;
}
