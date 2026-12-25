import assert from "node:assert/strict";
import test from "node:test";
import {
  MONTHLY_PRICE,
  currencyForCountry,
  formatPrice,
  planSlug,
  priceRange,
  pricingFaqAnswer,
  schemaAggregateOffer,
} from "./regional-pricing";
import { formatCurrency } from "./format";

test("country to currency", () => {
  assert.equal(currencyForCountry("IN"), "INR");
  assert.equal(currencyForCountry("ca"), "CAD");
  assert.equal(currencyForCountry("GB"), "GBP");
  assert.equal(currencyForCountry("UK"), "GBP");
  assert.equal(currencyForCountry("US"), "USD");
  assert.equal(currencyForCountry("AU"), "USD");
  assert.equal(currencyForCountry(""), "USD");
  assert.equal(currencyForCountry(null), "USD");
});

test("India prices are unchanged", () => {
  assert.deepEqual(MONTHLY_PRICE.INR, { starter: 249, growth: 499, "restaurant-group": null, pro: 799 });
});

test("formatting uses a distinct symbol per currency", () => {
  assert.equal(formatPrice(79, "USD"), "$79");
  assert.equal(formatPrice(1990, "CAD"), "C$1,990");
  assert.equal(formatPrice(59, "GBP"), "£59");
  assert.equal(formatPrice(2499, "INR"), "₹2,499");
  assert.equal(formatCurrency(7900, "USD"), "$79");
  assert.equal(formatCurrency(9900, "CAD"), "C$99");
  assert.equal(formatCurrency(34900, "gbp"), "£349");
  assert.equal(formatCurrency(2950, "USD"), "$29.50");
  assert.equal(formatCurrency(24900, "INR"), "₹249");
  assert.equal(formatCurrency(0, "GBP"), "Free");
});

test("slugs match the server catalogue naming", () => {
  assert.equal(planSlug("starter", "USD"), "starter-usd");
  assert.equal(planSlug("pro", "CAD", "year"), "pro-yearly-cad");
  assert.equal(planSlug("restaurant-group", "GBP"), "restaurant-group-gbp");
  assert.equal(planSlug("growth", "INR", "year"), "growth-yearly");
});

test("FAQ copy and structured data carry the current prices", () => {
  const faq = pricingFaqAnswer();
  assert.match(faq, /\$79\/month Starter, \$149\/month Growth, \$249\/month Restaurant Group and \$449\/month Pro/);
  assert.match(faq, /CAD \(C\$109–C\$599\/month\)/);
  assert.match(faq, /GBP \(£59–£349\/month\)/);
  assert.equal(priceRange("GBP"), "£59–£349/month");
  const offer = schemaAggregateOffer("USD");
  assert.equal(offer.highPrice, "449");
  assert.equal(offer.offerCount, "5");
  assert.deepEqual(offer.offers.map((o) => o.price), ["0", "79", "149", "249", "449"]);
  // INR has no Restaurant Group, so it is left out rather than shown at 0.
  assert.equal(schemaAggregateOffer("INR").offers.length, 4);
});
