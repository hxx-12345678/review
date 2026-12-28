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
  assert.deepEqual(MONTHLY_PRICE.INR, { starter: 249, growth: 499, pro: 799, "restaurant-group": null });
});

test("US is the original anchor price list", () => {
  assert.deepEqual(MONTHLY_PRICE.USD, { starter: 29, growth: 59, pro: 99, "restaurant-group": 249 });
});

test("formatting uses a distinct symbol per currency", () => {
  assert.equal(formatPrice(29, "USD"), "$29");
  assert.equal(formatPrice(1990, "CAD"), "C$1,990");
  assert.equal(formatPrice(19, "GBP"), "£19");
  assert.equal(formatPrice(2499, "INR"), "₹2,499");
  assert.equal(formatCurrency(2900, "USD"), "$29");
  assert.equal(formatCurrency(3900, "CAD"), "C$39");
  assert.equal(formatCurrency(6900, "gbp"), "£69");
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
  assert.match(faq, /\$29\/month Starter, \$59\/month Growth, \$99\/month Pro and \$249\/month Restaurant Group \(up to 15 locations\)/);
  assert.match(faq, /CAD \(C\$39–C\$339\/month\)/);
  assert.match(faq, /GBP \(£19–£189\/month\)/);
  assert.equal(priceRange("GBP"), "£19–£189/month");
  const offer = schemaAggregateOffer("USD");
  assert.equal(offer.highPrice, "249");
  assert.equal(offer.offerCount, "5");
  assert.deepEqual(offer.offers.map((o) => o.price), ["0", "29", "59", "99", "249"]);
  // INR has no Restaurant Group, so it is left out rather than shown at 0.
  assert.equal(schemaAggregateOffer("INR").offers.length, 4);
});
