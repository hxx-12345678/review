import assert from "node:assert/strict";
import test from "node:test";
import { billingCurrency, inferCountryFromLocation, localeFor, toCountryCode } from "./regions";
import { normalizePhoneNumber } from "./phone";
import { inferCountryAndCurrency } from "../routes/businesses";

test("country from Google-style formatted addresses", () => {
  assert.equal(inferCountryFromLocation("10 Downing St, London SW1A 2AA, UK"), "GB");
  assert.equal(inferCountryFromLocation("221B Baker St, London NW1 6XE"), "GB");
  assert.equal(inferCountryFromLocation("290 Bremner Blvd, Toronto, ON M5V 3L9, Canada"), "CA");
  assert.equal(inferCountryFromLocation("100 Queen St W, Toronto, ON M5H 2N2"), "CA");
  assert.equal(inferCountryFromLocation("Bennelong Point, Sydney NSW 2000, Australia"), "AU");
  assert.equal(inferCountryFromLocation("Sheikh Zayed Rd - Dubai - United Arab Emirates"), "AE");
  assert.equal(inferCountryFromLocation("Dubai Marina, Dubai"), "AE");
  assert.equal(inferCountryFromLocation("1600 Main St, Houston, TX 77002, USA"), "US");
  assert.equal(inferCountryFromLocation("San Diego, CA"), "US");
  assert.equal(inferCountryFromLocation("Alkapuri, Vadodara, Gujarat 390007, India"), "IN");
  assert.equal(inferCountryFromLocation("Alkapuri, Vadodara 390007"), "IN");
  assert.equal(inferCountryFromLocation("somewhere"), null);
});

test("billing: INR for India, CAD for Canada, GBP for the UK, USD elsewhere", () => {
  assert.equal(billingCurrency("IN"), "INR");
  assert.equal(billingCurrency("CA"), "CAD");
  assert.equal(billingCurrency("GB"), "GBP");
  assert.equal(billingCurrency("uk"), "GBP");
  for (const c of ["US", "AU", "AE", null, undefined]) assert.equal(billingCurrency(c), "USD");
  assert.deepEqual(inferCountryAndCurrency("Shoreditch, London E1 6AN, UK"), { country: "GB", currency: "GBP" });
  assert.deepEqual(inferCountryAndCurrency("290 Bremner Blvd, Toronto, ON M5V 3L9, Canada"), { country: "CA", currency: "CAD" });
  assert.deepEqual(inferCountryAndCurrency("Vadodara, Gujarat, India"), { country: "IN", currency: "INR" });
  assert.deepEqual(inferCountryAndCurrency(null, "AU"), { country: "AU", currency: "USD" });
  assert.deepEqual(inferCountryAndCurrency("unknown place"), { country: "IN", currency: "INR" });
  assert.equal(toCountryCode("uk"), "GB");
  assert.equal(localeFor("GB"), "en-GB");
});

test("India/US phone behaviour unchanged", () => {
  assert.equal(normalizePhoneNumber("9876543210", "IN").e164, "+919876543210");
  assert.equal(normalizePhoneNumber("09876543210", "IN").e164, "+919876543210");
  assert.equal(normalizePhoneNumber("(512) 555-0199", "US").e164, "+15125550199");
  assert.equal(normalizePhoneNumber("+1 512 555 0199", "IN").country, "US");
  assert.equal(normalizePhoneNumber("+91 98765 43210", "US").e164, "+919876543210");
});

test("UK, Canada, Australia, UAE numbers", () => {
  const uk = normalizePhoneNumber("07700 900123", "GB");
  assert.equal(uk.e164, "+447700900123");
  assert.ok(uk.isValid);
  assert.equal(normalizePhoneNumber("+44 (0)20 7946 0018", "IN").e164, "+442079460018");
  assert.equal(normalizePhoneNumber("447700900123", "GB").e164, "+447700900123");
  const ca = normalizePhoneNumber("416-555-0199", "CA");
  assert.equal(ca.country, "CA");
  assert.equal(ca.e164, "+14165550199");
  assert.equal(normalizePhoneNumber("0412 345 678", "AU").e164, "+61412345678");
  assert.equal(normalizePhoneNumber("050 123 4567", "AE").e164, "+971501234567");
  assert.equal(normalizePhoneNumber("+971 50 123 4567", "US").country, "AE");
  assert.ok(!normalizePhoneNumber("0123", "GB").isValid);
});
