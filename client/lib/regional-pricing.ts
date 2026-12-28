/**
 * Public plan prices per billing currency, for the marketing site and the
 * pricing page. The server catalogue is the source of truth for checkout
 * (server/src/utils/regional-plans.ts); server/src/utils/regional-plans.test.ts
 * fails if these numbers drift from it.
 *
 * India is billed in INR, Canada in CAD, the UK in GBP, everyone else in USD.
 * The US list is the anchor; Canada and the UK are the US price at today's
 * rate rounded down to a local price ending in 9, so no region pays more than
 * the US in real terms (docs/REGIONAL-PRICING-2026-12-25.md). Annual = 10x.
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
  INR: { starter: 249, growth: 499, pro: 799, "restaurant-group": null },
  USD: { starter: 29, growth: 59, pro: 99, "restaurant-group": 249 },
  CAD: { starter: 39, growth: 79, pro: 129, "restaurant-group": 339 },
  GBP: { starter: 19, growth: 39, pro: 69, "restaurant-group": 189 },
};

/** Annual prices in whole currency units (INR annual is its own price list). */
export const ANNUAL_PRICE: Record<BillingCurrency, Record<PaidTier, number | null>> = {
  INR: { starter: 2499, growth: 4999, pro: 7999, "restaurant-group": null },
  USD: { starter: 290, growth: 590, pro: 990, "restaurant-group": 2490 },
  CAD: { starter: 390, growth: 790, pro: 1290, "restaurant-group": 3390 },
  GBP: { starter: 190, growth: 390, pro: 690, "restaurant-group": 1890 },
};

/** AI credits per month: the same allowance in every region. */
export const CREDITS: Record<BillingCurrency, Record<PaidTier, number | null>> = {
  INR: { starter: 300, growth: 1500, pro: 5000, "restaurant-group": null },
  USD: { starter: 300, growth: 1500, pro: 5000, "restaurant-group": 15000 },
  CAD: { starter: 300, growth: 1500, pro: 5000, "restaurant-group": 15000 },
  GBP: { starter: 300, growth: 1500, pro: 5000, "restaurant-group": 15000 },
};

export const LOCATIONS: Record<PaidTier, number> = {
  starter: 1,
  growth: 3,
  "restaurant-group": 15,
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

/** "$29", "C$1,290", "£19", "₹2,499". */
export function formatPrice(amount: number, currency: BillingCurrency): string {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `${CURRENCY_SYMBOL[currency]}${amount.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

const TIER_SCHEMA: Array<{ tier: PaidTier; name: string; detail: string }> = [
  { tier: "starter", name: "Starter", detail: "AI reply drafting, review insights" },
  { tier: "growth", name: "Growth", detail: "Google Business Profile sync, task and resolution workflow" },
  { tier: "pro", name: "Pro", detail: "multi-location dashboards, feedback-to-resolution workflow" },
  { tier: "restaurant-group", name: "Restaurant Group", detail: "per-location review inbox, task workflow with follow-up targets" },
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

/** "C$39–C$339/month": lowest to highest paid monthly price. */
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

/** Plain-English list for FAQ copy, e.g. "$29/month Starter, $59/month Growth, …". */
export function priceSentence(currency: BillingCurrency): string {
  const p = MONTHLY_PRICE[currency];
  const parts: string[] = [];
  if (p.starter != null) parts.push(`${formatPrice(p.starter, currency)}/month Starter`);
  if (p.growth != null) parts.push(`${formatPrice(p.growth, currency)}/month Growth`);
  if (p.pro != null) parts.push(`${formatPrice(p.pro, currency)}/month Pro`);
  if (p["restaurant-group"] != null) parts.push(`${formatPrice(p["restaurant-group"], currency)}/month Restaurant Group (up to 15 locations)`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts.join("");
}
