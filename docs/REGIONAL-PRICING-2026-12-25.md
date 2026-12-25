# BeyondVyu regional pricing: US, Canada, UK (2026-12-25)

**Decision.** Each country gets its own price list, set level with or slightly below the review tools sold there. Prices are not a currency conversion of the US list. India (INR) is unchanged.

| Plan | Locations | AI credits / mo | Team seats | US (USD) | Canada (CAD) | UK (GBP) | India (INR, unchanged) |
|---|---|---|---|---|---|---|---|
| Free | 1 | 30 | 1 | $0 | C$0 | £0 | ₹0 |
| Starter | 1 | 300 | 2 | **$79** | **C$109** | **£59** | ₹249 |
| Growth | 3 | 1,500 | 5 | **$149** | **C$199** | **£119** | ₹499 |
| Restaurant Group | 5 | 15,000 | 20 | **$249** | **C$329** | **£199** | not sold |
| Pro | 10 | 25,000 (INR: 5,000) | 25 (INR: 15) | **$449** | **C$599** | **£349** | ₹799 |

- **Annual billing:** 10× the monthly price, so two months free.
- **Billing currency:** set by the business's country. Canada pays CAD, the UK GBP, India INR, and every other country USD.
- **Taxes:** prices exclude US sales tax, Canadian GST/HST and UK VAT.

## What was wrong before

- **Price gap.** US Starter was $29, which put it in the $7–$29 budget-tool price war (ReviewNudger, Reputic, about $29) and 70% under every full review platform. Canada and the UK were billed the same USD prices.
- **Inverted ladder.** Pro gave 10 locations and 5,000 credits for $99, while Restaurant Group gave 5 locations and 15,000 credits for $249. Pro now sits above Restaurant Group on every limit.

## Competitors (checked 2026-12-25)

| Vendor | Price | Basis | Source |
|---|---|---|---|
| NiceJob | Starter $95, Pro $135 / mo | USD only, no contract | Own pricing page |
| GatherUp | ~$99 single location; $60 / location multi-location | Annual | Own pricing page (via search) |
| REVIEWS.io | Growth $89, Professional $159 / mo | Month-to-month, 20% off annual | TrustRadius listing (third-party) |
| Marqii | $90 / $145 / $180 / $250 per location / mo | Annual | Own pricing page |
| Grade.us | $60 per location, 3-location minimum ($180) | Agency-oriented | G2 / TrustRadius (third-party) |
| Reputation.com | ~$80 per location (Rep Core) | Quote-based | Third-party, unconfirmed |
| Broadly | $199 / $299 / $699 / mo | 12-month contract, setup fees | Own pricing page |
| Owner.com | US $249 / $499; Canada C$299 / C$599 | Month-to-month; broader restaurant marketing suite | Own pricing pages (US and /ca) |
| Birdeye | ~$299 / $349–399 / $449–499 per location | Annual, quote-only | Third-party estimates |
| Podium | ~$399 / $599 / mo | Annual | Third-party estimates |
| Trustpilot Plus | US from $319; UK from £289 / mo per domain | 12-month commitment | Own plans pages (US and UK) |
| Feefo | Essential from £99, Enhanced £249 / mo | UK | Own site (via search) |
| Budget tools | ~$29 | Single-feature | ReviewNudger, Reputic |

No public price: Ovation, Tattle, Swell, Signpost, RepuGen.

Exchange rates used: USD/CAD ≈ 1.40, USD/GBP ≈ 0.74–0.75.

**Closest comparables.** NiceJob, GatherUp and REVIEWS.io are the closest: self-serve, priced per location, focused on reviews. Birdeye, Podium, Broadly, Owner.com and Trustpilot are broader or contract-bound. They show the ceiling but are not the reference price.

## Where each price lands

### US

| Plan | BeyondVyu | Nearest comparable | Gap |
|---|---|---|---|
| Starter | $79 | NiceJob $95 · GatherUp ~$99 · REVIEWS.io $89 | 11–20% under |
| Growth (3) | $149 ($50/loc) | GatherUp 3 × $60 = $180 | 17% under |
| Restaurant Group (5) | $249 ($50/loc) | GatherUp $300 · Marqii from $450 | 17% under |
| Pro (10) | $449 ($45/loc) | GatherUp $600 · Reputation.com ~$800 | 25% under |

