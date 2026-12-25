# BeyondVyu regional pricing: US anchor, Canada, UK (updated 2026-12-26)

**Decision.** The original US price list is the anchor, priced for easy customer acquisition. Canada and the UK pay the US price converted at the current exchange rate, rounded **down** to the nearest local price ending in 9, so no region pays more than the US in real terms. India (INR) is unchanged.

This replaces the 2026-12-25 list ($79–$449), which priced against mid-market tools and would have made acquisition harder.

| Plan | Locations | AI credits / mo | Team seats | US | Canada | UK | India (unchanged) |
|---|---|---|---|---|---|---|---|
| Free | 1 | 30 | 1 | $0 | C$0 | £0 | ₹0 |
| Starter | 1 | 300 | 2 | **$29** | **C$39** | **£19** | ₹249 |
| Growth | 3 | 1,500 | 5 | **$59** | **C$79** | **£39** | ₹499 |
| Pro | 10 | 5,000 | 15 | **$99** | **C$129** | **£69** | ₹799 |
| Restaurant Group | 5 | 15,000 | 20 | **$249** | **C$339** | **£189** | not sold |

- **Annual billing:** 10× monthly, so two months free. For example, $290, C$390 and £190 for Starter.
- **Same allowance everywhere:** credits, seats and locations are identical in every region. Only the price changes.
- **Taxes:** prices exclude US sales tax, Canadian GST/HST and UK VAT.

## Exchange rates used

| Pair | Rate | Source |
|---|---|---|
| USD → CAD | 1.40 | Finder live rate 5 Nov 2026 (1.4020); 12-month range about 1.35–1.42 |
| USD → GBP | 0.77 | Pound Sterling Live, early December 2026 average 0.7687; HMRC December rate 0.7600; mid-December quotes about 0.78 |

## Real-terms check against the US

| Plan | US | Canada (in USD) | UK (in USD) |
|---|---|---|---|
| Starter | $29 | C$39 = $27.86 (−4%) | £19 = $24.68 (−15%) |
| Growth | $59 | C$79 = $56.43 (−4%) | £39 = $50.65 (−14%) |
| Pro | $99 | C$129 = $92.14 (−7%) | £69 = $89.61 (−9%) |
| Restaurant Group | $249 | C$339 = $242.14 (−3%) | £189 = $245.45 (−1%) |

The UK sits further under at the bottom because the next price ending in 9 (£29) would be 30% above the US price. £19 keeps the UK Starter under the local budget tools; see below.

A test (`regional-plans.test.ts`) checks three things for every Canada and UK price: it is not above the US price in real terms, it is within 15% of it, and it ends in 9.

## Where each region lands against local tools

### US

| BeyondVyu | Competitor | Position |
|---|---|---|
| Starter $29 | ReviewNudger $29 / location; Reputic Plus $29 | Level with the budget tools, with more included (AI drafting, insights, multilingual journey, WhatsApp workspace) |
| Starter $29 | NiceJob $95 · GatherUp ~$99 · REVIEWS.io $89 | About 70% under the mid-market |
| Growth $59 (3 locations) | RevioReputation Starter $59 · ResponseRx $59.99 for one location | Same price, three locations |
| Pro $99 (10 locations) | GatherUp 10 × $60 = $600 | 84% under |

### Canada

Every competitor found bills Canadians in USD, so the real Canadian price is the USD price × 1.40.

| BeyondVyu | Competitor in CAD | Position |
|---|---|---|
| Starter C$39 | ReviewNudger / Reputic ≈ C$41 | Slightly under, billed in CAD with no card FX fee |
| Growth C$79 | RevioReputation ≈ C$83 · ResponseRx ≈ C$84 | Slightly under, for 3 locations |
| Pro C$129 | NiceJob ≈ C$133 (1 location) · GatherUp ≈ C$139 (1 location) | Same price, 10 locations |
| Restaurant Group C$339 | Owner.com C$299 (1 location, website suite) | Similar, for 5 locations |

### UK

| BeyondVyu | Competitor in GBP | Position |
|---|---|---|
| Starter £19 | ReplyReview Starter £199.90/yr (about £16.66 a month, annual only, 50 SMS a month) | In range, and available monthly |
| Starter £19 | ReviewNudger $29 ≈ £22 | Slightly under |
| Starter £19 | Starrly £49 · Reeview from £49 | 61% under the UK-built tools |
| Growth £39 | Starrly / Reeview £49 for one location | Under, for 3 locations |
| Pro £69 | Feefo Essential £99 | 30% under, for 10 locations |
| Restaurant Group £189 | Feefo Enhanced £249 · Trustpilot Plus £289 | 24–35% under |

