import { test } from "node:test"
import assert from "node:assert/strict"
import { ownPhoneReviewText, smsComposeHref } from "./own-phone-text"

test("own-phone text asks every guest the same way", () => {
  const t = ownPhoneReviewText({ businessName: "Lakeview Tacos ", reviewUrl: "https://beyondvyu.com/r/lakeview-tacos?touchpoint=sms", customerName: "Maria Lopez" })
  assert.equal(t, "Hi Maria, thanks for coming in to Lakeview Tacos! Would you share how your visit went? It takes a minute: https://beyondvyu.com/r/lakeview-tacos?touchpoint=sms")
  assert.match(ownPhoneReviewText({ businessName: "X", reviewUrl: "u" }), /^Hi, thanks for coming in to X!/)
  // No rating asks, incentives or "loved it" wording.
  assert.doesNotMatch(t, /5[- ]?star|stars|discount|free|loved|happy with/i)
})

test("sms: link keeps the number and encodes the body", () => {
  assert.equal(smsComposeHref("(312) 555-0142", "Hi & thanks"), "sms:3125550142?&body=Hi%20%26%20thanks")
  assert.equal(smsComposeHref("+1 312 555 0142", "a"), "sms:+13125550142?&body=a")
  assert.equal(smsComposeHref("", "a"), "sms:?&body=a")
})
