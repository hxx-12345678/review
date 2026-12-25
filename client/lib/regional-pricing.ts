/**
 * Public plan prices per billing currency, for the marketing site and the
 * pricing page. The server catalogue is the source of truth for checkout
 * (server/src/utils/regional-plans.ts); server/src/utils/regional-plans.test.ts
 * fails if these numbers drift from it.
 *
 * India is billed in INR, Canada in CAD, the UK in GBP, everyone else in USD.
 * Each market is priced against its own competitors, level with or slightly
 * under them (docs/REGIONAL-PRICING-2026-12-25.md). Annual = 10x monthly.
 */

export type BillingCurrency = "INR" | "USD" | "CAD" | "GBP";
export type PaidTier = "starter" | "growth" | "restaurant-group" | "pro";

export const CURRENCY_SYMBOL: Record<BillingCurrency, string> = {
  INR: "₹",
  USD: "$",
  CAD: "C$",
  GBP: "£",
};

/** Where each currency is billed, for labels such as the pricing toggle. */
export const CURRENCY_REGION: Record<BillingCurrency, string> = {
  USD: "US & international",
  CAD: "Canada",
  GBP: "UK",
  INR: "India",
};

/** Monthly prices in whole currency units. `null` = tier not sold there. */
export const MONTHLY_PRICE: Record<BillingCurrency, Record<PaidTier, number | null>> = {
  INR: { starter: 249, growth: 499, "restaurant-group": null, pro: 799 },
  USD: { starter: 79, growth: 149, "restaurant-group": 249, pro: 449 },
  CAD: { starter: 109, growth: 199, "restaurant-group": 329, pro: 599 },
  GBP: { starter: 59, growth: 119, "restaurant-group": 199, pro: 349 },
};

/** Annual prices in whole currency units (INR annual is its own price list). */
export const ANNUAL_PRICE: Record<BillingCurrency, Record<PaidTier, number | null>> = {
  INR: { starter: 2499, growth: 4999, "restaurant-group": null, pro: 7999 },
  USD: { starter: 790, growth: 1490, "restaurant-group": 2490, pro: 4490 },
  CAD: { starter: 1090, growth: 1990, "restaurant-group": 3290, pro: 5990 },
  GBP: { starter: 590, growth: 1190, "restaurant-group": 1990, pro: 3490 },
};

/** AI credits per month. Pro has more than Restaurant Group outside India. */
export const CREDITS: Record<BillingCurrency, Record<PaidTier, number | null>> = {
  INR: { starter: 300, growth: 1500, "restaurant-group": null, pro: 5000 },
  USD: { starter: 300, growth: 1500, "restaurant-group": 15000, pro: 25000 },
  CAD: { starter: 300, growth: 1500, "restaurant-group": 15000, pro: 25000 },
  GBP: { starter: 300, growth: 1500, "restaurant-group": 15000, pro: 25000 },
};

export const LOCATIONS: Record<PaidTier, number> = {
  starter: 1,
  growth: 3,
  "restaurant-group": 5,
  pro: 10,
};

/** Server plan slug for a tier, currency and interval. */
export function planSlug(tier: PaidTier, currency: BillingCurrency, interval: "month" | "year" = "month"): string {
  const base = `${tier}${interval === "year" ? "-yearly" : ""}`;
  return currency === "INR" ? base : `${base}-${currency.toLowerCase()}`;
}

/** Country code (ISO 3166-1 alpha-2, "UK" accepted) to billing currency. */
export function currencyForCountry(country: string | null | undefined): BillingCurrency {
  const c = (country || "").trim().toUpperCase();
  if (c === "IN") return "INR";
  if (c === "CA") return "CAD";
  if (c === "GB" || c === "UK") return "GBP";
  return "USD";
}

export function isBillingCurrency(value: unknown): value is BillingCurrency {
  return value === "INR" || value === "USD" || value === "CAD" || value === "GBP";
}

/** "$79", "C$1,990", "£59", "₹2,499". */
export function formatPrice(amount: number, currency: BillingCurrency): string {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `${CURRENCY_SYMBOL[currency]}${amount.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

const TIER_SCHEMA: Array<{ tier: PaidTier; name: string; detail: string }> = [
  { tier: "starter", name: "Starter", detail: "AI reply drafting, review insights" },
  { tier: "growth", name: "Growth", detail: "Google Business Profile sync, task and resolution workflow" },
  { tier: "restaurant-group", name: "Restaurant Group", detail: "per-location review inbox, task workflow with follow-up targets" },
  { tier: "pro", name: "Pro", detail: "multi-location dashboards, feedback-to-resolution workflow" },
];

/** schema.org AggregateOffer for one currency (structured data on marketing pages). */
export function schemaAggregateOffer(currency: BillingCurrency = "USD") {
  const offers = [
    {
      "@type": "Offer",
      name: "Free Plan",
      price: "0",
      priceCurrency: currency,
      description: "1 location, 30 AI credits/mo, QR and direct review link, basic journey analytics",
    },
    ...TIER_SCHEMA.filter(({ tier }) => MONTHLY_PRICE[currency][tier] != null).map(({ tier, name, detail }) => {
      const locations = LOCATIONS[tier];
      return {
        "@type": "Offer",
        name: `${name} Plan`,
        price: String(MONTHLY_PRICE[currency][tier]),
        priceCurrency: currency,
        description: `${locations === 1 ? "1 location" : `Up to ${locations} locations`}, ${(CREDITS[currency][tier] ?? 0).toLocaleString("en-US")} AI credits/mo, ${detail}`,
      };
    }),
  ];
  const paid = offers.slice(1).map((o) => Number(o.price));
  return {
    "@type": "AggregateOffer",
    priceCurrency: currency,
    lowPrice: "0",
    highPrice: String(Math.max(...paid)),
    offerCount: String(offers.length),
    offers,
  };
}

/** "C$109–C$599/month": lowest to highest paid monthly price. */
export function priceRange(currency: BillingCurrency): string {
  const prices = Object.values(MONTHLY_PRICE[currency]).filter((n): n is number => n != null);
  return `${formatPrice(Math.min(...prices), currency)}–${formatPrice(Math.max(...prices), currency)}/month`;
}

/** The "How much does it cost?" answer used across marketing FAQs. */
export function pricingFaqAnswer(): string {
  return (
    `There is a Free plan for one location with 30 AI credits/month. Paid US plans are ${priceSentence("USD")}, ` +
    `with two months free on annual billing. Canada is billed in CAD (${priceRange("CAD")}) and the UK in GBP (${priceRange("GBP")}); ` +
    `India pricing is shown in INR. Plans are priced per location, not per seat. See /pricing for current limits.`
  );
}

/** Plain-English list for FAQ copy, e.g. "$79/month Starter, $149/month Growth, …". */
export function priceSentence(currency: BillingCurrency): string {
  const p = MONTHLY_PRICE[currency];
  const parts: string[] = [];
  if (p.starter != null) parts.push(`${formatPrice(p.starter, currency)}/month Starter`);
  if (p.growth != null) parts.push(`${formatPrice(p.growth, currency)}/month Growth`);
  if (p["restaurant-group"] != null) parts.push(`${formatPrice(p["restaurant-group"], currency)}/month Restaurant Group`);
  if (p.pro != null) parts.push(`${formatPrice(p.pro, currency)}/month Pro`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts.join("");
}
