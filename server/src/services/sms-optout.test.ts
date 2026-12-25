import assert from "node:assert/strict"
import test from "node:test"
import crypto from "node:crypto"
import {
  HELP_KEYWORDS,
  OPT_IN_KEYWORDS,
  OPT_OUT_KEYWORDS,
  normalizeSmsKeyword,
  smsKeywordIntent,
  toE164,
} from "./sms-optout"
import { twilioSignature } from "../routes/twilio"

// ---------------------------------------------------------------- keyword intent

test("every documented opt-out keyword is honoured, whatever the casing", () => {
  for (const keyword of OPT_OUT_KEYWORDS) {
    assert.equal(smsKeywordIntent(keyword.toUpperCase()), "OPT_OUT", keyword)
    assert.equal(smsKeywordIntent(`  ${keyword}  `), "OPT_OUT", keyword)
  }
})

test("carrier spellings with punctuation still opt the recipient out", () => {
  // Real handsets add punctuation and mixed case: "Stop.", "STOP!", "opt-out".
  for (const body of ["Stop.", "STOP!", "unsubscribe.", "opt-out", "Opt Out", "stop,", "QUIT!"]) {
    assert.equal(smsKeywordIntent(body), "OPT_OUT", body)
  }
})

test("START-family replies re-enable messaging", () => {
  for (const keyword of OPT_IN_KEYWORDS) {
    assert.equal(smsKeywordIntent(keyword), "OPT_IN", keyword)
    assert.equal(smsKeywordIntent(keyword.toUpperCase()), "OPT_IN", keyword)
  }
})

test("HELP asks for help without changing subscription state", () => {
  assert.equal(smsKeywordIntent("help"), "HELP")
  assert.equal(smsKeywordIntent("HELP"), "HELP")
  assert.equal(smsKeywordIntent("Info"), "HELP")
  assert.deepEqual(HELP_KEYWORDS, ["help", "info"])
})

test("opt-out requests written as a sentence are honoured", () => {
  // FCC: any reasonable request to stop revokes consent, not only bare STOP.
  for (const body of [
    "Please stop texting me",
    "stop texting me!!",
    "Don't text me again",
    "do not message me",
    "Remove me from this list",
    "take me off your list please",
    "unsubscribe me",
    "no more texts",
    "Please stop.",
    "STOP IT",
  ]) {
    assert.equal(smsKeywordIntent(body), "OPT_OUT", body)
  }
})

test("ordinary replies are never mistaken for a keyword", () => {
  // The dangerous false positive would be treating a real reply as STOP and
  // silently unsubscribing a happy customer.
  for (const body of [
    "stop by tomorrow",
    "please don't stop the offer",
    "can you help me with a booking",
    "started great, food was lovely",
    "I want to unsubscribe your competitor",
    "couldn't stop eating the tacos",
    "the food was cold and the wait was long",
    "5 stars",
    "",
    "   ",
    null,
    undefined,
  ]) {
    assert.equal(smsKeywordIntent(body as any), "NONE", String(body))
  }
})

test("normalisation strips punctuation but keeps non-latin letters", () => {
  assert.equal(normalizeSmsKeyword("  Stop. "), "stop")
  assert.equal(normalizeSmsKeyword("OPT--OUT"), "opt--out")
  assert.equal(normalizeSmsKeyword("रोकें"), "रोकें")
  assert.equal(normalizeSmsKeyword(null), "")
})

// ---------------------------------------------------------------- phone handling

test("suppression keys on E.164 so formatting cannot bypass it", () => {
  // Same US number written four ways must collapse to one suppression key.
  const forms = ["(415) 555-2671", "4155552671", "+1 415 555 2671", "1-415-555-2671"]
  const keys = new Set(forms.map((f) => toE164(f, "US")))
  assert.equal(keys.size, 1, `expected one key, got ${[...keys].join(", ")}`)
  assert.equal([...keys][0], "+14155552671")
})

test("an unparseable number yields an empty key instead of a false suppression", () => {
  assert.equal(toE164("not-a-number", "US"), "")
  assert.equal(toE164("", "US"), "")
})

test("default country controls interpretation of a bare national number", () => {
  assert.equal(toE164("9876543210", "IN"), "+919876543210")
  assert.equal(toE164("9876543210", "US"), "+19876543210")
})

// ---------------------------------------------------------------- webhook security

test("Twilio signature follows the documented HMAC-SHA1 recipe", () => {
  // Reproduce Twilio's algorithm independently: sorted key+value concatenation
  // appended to the URL, HMAC-SHA1 with the auth token, base64 encoded.
  const token = "12345"
  const url = "https://example.com/api/webhooks/twilio/inbound"
  const params = { To: "+15005550006", From: "+14158675310", Body: "STOP" }

  const payload = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + (params as any)[key], url)
  const expected = crypto.createHmac("sha1", token).update(Buffer.from(payload, "utf8")).digest("base64")

  assert.equal(twilioSignature(token, url, params), expected)
})

test("the signature covers the body, so a tampered payload fails verification", () => {
  const token = "12345"
  const url = "https://example.com/api/webhooks/twilio/inbound"
  const original = { From: "+14158675310", Body: "STOP" }
  const tampered = { From: "+14158675310", Body: "START" }
  assert.notEqual(twilioSignature(token, url, original), twilioSignature(token, url, tampered))
})

test("the signature is bound to the URL, so replaying it elsewhere fails", () => {
  const token = "12345"
  const params = { From: "+14158675310", Body: "STOP" }
  assert.notEqual(
    twilioSignature(token, "https://example.com/api/webhooks/twilio/inbound", params),
    twilioSignature(token, "https://evil.example.com/api/webhooks/twilio/inbound", params),
  )
})
