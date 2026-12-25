import assert from "node:assert/strict";
import test from "node:test";
import { ANNUAL_MULTIPLIER, INTL_CURRENCIES, INTL_MONTHLY_PRICE, INTL_TIERS, INTL_TIER_SPEC, buildIntlPlans, intlSlug } from "./regional-plans";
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

test("catalogue: the ladder only goes up in price, locations, credits and seats", () => {
  for (const currency of INTL_CURRENCIES) {
    for (let i = 1; i < INTL_TIERS.length; i++) {
      const lo = INTL_TIERS[i - 1];
      const hi = INTL_TIERS[i];
      assert.ok(INTL_MONTHLY_PRICE[currency][hi] > INTL_MONTHLY_PRICE[currency][lo], `${currency} price ${lo} < ${hi}`);
      assert.ok(INTL_TIER_SPEC[hi].businessLimit > INTL_TIER_SPEC[lo].businessLimit, `locations ${lo} < ${hi}`);
      assert.ok(INTL_TIER_SPEC[hi].creditsLimit > INTL_TIER_SPEC[lo].creditsLimit, `credits ${lo} < ${hi}`);
      assert.ok(INTL_TIER_SPEC[hi].teamSeats > INTL_TIER_SPEC[lo].teamSeats, `seats ${lo} < ${hi}`);
    }
  }
});

test("catalogue: yearly is 10x monthly and the saving text is exact", () => {
  const rows = buildIntlPlans();
  const starterUsdYear = rows.find((r) => r.slug === "starter-yearly-usd")!;
  assert.equal(starterUsdYear.price, 79000);
  assert.ok(starterUsdYear.features.includes("Save 2 months free ($158 saved)"));
  const proCadYear = rows.find((r) => r.slug === "pro-yearly-cad")!;
  assert.equal(proCadYear.price, 599000);
  assert.equal(proCadYear.description, "Billed annually. Save C$1,198 vs monthly.");
  const growthGbpYear = rows.find((r) => r.slug === "growth-yearly-gbp")!;
  assert.equal(growthGbpYear.description, "Billed annually. Save £238 vs monthly.");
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
