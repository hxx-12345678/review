import assert from "node:assert/strict";
import test from "node:test";
import { dedupeLeads, formatUsPhone, leadsToCsv, npiResultToLead, scoreLead, type NpiResult } from "./npi-leads.lib";

const sample: NpiResult = {
  number: 1234567890,
  enumeration_type: "NPI-2",
  basic: {
    organization_name: "SMILE BRIGHT DENTAL PLLC",
    status: "A",
    last_updated: "2026-10-02",
    authorized_official_first_name: "JANE",
    authorized_official_last_name: "DOE",
    authorized_official_title_or_position: "OWNER",
  },
  addresses: [
    { address_purpose: "MAILING", address_1: "PO BOX 1", city: "AUSTIN", state: "TX", postal_code: "787010000", telephone_number: "512-555-0100" },
    { address_purpose: "LOCATION", address_1: "100 CONGRESS AVE", address_2: "STE 200", city: "AUSTIN", state: "TX", postal_code: "787010000", telephone_number: "512-555-0199" },
  ],
  taxonomies: [{ desc: "Dentist, General Practice", primary: true }],
};

test("maps an active NPI-2 record to a lead using the practice location", () => {
  const lead = npiResultToLead(sample)!;
  assert.equal(lead.name, "SMILE BRIGHT DENTAL PLLC");
  assert.equal(lead.address, "100 CONGRESS AVE, STE 200");
  assert.equal(lead.zip, "78701");
  assert.equal(lead.phone, "(512) 555-0199");
  assert.equal(lead.decisionMaker, "Jane Doe");
  assert.equal(lead.specialty, "Dentist, General Practice");
});

test("skips deactivated, individual, nameless and phoneless records", () => {
  assert.equal(npiResultToLead({ ...sample, basic: { ...sample.basic, status: "D" } }), null);
  assert.equal(npiResultToLead({ ...sample, enumeration_type: "NPI-1" }), null);
  assert.equal(npiResultToLead({ ...sample, basic: { ...sample.basic, organization_name: " " } }), null);
  assert.equal(npiResultToLead({ ...sample, addresses: [{ ...sample.addresses![1], telephone_number: "" }] }), null);
});

test("phone validation rejects non-NANP numbers", () => {
  assert.equal(formatUsPhone("1-512-555-0199"), "(512) 555-0199");
  assert.equal(formatUsPhone("012-555-0199"), "");
  assert.equal(formatUsPhone("555"), "");
});

test("dedupes practices sharing a phone, keeping the newest record", () => {
  const a = npiResultToLead(sample)!;
  const b = { ...a, npi: "2", npiLastUpdated: "2026-11-30" };
  const out = dedupeLeads([a, b]);
  assert.equal(out.length, 1);
  assert.equal(out[0].npi, "2");
});

test("scoring favours under-reviewed or low-rated practices", () => {
  const underReviewed = scoreLead({ rating: 4.3, reviewCount: 40, website: "x" });
  const saturated = scoreLead({ rating: 4.9, reviewCount: 900, website: "x" });
  const lowRated = scoreLead({ rating: 3.6, reviewCount: 120, website: "x" });
  assert.ok(underReviewed.priority > saturated.priority);
  assert.ok(lowRated.priority > saturated.priority);
  assert.match(lowRated.reason, /below the 4.0/);
});

test("CSV escapes commas, quotes and formula prefixes", () => {
  const lead = { ...npiResultToLead(sample)!, name: '=HYPERLINK("x"), Inc' };
  const csv = leadsToCsv([lead]);
  assert.match(csv, /"'=HYPERLINK\(""x""\), Inc"/);
});
