# BeyondVyu: US product test, 2026-12-25

The product was tested as a US owner (a Mexican restaurant in Chicago, IL, linked to a real Google listing) and as that owner's guests. The run used a local backend and frontend plus the live site. Everything below was run, not assumed.

## Verdict

The core idea works and is compliant: a guest rates, ticks what stood out, gets a draft written from their own words, and every rating sees the same "Post on Google" button. That matches what US owners need. Since 2026, Google and the FTC punish review gating and suppression, and 47% of US consumers avoid businesses with fewer than 20 reviews.

Two blockers stop it being sold in the US today. Both need the owner of the accounts, not code:

1. **The production backend is down.** `review-ewye.onrender.com` accepts the connection but sends 0 bytes in 120 s, on every try over several hours. The website (beyondvyu.com) loads, but nothing behind it works: signup, the guest flow and the dashboard. **Fix:** open the Render dashboard and check whether the service is suspended, failed to deploy, or crash-looping (see docs/RENDER-KEEP-WARM.md).
2. **US owners cannot pay.** Razorpay rejects USD ("Currency provided is not supported"). International payments on Razorpay are not self-serve and must be requested from Razorpay support. **Fix:** ask Razorpay to enable international/USD, or add Stripe for non-INR plans. The product now shows a clear message instead of a 500 (see below).

## Fixed and verified in this pass

| # | Problem found | What changed | Proof |
|---|---|---|---|
| 1 | **Dinner rush:** 6 guests at once → 5 got HTTP 429 and a broken draft. Limits were keyed per IP, and a restaurant's guests share its Wi-Fi. | Guest AI limits keyed per client IP (`cf-connecting-ip`): 12 per 10 s burst, 30 per minute per endpoint, 1500 per day. Owner limits unchanged. `server/src/middleware/rate-limit.ts`, `routes/ai.ts` | 6/6 simultaneous guests got real AI drafts, 0 errors |
| 2 | **Broken fallback draft:** when AI is unavailable or the owner is out of credits, the guest saw a raw chip list: "Taste & Flavor, Freshness, Presentation. Waited forty minutes…" | The fallback now gets only the guest's own words and turns chips into a sentence that fits the rating. `client/lib/review-help.ts`, `feedback-flow.tsx` | Real browser, credits exhausted (HTTP 402): "Waited forty minutes for cold fries. I was disappointed with the taste and flavor, freshness, and presentation." 5★ chips only: "I liked the taste and flavor, freshness, and presentation." |
| 3 | **US checkout:** a bare "Internal server error" | Returns 503 `CURRENCY_NOT_ENABLED` with "Card payments in your currency are not switched on yet. Email support and we will set up your plan by hand." The log says to enable international payments. `server/src/routes/payments.ts` | Live call as the US owner |
| 4 | **Gap verdict contradicted itself:** onboarding said "High", the dashboard said "Low" | Onboarding now asks the server for the same competitor check as the dashboard (same type, nearby), instead of using the owner's own name search | Both now say **Low** against the same 3 nearby Mexican restaurants |
| 5 | **India-only examples shown to US owners:** "Jain options", "EMI", "AMC contracts", "+91 98765 43210", "98200 12345", "e.g. Priya" | The examples follow the business country: settings, onboarding (from the browser time zone), the guest WhatsApp field, the WhatsApp sign-up page, and the report card. New `client/lib/locale-examples.ts` | US onboarding shows "e.g. Vegan options". Tests cover every industry for US/GB/CA |
| 6 | "Drafts generated: 0" while credits were being used | Relabelled "Saved drafts: saved when posted to Google", which is what it counts | n/a |
| 7 | WhatsApp labelled "Core product" on a US dashboard (only 32% of US adults use WhatsApp; SMS is the expected business channel) | Badge shown only for India businesses; "WABA" spelled out | n/a |

Tests: client 20/20, server suites all pass (industry 111/111, voice 17/17, WhatsApp, Meta, review options), `scripts/test-industry-and-reviews.ts` passes, and both `tsc --noEmit` runs are clean.

## US texting: iMessage, SMS and what to do when the keys arrive

