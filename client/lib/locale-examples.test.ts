import { test } from "node:test"
import assert from "node:assert/strict"
import { isIndiaCountry, phonePlaceholder, samplePersonName } from "./locale-examples"

test("phone placeholders follow the business country", () => {
  assert.equal(phonePlaceholder("IN"), "e.g. 98200 12345")
  assert.equal(phonePlaceholder("in", true), "+91 98765 43210")
  assert.equal(phonePlaceholder("US"), "e.g. (312) 555-0142")
  assert.equal(phonePlaceholder("US", true), "+1 312 555 0142")
  assert.equal(phonePlaceholder("GB", true), "+44 7700 900123")
  // Unknown or not loaded yet: US format (primary market), never Indian.
  assert.equal(phonePlaceholder(undefined, true), "+1 312 555 0142")
  assert.equal(phonePlaceholder(null), "e.g. (312) 555-0142")
})

test("sample names and India check", () => {
  assert.equal(samplePersonName("IN"), "Priya")
  assert.equal(samplePersonName("US"), "Maria")
  assert.equal(isIndiaCountry("IN"), true)
  assert.equal(isIndiaCountry("US"), false)
  assert.equal(isIndiaCountry(undefined), false)
})