## Credits, seats and locations

| Plan | US price | Credits | Credits per $ | Seats | $ per location |
|---|---|---|---|---|---|
| Starter | $29 | 300 | 10.3 | 2 | $29.00 |
| Growth | $59 | 1,500 | 25.4 | 5 | $19.67 |
| Pro | $99 | 5,000 | 50.5 | 15 | $9.90 |
| Restaurant Group | $249 | 15,000 | 60.2 | 20 | $49.80 |

- **Credits:** AI actions are metered (reply draft 1 credit, insights 2, AI visibility check 2). Feedback collection, QR codes and the review journey are free. The allowance gets cheaper per credit as plans grow, which is the normal volume discount. India's top-up price (₹99 per 100 credits) values the 300 Starter credits at ₹297, inside a ₹249 plan.
- **Same credits in every region.** Allowances are the same everywhere, so a Canadian or UK owner gets exactly what a US owner gets for the same real price.
- **Seats:** rise with each plan (2 / 5 / 15 / 20). Pricing stays per location, not per seat.

## Open issues

1. **Restaurant Group vs Pro.** Pro gives 10 locations for $99; Restaurant Group gives 5 for $249. A 5-location group is better off on Pro unless it needs more than 5,000 AI actions a month, more than 15 seats, or onboarding. The page now labels Restaurant Group as the high-volume plan ("15,000 AI credits, 3x Pro") and keeps the per-location line so the gap reads as deliberate. If you want it to sell, either give it more locations (for example 25) or drop it.
2. **Text messages are unmetered.** SMS sends do not use credits, and no plan caps them. Every text is paid from BeyondVyu's Twilio account: about $0.0083 per text to Canada and about $0.04 to the UK. 300 UK texts cost about £9 against a £19 plan. Consider a monthly text allowance per plan.
3. **No payment route yet.** Razorpay cannot charge USD, CAD or GBP until international payments are enabled. Checkout returns `CURRENCY_NOT_ENABLED`.
4. **Exchange rates move.** Recheck CAD and GBP each quarter. The test fails if a rate change pushes a local price above the US price, once `FX_FROM_USD` in `server/src/utils/regional-plans.ts` is updated.

## How it is built

- `server/src/utils/regional-plans.ts`: the USD, CAD and GBP catalogue, the rates and the plan limits. Plans are seeded at boot (insert-only).
- Migration `20261226000000_regional_pricing_us_anchor` sets every USD, CAD and GBP row to these prices and clears cached Razorpay plan IDs. It supersedes the prices in `20261225000000_regional_pricing`, which also moved Canadian and UK businesses to CAD and GBP.
- `client/lib/regional-pricing.ts` feeds the pricing page, homepage and FAQ structured data, and the FAQ copy. `regional-plans.test.ts` fails if the client and server prices drift apart.

## Sources

- **Exchange rates:**
  - https://www.finder.com/ca/international-money-transfers/currency-exchange-rates/usd-cad-exchange-rate
  - https://www.exchange-rates.org/Rate/USD/CAD
  - https://www.poundsterlinglive.com/data/currencies/usd-pairs/USDGBP-exchange-rate/history/2026
- **Budget tools (Capterra listings):**
  - ReviewNudger: https://www.capterra.ca/software/1110974/ReviewNudger
  - Reputic: https://www.capterra.ca/software/1078920/Reputic
  - RevioReputation: https://www.getapp.ca/software/2142649/revioreputation
  - ResponseRx: https://www.capterra.ca/software/1086612/ResponseRx
  - Reply Champion: https://www.capterra.ca/software/1087221/Reply-Champion
- **UK-built tools:**
  - ReplyReview: https://www.capterra.com/p/10046282/ReplyReview/
  - Starrly: https://www.capterra.com/p/10038721/Starrly/
  - Reeview: https://www.capterra.co.uk/software/1023110/reeview
- **Mid-market:**
  - NiceJob: https://get.nicejob.com/pricing
  - GatherUp: https://gatherup.com/pricing/
  - REVIEWS.io: https://www.trustradius.com/products/reviews-io/pricing
  - Feefo: https://business.feefo.com
  - Trustpilot: https://uk.business.trustpilot.com/plans
  - Owner.com Canada: https://www.owner.com/ca/pricing
- **Earlier internal research:** [GTM-US-FIRST-LEADS-AND-PRICING.md](GTM-US-FIRST-LEADS-AND-PRICING.md)