**The short answer:** no official API sends a blue-bubble iMessage. Apple Messages for Business only lets the customer start the chat (plus invite-only "Invitations" for large approved brands in 2026). The unofficial "iMessage APIs" run on Mac farms against Apple's terms, and numbers get banned. So the US plan has three layers:

1. **Today, free, arrives as iMessage: "Text from my phone".** *New in this pass*, on the Send page and the Multi-Platform page. It opens the owner's own Messages app with the request written. It is sent person to person from the owner's number, so iPhone guests get a blue bubble from a number they know. No keys, no carrier registration, no cost.
2. **Platform texts (Twilio SMS).** These work end to end now, tested against a local stand-in for Twilio:
   - US numbers are read correctly in any format, e.g. (312) 555-0101 → +13125550101.
   - Each text opens with the business name, ends with "Reply STOP to opt out.", and fits in one SMS segment.
   - A customer is asked at most once per 30 days, and the owner must confirm the customer agreed.
   - STOP, and now sentence opt-outs like "please stop texting me", block further texts; START re-enables them.
   - A guest's real reply ("the food was cold") lands in the owner's inbox. Before this pass it was dropped.
3. **Later: RCS with SMS fallback.** RCS reaches most iPhones on iOS 18 or later with a branded sender and fallback to SMS. US carrier onboarding takes about 5–9 weeks and costs about $500 one-time. It is worth doing once texting volume is real.

**Bugs fixed in the text flow:** the Multi-Platform page treated US numbers as Indian (it defaulted to IN). It skipped the STOP line, the 30-day cap and the consent check. "Send all at once" asked one customer by text, WhatsApp and email together. "Sequential" promised WhatsApp and email follow-ups that nothing ever sent. All four paths now use one shared send routine (`server/src/services/review-request-send.ts`), with one ask on one channel.

**When the Twilio keys arrive, in this order:**
1. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_MESSAGING_SERVICE_SID` (preferred) or `TWILIO_PHONE_NUMBER`.
2. Point the number's "A message comes in" webhook at `https://<api-host>/api/webhooks/twilio/inbound?key=<TWILIO_WEBHOOK_TOKEN>`. Set `TWILIO_WEBHOOK_BASE_URL` too, so Twilio's signature is checked.
3. Register for A2P 10DLC. **Rule that shapes the system:** a platform that texts on behalf of many businesses is an ISV. Each business must be registered as its own Brand and Campaign; one BeyondVyu registration cannot cover every restaurant. Standard brand vetting is about $41.50 one-time per brand, plus campaign fees.
   - **First US customers:** register them one by one in the Twilio console.
   - **Next build:** per-business sender fields (Messaging Service SID and registration status on each business) and Trust Hub API onboarding.
4. Set `TWILIO_A2P_10DLC_STATUS=approved` only once a campaign is approved. Until then owners see "US carriers may filter texts until carrier registration for your business is finished."
5. Leave `TWILIO_API_BASE` unset in production. It exists only for tests.

**Rules checked:** the FCC's "revoke-all" part of the consent-revocation rule is delayed to 31 Jan 2027. A single confirmation text within 5 minutes of an opt-out is allowed now, and the product sends exactly one.

## Still open, ranked (your decision or bigger work)

