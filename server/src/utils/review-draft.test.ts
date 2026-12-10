import assert from "node:assert/strict";
import test from "node:test";
import { buildDraftPrompt, draftWordBudget, hasCustomerInput, tidyTranscriptBasic, ungroundedDetails } from "./review-draft";

test("draft length follows how much the customer gave", () => {
  const thin = draftWordBudget("", ["Friendly staff", "Quick service"], "short");
  const rich = draftWordBudget("the brisket was smoky and tender, line was long but moved fast, will come back with my kids", ["Great food"], "short");
  assert.ok(thin.max <= 25, `thin input max ${thin.max}`);
  assert.ok(rich.max > thin.max);
  assert.ok(draftWordBudget("", ["Clean"], "detailed").max <= 90);
});

test("no draft from a star rating alone", () => {
  assert.equal(hasCustomerInput("", []), false);
  assert.equal(hasCustomerInput("ok", []), false);
  assert.equal(hasCustomerInput("", ["Clean rooms"]), true);
});

test("catches invented numbers and names", () => {
  const source = "brakes fixed same day, fair price";
  assert.deepEqual(ungroundedDetails("They fixed my brakes the same day and the price was fair.", source, "Joe's Auto"), []);
  assert.ok(ungroundedDetails("Fixed my brakes in 2 hours for $150.", source).includes("2"));
  assert.ok(ungroundedDetails("Mike fixed my brakes the same day.", source).length === 0, "first word of a sentence is not treated as a name");
  assert.ok(ungroundedDetails("The brakes were fixed by Mike the same day.", source).includes("Mike"));
  assert.deepEqual(ungroundedDetails("Joe's Auto fixed my brakes the same day.", source, "Joe's Auto"), []);
});

test("tidy-up without AI keeps every word that matters", () => {
  const out = tidyTranscriptBasic("um the the pizza was great uh and the staff was you know really nice");
  assert.equal(out, "The pizza was great and the staff was really nice.");
  assert.equal(tidyTranscriptBasic("i loved it"), "I loved it.");
  assert.equal(tidyTranscriptBasic("okay so um the cut was perfect"), "The cut was perfect.");
  assert.equal(tidyTranscriptBasic(""), "");
});

test("prompt never carries business-supplied wording", () => {
  const p = buildDraftPrompt({ customerWords: "good coffee", selectedTopics: ["Cozy"], rating: 5, businessName: "Bean Bar", length: "short", languageInstruction: "English" });
  assert.ok(p.includes("good coffee") && p.includes("Cozy"));
  assert.ok(!/signature|known for|talking points/i.test(p));
});

test("fallback draft uses only the customer's input", async () => {
  const { groundedFallbackDraft } = await import("./review-draft");
  assert.equal(groundedFallbackDraft("", ["Friendly staff", "Quick service"]), "Friendly staff and quick service.");
  assert.equal(groundedFallbackDraft("um great tacos", ["Great tacos", "Clean"]), "Great tacos. Clean.");
  assert.equal(groundedFallbackDraft("", []), "");
});
