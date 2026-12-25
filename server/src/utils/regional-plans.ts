/**
 * International plan catalogue (USD, CAD, GBP). India (INR) is priced
 * separately in the seed and is not touched here.
 *
 * Each market is priced against that market's own competitors, level with or
 * slightly under them, not converted from USD. Research and sources:
 * docs/REGIONAL-PRICING-2026-12-25.md. The client pricing page reads the same
 * numbers from client/lib/regional-pricing.ts; regional-plans.test.ts fails if
 * the two drift apart.
 *
 * Prices are in the currency's smallest unit (cents / pence). Annual billing
 * is 10x monthly, i.e. two months free.
 */

export type IntlCurrency = "USD" | "CAD" | "GBP";
export type IntlTier = "starter" | "growth" | "restaurant-group" | "pro";

export const INTL_CURRENCIES: readonly IntlCurrency[] = ["USD", "CAD", "GBP"];
export const INTL_TIERS: readonly IntlTier[] = ["starter", "growth", "restaurant-group", "pro"];

/** Monthly price in minor units. */
export const INTL_MONTHLY_PRICE: Record<IntlCurrency, Record<IntlTier, number>> = {
  USD: { starter: 7900, growth: 14900, "restaurant-group": 24900, pro: 44900 },
  CAD: { starter: 10900, growth: 19900, "restaurant-group": 32900, pro: 59900 },
  GBP: { starter: 5900, growth: 11900, "restaurant-group": 19900, pro: 34900 },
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
  "restaurant-group": {
    name: "Restaurant Group",
    creditsLimit: 15000,
    businessLimit: 5,
    teamSeats: 20,
    description: "For groups running up to 5 locations.",
    features: ["Up to 5 locations", "15,000 AI credits / month", "Everything in Growth", "Task workflow with 24h/48h follow-up targets", "Per-location review inbox", "Priority support"],
  },
  pro: {
    name: "Pro",
    creditsLimit: 25000,
    businessLimit: 10,
    teamSeats: 25,
    description: "For multi-location businesses.",
    features: ["Up to 10 locations", "25,000 AI credits / month", "Everything in Restaurant Group", "Multi-location dashboards", "Feedback-to-resolution workflow", "Priority support"],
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