1. **Guests spend the owner's AI credits.** The free plan's 30 credits ran out after about 30 guests. From then on, every guest gets the plain fallback instead of an AI draft. A busy restaurant hits that in one evening. Options: don't charge guest drafts (they are cheap, and they are the product), or give free accounts a guest-draft allowance separate from owner credits.
2. **Pricing ladder:** Pro is $99 for 10 locations, but Restaurant Group is $249 for 5. Competitors: Podium $399–599/mo on an annual contract; Birdeye $299–449 per location; NiceJob $75–125/mo. Starter at $29 is a strong wedge; the top of the ladder needs fixing.
3. **"Import Google reviews" brought in no review text.** The Places API returns at most 5 reviews per place anyway. Full history needs the Google Business Profile API (owner OAuth).
4. **The guest topic screen has 27 chips in 6 groups.** That is too much on a phone, at a table. The top 6–8 for the industry, with "more" behind a tap, would cut drop-off.
5. **Signup asks for 2 consent checkboxes** (GDPR-style), and the cookie banner covers about 25% of a phone screen. US visitors expect one line ("By signing up you agree…").
6. **The landing headline is vague** ("Understand every customer experience"). A US owner wants the outcome in a few words: more Google reviews from real customers, with no gating.
7. **Any Google listing can be linked** to any business. The dashboard later warns "Listing mismatch", but onboarding does not stop it.
8. **Brevo owner-alert email fails locally** ("Unauthorized IP address"). Check the Brevo IP allowlist covers Render's outbound IPs, or alerts will silently fail in production too.
9. **Google's 2026 on-site rule (verify).** Several 2026 sources say Google now targets reviews collected at the business:
   - kiosks and shared tablets
   - by some readings, pressure while the guest is still there
   - asking guests to name staff

   None quotes Google's own policy page, so check it directly. BeyondVyu never uses a shared device; the guest scans with their own phone. The safest product additions:
   - a **"Not now? Text me the link"** option on the guest page, so posting can happen after the visit
   - owner guidance that says "give every guest the code, any time" rather than "get it done at the table"
   - custom topics that are never staff names

   Sources: https://www.threechaptermedia.com/blog/google-review-policy-2026, https://ominvo.com/blog/day-72-google-banned-review-tablet
10. **The 3★ draft can sound positive:** at 3★ the AI wrote "The taste, flavor… were good" for neutral chips. Minor; worth a prompt tweak.

## Sources

- Review gating banned and enforced, 2026: https://www.mainstreethost.com/blog/google-review-policy-update-april-2026/, https://www.widewail.com/blog/google-just-doubled-down-on-review-integrity.-heres-your-playbook, https://www.vendasta.com/markdown/blog/review-gating.md
- FTC Consumer Review Rule (suppression banned, no small-business exemption, warning letters): https://www.federalregister.gov/documents/2024/08/22/2024-18519/trade-regulation-rule-on-the-use-of-consumer-reviews-and-testimonials, https://www.arnoldporter.com/en/perspectives/blogs/consumer-products-and-retail-navigator/2026/01/ftc-warning-letters-over-consumer-review-rule
- BrightLocal 2026 (97% read reviews; 74% care about the last 3 months; 47% avoid <20 reviews; AI recommendations 6%→45%): https://www.brightlocal.com/research/local-consumer-review-survey/
- Competitor pricing: https://www.costbench.com/compare/birdeye-vs-podium/, https://www.g2.com/products/birdeye/pricing, https://www.truereview.co/post/birdeye-vs-podium-vs-nicejob-vs-truereview-an-honest-comparison
- Razorpay international payments are on request: https://razorpay.com/docs/payments/international-payments.md
- WhatsApp vs SMS in the US: https://www.pewresearch.org/internet/2026/01/15/americans-social-media-use-2025/, https://www.eztexting.com/report/2026-consumer-texting-behavior-report
- SMS rules (TCPA, 10DLC): https://www.infobip.com/blog/tcpa-compliance-sms, https://www.dailystory.com/blog/10dlc-registration-for-sms-marketing/
- 10DLC for platforms (ISV: each customer its own brand): https://help.twilio.com/articles/53502193289755, https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv
- FCC revoke-all rule delayed to Jan 31, 2027: https://www.burr.com/telephone-consumer-protection-act/the-fcc-delays-effective-date-of-tcpa-revoke-all-rule-until-january-31-2027, https://www.privacyworld.blog/2026/01/fcc-extends-waiver-of-tcpa-consent-rule-providing-stop-one-means-stop-all/
- RCS on iPhone, US onboarding and SMS fallback: https://www.twilio.com/en-us/blog/insights/rcs-vs-imessage, https://getkanal.com/blog/apple-rcs-2026
- Apple Messages for Business (customer-initiated; 2026 Invitations): https://mobileecosystemforum.com/2026/03/30/apples-business-messaging-invitations-a-new-messaging-experience-for-ios/, https://missblue.dev/blog/apple-messages-for-business-api
- Places API 5-review cap: https://dev.to/reviewlakeio/google-places-api-pricing-and-google-maps-api-cost-2026-1m6d
