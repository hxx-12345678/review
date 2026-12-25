import assert from "node:assert/strict"
import test from "node:test"
import { groundedFallbackDraft, looksLikeRawDictation, speechLocale, tidyTranscriptBasic } from "./review-help"

test("speech locale follows the business's country", () => {
  assert.equal(speechLocale("english", { country: "GB" }), "en-GB")
  assert.equal(speechLocale("english", { country: "US" }), "en-US")
  assert.equal(speechLocale("english", { country: "CA" }), "en-CA")
  assert.equal(speechLocale("english", { country: "AU" }), "en-AU")
  assert.equal(speechLocale("english", { country: "IN" }), "en-IN")
  assert.equal(speechLocale("english", { isUS: true }), "en-US")
  assert.equal(speechLocale("english", { deviceLang: "en-GB" }), "en-GB")
  assert.equal(speechLocale("hindi", { country: "US" }), "hi-IN")
  assert.equal(speechLocale("spanish", { country: "US" }), "es-US")
  assert.equal(speechLocale("spanish", { country: "GB", deviceLang: "es-ES" }), "es-ES")
})

test("local tidy and draft add nothing", () => {
  assert.equal(tidyTranscriptBasic("um the oil change was quick uh and cheap"), "The oil change was quick and cheap.")
  assert.equal(groundedFallbackDraft("", ["Friendly staff", "Clean"]), "Friendly staff and clean.")
  assert.equal(groundedFallbackDraft("", []), "")
  // with the rating, ticks are framed the way the customer picked them (and read as a sentence)
  assert.equal(groundedFallbackDraft("", ["Taste & Flavor", "Freshness", "Presentation"], 5), "I liked the taste and flavor, freshness, and presentation.")
  assert.equal(groundedFallbackDraft("food was cold", ["Wait Time"], 2), "Food was cold. I was disappointed with the wait time.")
  assert.equal(groundedFallbackDraft("manager was rude", ["Taste & Flavor", "Freshness"], 1), "Manager was rude. I was disappointed with the taste and flavor and freshness.")
  assert.equal(groundedFallbackDraft("", ["Pricing"], 3), "The pricing could have been better.")
  assert.equal(groundedFallbackDraft("great carnitas", ["Friendliness"], 5), "Great carnitas. I liked the friendliness.")
  assert.equal(groundedFallbackDraft("the line was long", [], 2), "The line was long.")
  assert.ok(looksLikeRawDictation("the pizza was great and the staff were really nice to my kids"))
  assert.ok(!looksLikeRawDictation("Great pizza. Nice staff."))
})