### Canada

NiceJob and GatherUp bill Canadians in USD, so a Canadian owner actually pays the USD price × 1.40.

| Plan | BeyondVyu | Nearest comparable in CAD | Gap |
|---|---|---|---|
| Starter | C$109 | NiceJob ≈ C$133 · GatherUp ≈ C$139 | 18–22% under |
| Growth (3) | C$199 (C$66/loc) | GatherUp ≈ C$252 | 21% under |
| Restaurant Group (5) | C$329 (C$66/loc) | GatherUp ≈ C$420 · Owner.com C$299 (1 location, website suite) | 22% under GatherUp |
| Pro (10) | C$599 (C$60/loc) | GatherUp ≈ C$840 | 29% under |

C$99 was considered for Starter. It would be 26–29% under, well past "slightly less", and out of line with the 17–20% gap in the US and UK. Owner.com prices Canada at about 1.2× its USD price, and C$109 is about 1.38×, so it still reads as a local price.

### UK

| Plan | BeyondVyu | Nearest comparable in GBP | Gap |
|---|---|---|---|
| Starter | £59 | REVIEWS.io ≈ £66 · NiceJob ≈ £71 · GatherUp ≈ £74 · Feefo £99 | 11–40% under |
| Growth (3) | £119 (£40/loc) | GatherUp ≈ £133 · REVIEWS.io Professional ≈ £118 | level to 11% under |
| Restaurant Group (5) | £199 (£40/loc) | GatherUp ≈ £222 · Feefo Enhanced £249 | 10–20% under |
| Pro (10) | £349 (£35/loc) | GatherUp ≈ £444 · Trustpilot Plus £289 (1 domain, 12-month) | 21% under GatherUp |

## How it is built

- **Server catalogue:** `server/src/utils/regional-plans.ts` holds the USD, CAD and GBP plans. They are seeded at boot (insert-only). Migration `20261225000000_regional_pricing` reprices the existing USD rows, clears their cached Razorpay plan IDs, and moves Canadian and UK businesses to CAD and GBP.
- **Client price list:** `client/lib/regional-pricing.ts` feeds the pricing page, homepage and FAQ structured data, and the FAQ copy.
- **Drift test:** `server/src/utils/regional-plans.test.ts` fails if the client and server price lists disagree.
- **Currency mapping:** `billingCurrency()` and `currencyForCountry()` map IN→INR, CA→CAD, GB→GBP, else USD. A test checks they agree.

## Still not done (blocks taking money outside India)

1. **Razorpay can't charge USD, CAD or GBP until international payments are enabled.** Until then checkout returns `CURRENCY_NOT_ENABLED`. Alternatively, use a merchant of record such as Paddle, which also handles VAT and GST/HST.
2. **Credit top-ups are INR-only.** Non-INR accounts are routed to support.
3. **Text costs.** UK texts cost about $0.04 each on BeyondVyu's Twilio account. 300 texts is about $12 against a £59 plan. That's acceptable, but watch it.
4. **Recheck competitor prices before each quarterly review.** Most per-location figures above are from vendor pages that change without notice.

## Sources

- NiceJob: https://get.nicejob.com/pricing
- GatherUp: https://gatherup.com/pricing/
- REVIEWS.io (third-party): https://www.trustradius.com/products/reviews-io/pricing; official page: https://www.reviews.io/front/pricing-plans
- Marqii: https://www.marqii.com/pricing
- Grade.us (third-party): https://www.g2.com/products/grade-us/pricing
- Owner.com: https://www.owner.com/pricing, https://www.owner.com/ca/pricing
- Broadly: https://broadly.com/pricing
- Trustpilot: https://business.trustpilot.com/plans, https://uk.business.trustpilot.com/plans
- Birdeye: https://birdeye.com/blog/what-does-birdeye-cost (estimates; no public price)
- Podium: third-party estimates (eesel.ai, pabau.com reviews of Podium pricing); no public price
- Feefo: https://business.feefo.com
- Earlier internal research: [GTM-US-FIRST-LEADS-AND-PRICING.md](GTM-US-FIRST-LEADS-AND-PRICING.md)
