import assert from "node:assert/strict";
import test from "node:test";
import { ANNUAL_MULTIPLIER, FX_FROM_USD, INTL_CURRENCIES, INTL_MONTHLY_PRICE, INTL_TIERS, INTL_TIER_SPEC, buildIntlPlans, intlSlug } from "./regional-plans";
import { billingCurrency } from "./regions";
import path from "node:path";
import { pathToFileURL } from "node:url";

// The client price list lives outside the server's tsc rootDir, so it is
// loaded at run time (tsx) instead of through a static import.
type ClientPricing = {
  MONTHLY_PRICE: Record<string, Record<string, number | null>>;
  ANNUAL_PRICE: Record<string, Record<string, number | null>>;
  CREDITS: Record<string, Record<string, number | null>>;
  LOCATIONS: Record<string, number>;
  planSlug: (tier: string, currency: string, interval?: "month" | "year") => string;
  currencyForCountry: (country: string | null | undefined) => string;
};
const clientPricingUrl = pathToFileURL(path.resolve(__dirname, "../../../client/lib/regional-pricing.ts")).href;
const loadClient = (): Promise<ClientPricing> => import(clientPricingUrl);

test("catalogue: 8 rows per international currency with unique slugs", () => {
  const rows = buildIntlPlans();
  assert.equal(rows.length, INTL_CURRENCIES.length * INTL_TIERS.length * 2);
  assert.equal(new Set(rows.map((r) => r.slug)).size, rows.length);
  assert.equal(new Set(rows.map((r) => r.sortOrder)).size, rows.length);
  // Existing USD slugs are kept so the migration updates them in place.
  for (const slug of ["starter-usd", "starter-yearly-usd", "growth-usd", "growth-yearly-usd", "pro-usd", "pro-yearly-usd", "restaurant-group-usd", "restaurant-group-yearly-usd"]) {
    assert.ok(rows.some((r) => r.slug === slug && r.currency === "USD"), slug);
  }
});

test("catalogue: price, credits and seats rise along the display order", () => {
  for (const currency of INTL_CURRENCIES) {
    for (let i = 1; i < INTL_TIERS.length; i++) {
      const lo = INTL_TIERS[i - 1];
      const hi = INTL_TIERS[i];
      assert.ok(INTL_MONTHLY_PRICE[currency][hi] > INTL_MONTHLY_PRICE[currency][lo], `${currency} price ${lo} < ${hi}`);
      assert.ok(INTL_TIER_SPEC[hi].creditsLimit > INTL_TIER_SPEC[lo].creditsLimit, `credits ${lo} < ${hi}`);
      assert.ok(INTL_TIER_SPEC[hi].teamSeats > INTL_TIER_SPEC[lo].teamSeats, `seats ${lo} < ${hi}`);
      // A dearer plan must never cover fewer locations than a cheaper one.
      assert.ok(INTL_TIER_SPEC[hi].businessLimit > INTL_TIER_SPEC[lo].businessLimit, `locations ${lo} < ${hi}`);
    }
  }
});

test("US anchor is the original price list", () => {
  assert.deepEqual(INTL_MONTHLY_PRICE.USD, { starter: 2900, growth: 5900, pro: 9900, "restaurant-group": 24900 });
  const rows = buildIntlPlans();
  const sort = Object.fromEntries(rows.filter((r) => r.currency === "USD").map((r) => [r.slug, r.sortOrder]));
  assert.deepEqual(sort, {
    "starter-usd": 10, "starter-yearly-usd": 11, "growth-usd": 12, "growth-yearly-usd": 13,
    "pro-usd": 14, "pro-yearly-usd": 15, "restaurant-group-usd": 16, "restaurant-group-yearly-usd": 17,
  });
});

test("Canada and the UK pay the same or slightly less than the US in real terms", () => {
  for (const currency of ["CAD", "GBP"] as const) {
    for (const tier of INTL_TIERS) {
      const usdEquivalent = INTL_MONTHLY_PRICE[currency][tier] / FX_FROM_USD[currency];
      const us = INTL_MONTHLY_PRICE.USD[tier];
      assert.ok(usdEquivalent <= us, `${currency} ${tier} not above the US price`);
      assert.ok(usdEquivalent >= us * 0.85, `${currency} ${tier} within 15% of the US price`);
      // Local charm price: whole units ending in 9.
      assert.equal((INTL_MONTHLY_PRICE[currency][tier] / 100) % 10, 9, `${currency} ${tier} ends in 9`);
    }
  }
});

test("catalogue: yearly is 10x monthly and the saving text is exact", () => {
  const rows = buildIntlPlans();
  const starterUsdYear = rows.find((r) => r.slug === "starter-yearly-usd")!;
  assert.equal(starterUsdYear.price, 29000);
  assert.ok(starterUsdYear.features.includes("Save 2 months free ($58 saved)"));
  const proCadYear = rows.find((r) => r.slug === "pro-yearly-cad")!;
  assert.equal(proCadYear.price, 129000);
  assert.equal(proCadYear.description, "Billed annually. Save C$258 vs monthly.");
  const groupGbpYear = rows.find((r) => r.slug === "restaurant-group-yearly-gbp")!;
  assert.equal(groupGbpYear.description, "Billed annually. Save £378 vs monthly.");
});

test("client price list matches the server catalogue (no drift)", async () => {
  const { MONTHLY_PRICE, ANNUAL_PRICE, CREDITS, LOCATIONS, planSlug } = await loadClient();
  for (const currency of INTL_CURRENCIES) {
    for (const tier of INTL_TIERS) {
      const spec = INTL_TIER_SPEC[tier];
      assert.equal(MONTHLY_PRICE[currency][tier]! * 100, INTL_MONTHLY_PRICE[currency][tier], `${currency} ${tier} monthly`);
      assert.equal(ANNUAL_PRICE[currency][tier]! * 100, INTL_MONTHLY_PRICE[currency][tier] * ANNUAL_MULTIPLIER, `${currency} ${tier} annual`);
      assert.equal(CREDITS[currency][tier], spec.creditsLimit, `${currency} ${tier} credits`);
      assert.equal(LOCATIONS[tier], spec.businessLimit, `${tier} locations`);
      assert.equal(planSlug(tier, currency, "month"), intlSlug(tier, currency, "month"));
      assert.equal(planSlug(tier, currency, "year"), intlSlug(tier, currency, "year"));
    }
  }
});

test("client and server agree on which country pays which currency", async () => {
  const { currencyForCountry } = await loadClient();
  for (const c of ["IN", "US", "CA", "GB", "uk", "AU", "AE", "", "XX"]) {
    assert.equal(currencyForCountry(c), billingCurrency(c), c);
  }
});
