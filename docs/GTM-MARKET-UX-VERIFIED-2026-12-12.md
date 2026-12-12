# BEYONDVYU — Verified Market, Buying-Intent, GTM and UX Analysis

**Date:** 12 December 2026  
**Supersedes (as analysis):** the pasted “BeyondVyu: Global market, buying-intent and GTM analysis” draft, and reconciles it with `docs/GTM-US-FIRST-LEADS-AND-PRICING.md`.  
**Scope:** verify every material factual claim in the draft; correct the market/GTM conclusions; add a UX workstream grounded in the actual product; separate what ships now from what is blocked.  
**Non-negotiable constraint:** WhatsApp automation and reputation management are **kept as they are**. This document recommends additive UX around them, never removal, replacement or regression. See §6.7.

**Evidence grades used throughout**

| Grade | Meaning |
|---|---|
| **A** | Primary/official source: regulator, platform documentation, statute, company’s own pricing page, peer-reviewed or working paper. |
| **B** | Reputable secondary source with a named sample/method, or official data reported through a reliable intermediary. |
| **C** | Vendor claim, blog aggregation, or small/unverifiable sample. Directional only; never used alone to justify a price or a legal position. |
| **D** | Unverified / contradicted / not found. Must not be repeated in sales or marketing copy. |

Where a number is our own estimate, it is labelled **estimate** and the assumptions are shown.

---

## 0. Executive verdict

1. **The demand thesis survives verification; several of the draft’s numbers do not.** The strongest verified facts are: 97% of consumers read local reviews; 47% will not use a business with fewer than 20 reviews; 47% of US SMBs have fewer than 20 Google reviews; 89% expect a reply; 74% only trust reviews from the last three months (BrightLocal 2026, **A/B**). Those four facts alone justify the category. They do **not** justify “restaurants are starving for reviews”: food-and-drink is the *best*-reviewed industry in BrightLocal’s SMB sample (35% under 20 reviews, 21% over 50).

2. **The real wedge is follow-through, not review volume.** 64% of SMBs ask for reviews, but only 51% reply; 42% of consumers are unlikely to use a business that ignores reviews, and 50% are put off by generic replies. Restaurants sit at 60% reply. The gap BeyondVyu can own is **complaint → owner → fix → proof**, not “another review link”. This is also the only wedge that survives Google’s commoditisation of review collection.

3. **The draft’s “AI-written reviews are banned” claim is not supported as stated.** Google’s official policies ban fake engagement, misrepresentation, incentivised reviews and rating manipulation; they do **not** publish a blanket rule against a customer using AI to tidy their own words. The safe product line is the one already in the code and marketing: the customer supplies the experience, AI only edits their words, the customer approves and posts. Sales must not claim “Google-approved AI reviews” (there is no such approval), and marketing must not say “never writes reviews” while shipping a draft generator without qualification.

4. **The GBP Reviews API claim needs correcting in the draft’s favour and against it.** The new `v1alpha` Reviews API is real (8 December 2026), but the “60 days” is **not an approval wait**: Google requires the applicant to manage a verified, active Business Profile for **60+ days** and to have a website; then it reviews the application (Google’s FAQ says within 14 days), and approval shows as **300 QPM** instead of 0 QPM. This is a real onboarding dependency for BeyondVyu’s own Google Cloud project and should be checked this week.

5. **The pricing ladder is internally incoherent and must be fixed before outbound.** Today Pro is **$99 for up to 10 locations**, while Restaurant Group is **$249 for 5 locations**. A rational buyer picks Pro and gets double the locations for 40% of the price. Growth is $59 for 3 locations. The ladder punishes the exact multi-location buyer the GTM targets. Worse, **no “plan-only” feature is actually enforced**: Free accounts can already use AI drafting, GBP sync, tasks and SMS/email requests, and `teamSeats` and trials are dead schema (§6.3.4). The tiering is currently copy, not behaviour. Fix packaging first; then test price.

6. **The draft under-prices the product relative to verified competitors.** Marqii charges **$90–$250 per location/month on an annual contract**; Birdeye is reported at **$299–$449 per location/month**; even self-serve Reviewshake is **$29/$59/$99 per account**, not per location. BeyondVyu at $59 for three locations is $19.67/location — an order of magnitude below restaurant-specific tools, with no proof to justify a premium yet. The answer is not “stay cheap”; it is “charge per location, prove value in 30 days, no contract”.

7. **The draft’s lead numbers are stale.** The canonical files hold **3,217 CSV rows / 3,220 ledger IDs** across 19 states, not 2,208. The newest batch is 653 rows. Do not rebuild; work the top 100 `PRIORITY.csv` rows and verify by phone.

8. **UX is the GTM, not a later polish pass.** The buyer is a 2–10-unit restaurant operator: 98% of SMB owners do their own marketing, 28% say it feels too technical, and 25% doubt marketing makes a difference. A shift manager will not attend a 45-minute onboarding, learn a new information architecture, or read eight dashboard panels. The product wins if **setup < 10 minutes, guest flow ≤ 3 taps, daily check < 2 minutes, multi-location comparison < 5 minutes**. Those are testable, sellable promises.

9. **The biggest UX risk is a split product that is also half-hidden.** The codebase contains a legacy `/dashboard` and a parallel `/v2` (GBP, inbox, tasks, WhatsApp, Instagram, multi-platform). If both are exposed without a clear “beta” frame and a single navigation model, every new user pays a wayfinding tax. In production `/v2` is currently gated away from every real user (`feature-flags.ts:8`) while pricing and billing still sell its features. Unify the shell or label `/v2` explicitly; do not delete either surface.

10. **Compliance debt is now revenue debt.** Terms still list a **Lite ₹100** plan that is hidden from pricing; there is **no registered entity or postal address** on Terms/Contact; the privacy policy is India-DPDP-centric with no GDPR/CCPA/DPA posture; US SMS lacks 10DLC; production Brevo env vars are absent; and the Meta WABA is blocked by `131042`. These are not “later” items if the target is US restaurants.

11. **What to do next, in order:** (a) fix the plan ladder, Terms and entitlement enforcement; (b) close the two P0 promise gaps (onboarding “all set” before the business exists; advertised private feedback that does not exist); (c) instrument activation and the four core journeys; (d) ship a “Today” home and a 3-tap guest flow; (e) verify GBP API quota and production email; (f) run 100 hand-dialled Houston calls against the top of `PRIORITY.csv`; (g) only then test $79/location with 10 real buyers.

---

## 1. Method and limits

**What was done**

- Re-read the product surface (pricing table, dashboard, health check, marketing claims, Terms/Privacy) and statically audited all 50 `client/` routes plus the server plan, entitlement, integration and compliance code. Findings are file-and-line referenced in §6.3 and §7.
- Checked each material claim against the primary source where one exists: BrightLocal’s 2026 reports, Google’s Maps/GBP documentation and 2025 Trust & Safety report, Meta’s WhatsApp pricing documentation, the FTC rule and penalty schedule, the W3C WCAG 2.2 quick reference, web.dev Core Web Vitals, and vendor pricing pages (Marqii, Reviewshake, GatherUp, NiceJob, BrightLocal).
- Used secondary sources only where the primary is paywalled or absent (Podium, Birdeye, Ovation participation claims), and graded them **C**.
- Reconciled the analysis with the existing lead files and the product’s actual plan/entitlement code.

**What was not done**

- No customer interviews, no live usability tests, no session replay, no paid panel. Those are proposed in §6.6, not claimed here.
- No access to BrightLocal’s full paid report or raw data; figures are the published summary.
- No legal advice. Items marked “lawyer” require a qualified adviser in the relevant jurisdiction.
- No verification of the draft’s proprietary market-size numbers where no source was given; those are treated as **D** and replaced with a bottoms-up estimate.

**How to read the claim ledger**

- **Verified** = primary source says it, within the stated scope.
- **Partly** = directionally right but the scope, date, sample or wording is wrong.
- **Contradicted** = a better source says otherwise.
- **Unverified** = no primary source found; do not repeat.

---

## 2. Claim ledger — what survives, what must be corrected

| # | Claim in the draft | Verdict | Evidence (source, date) | What to say instead / implication |
|---|---|---|---|---|
| 1 | 97% of consumers read local reviews | **Verified** | BrightLocal Local Consumer Review Survey 2026, published 21 Oct 2026 (**A/B**, vendor survey) | Safe. Cite BrightLocal and the year. Do not imply it is an independent academic study. |
| 2 | 41% “always” read reviews, up from 29% | **Verified** | Same (**A/B**) | Safe; a genuine 12-point jump. |
| 3 | 45% use ChatGPT-style tools for local recommendations, up from 6% | **Verified** | Same (**A/B**) | Safe, but do not convert “use” into “trust” or “prefer”. 40% trust AI recommendations; 32% do not. |
| 4 | Google is used by 71% of local searchers, down from 83%; Apple Maps 27%, up from 14% | **Verified** | Same (**A/B**) | Safe. Also note 61% *start* on Google (52% Search + 9% Maps). |
| 5 | 47% of consumers won’t use a business with fewer than 20 reviews | **Verified** | Same; also BrightLocal SMB Report 2026 (**A/B**) | Safe. Only 9% will use a business with five or fewer. |
| 6 | 47% of SMBs have fewer than 20 Google reviews | **Verified** | BrightLocal SMB Marketing Report 2026, n=1,002 US owners, 1–50 employees (**A/B**) | Safe. 16% have more than 50. |
| 7 | 54% of home-trade businesses and 35% of food-and-drink businesses have fewer than 20 reviews | **Verified** | Same, industry table (**A/B**) | Safe. But the food-and-drink number **weakens**, not strengthens, a “restaurants lack reviews” pitch. Use it to segment: restaurants need *response and recovery*, not basic collection. |
| 8 | 89% of consumers expect a response; 42% are unlikely to use a business that ignores reviews; 19% expect same-day; 81% within a week; 50% are put off by generic replies | **Verified** | BrightLocal LCRS 2026 (**A/B**) | Safe, and the most under-used facts in the draft. They justify the inbox/task UX. |
| 9 | Social Places surveyed 2,122 decision-makers; 97.12% read reviews; 88.03% say positive reviews make them more likely to choose | **Partly** | Social Places 2025 Digital Marketing & Customer Experience Report (**B/C**) | The 2,122 figure refers to marketing decision-makers; the consumer percentages come from the same report but should not be presented as a representative consumer sample. Prefer BrightLocal for consumer claims. |
| 10 | Google blocked/removed 292 million policy-violating reviews in 2025 while publishing 1 billion+ | **Verified** | Google blog, “New ways we’re protecting businesses on Maps”, 16 Apr 2026 (**A**) | Safe. Add the rest of the same release for credibility: 79M edits blocked, 782k accounts restricted, 13M fake profiles removed. |
| 11 | Google’s new Reviews API arrived 8 December 2026 and requires a 60-day approval | **Partly / Contradicted** | Google Business Profile “Latest updates”, 8 Dec 2026; Prerequisites; Reviews API docs (**A**) | The API is real. The 60 days is a **verified, active Business Profile for 60+ days** requirement before applying, not a 60-day approval queue. Google reviews the application (FAQ: within 14 days); approval = 300 QPM, not 0. |
| 12 | The API exposes list/get/search, review summary and reply | **Verified** | Google Reviews API v1alpha docs (**A**) | Also: 50 reviews/page; verified locations only; replies are moderated and can be `PENDING`/`APPROVED`/`REJECTED`; same `business.manage` scope; separate quota. |
| 13 | The FTC Consumer Reviews Rule took effect 21 October 2024; penalties up to $53,088 per violation; warning letters went to 10 companies | **Verified (with a date fix)** | FTC final rule 16 CFR 465; FTC penalty announcement; FTC warning-letter blog, Dec 2025 (**A**) | The warning letters were announced in **December 2025**, not April 2026. $53,088 is the 2025 inflation-adjusted maximum and remains the operative figure in 2026 according to multiple trackers; confirm before quoting in a legal context. |
| 14 | Review gating is illegal | **Partly** | FTC rule (review suppression); Google “Rating manipulation” policy (**A**) | “Gating” is not a statutory term. What is prohibited: suppressing negative reviews, conditioning incentives on sentiment, and manipulating ratings. The product’s “same Google path for every rating” is the defensible design. Say that, not “gating is illegal”. |
| 15 | Google bans AI-written reviews | **Unverified / overstated** | Google Maps UGC policy: fake engagement, misrepresentation, incentivised reviews, rating manipulation (**A**); no explicit AI-text rule found | Do not claim a blanket ban. Google requires a genuine experience and may remove content it judges inauthentic. The safe claim: “the customer supplies the experience; AI only tidies their own words; the customer edits and posts.” |
| 16 | Podium costs ~$399–$599/month on 12-month terms | **C** | Third-party pricing trackers, Sept 2026 (**C**); Podium does not publish prices | Use as a range with “reported”, never as a fact in a proposal. The GTM point (sales-led, annual, expensive) is sound. |
| 17 | Marqii costs $145–$250 per location/month | **Verified (and richer)** | Marqii pricing page, Dec 2026 (**A**) | Base $90, Growth $145, Scale $180, Full $250 per location/month, **annual contract**. Managed responses $100–$375/month; review generation $100 platform + $15/1,000 SMS. |
| 18 | Reviewshake is $29/$59/$99 | **Verified** | Reviewshake pricing page, Dec 2026 (**A**) | Per **account**, 14-day trial, no contract, no setup fee; Agency $199. A direct self-serve benchmark. |
| 19 | GatherUp is ~$99/month | **Partly** | GatherUp pricing page / third-party summaries (**B**) | Single location $99/month billed annually; multi-location $60/location/month (2–10, annual); monthly rates higher (~$75). 14-day trial. |
| 20 | NiceJob is ~$75–$95/month | **Partly** | NiceJob pricing page snapshots, 2026 (**C**) | The page has shown both $75/$125 and $95/$135 during 2026. Quote “from ~$95/month as of Nov 2026” or avoid a precise figure. No contract; Sites add-on $99 + $199 setup. |
| 21 | BrightLocal is a cheap citation tool | **Partly** | BrightLocal pricing/citation pages (**B**) | Platform from ~$41/location/month; Citation Builder is pay-as-you-go from $3.20/site (down to ~$2 in bulk). It is an SEO platform, not a restaurant feedback tool. |
| 22 | Ovation gets ~20% survey participation vs ~0.1% for long surveys | **C** | Ovation and partner pages (**C**) | Vendor claim; useful as a design target, not a market fact. The mechanism (2-question SMS) is the lesson. |
| 23 | US restaurant industry is ~$1.55T with >1M locations | **Verified** | National Restaurant Association, 2026 State of the Industry (**A**) | Safe. Census CBP 2023 counts 714,532 NAICS 722 establishments with paid employees; the 1M+ figure includes foodservice beyond that NAICS scope. Use the right denominator for the right claim. |
| 24 | Independent restaurants are the majority; 2–10-unit groups are the sweet spot | **Partly / estimate** | RestaurantData Sept 2026 file: 68.1% independent, 31.8% multi-unit (**B**); no public count of 2–10-unit operators found | Say “roughly two-thirds of tracked locations are independent; multi-unit is about a third” and label the 2–10-unit slice as an estimate. Do not invent a count. |
| 25 | A one-star increase is worth 5–9% more revenue | **Verified (scope)** | Luca, Harvard Business School working paper, 2011, Yelp data (**A**) | It applies to **independent restaurants**, not all businesses, and it is 2011 data. Say that. |
| 26 | B2B cold email is legal in the US without consent | **Verified (conditions)** | CAN-SPAM Act; FTC compliance guide (**A**) | Allowed with accurate headers, a physical postal address, clear opt-out honoured within 10 business days, and no deceptive subject. The absence of a postal address on the site is therefore a live blocker. |
| 27 | GDPR requires a processor contract and transfer mechanism | **Verified** | GDPR Art. 28, Chapter V; EDPB/SCC guidance (**A**) | You need a DPA, sub-processor authorisation and notice, SCCs/transfer assessment, and a lawful basis. A DPDP-only privacy page is not enough for EU/UK buyers. |
| 28 | India DPDP obligations start 13 May 2027 | **Verified (with a date caveat)** | DPDP Rules 2025, notified Nov 2025; PIB; MeitY (**A**) | Core duties: 13 May 2027 (18 months). Consent-manager registration: 13 Nov 2026. Sources differ by one day on notification (13 vs 14 Nov 2025); cite “November 2025” and the 18-month rule. |
| 29 | WhatsApp is template-first; free-form only inside the 24-hour window; Meta fees passed through | **Verified** | Meta WhatsApp Business Platform pricing docs, effective 1 Oct 2026 (**A**) | Add: since 1 Oct 2026, utility templates sent inside the customer-service window are charged; service messages are charged after 1,000 free per business number per month. The 24-hour window resets with each user message. |
| 30 | “2,208 leads” | **Contradicted** | Local files: 3,217 CSV rows, 3,220 ledger IDs, 19 states (**A** for our data) | Use 3,217/3,220. The 653-row December batch is the newest; do not rebuild. |

**The three corrections that matter most**

1. **Restaurants do not have a review-volume problem first; they have a response and recovery problem.** The pitch, onboarding and UX should reflect that.
2. **The “AI review” legal story is nuanced.** Keep the customer-authored, customer-approved design and stop using absolute claims in either direction.
3. **The GBP API dependency is a 60-day business-profile age requirement plus an approval queue**, not a 60-day queue. Check the project quota now.

---

## 3. What the market actually looks like

### 3.1 Demand is real, but it is uneven

The consumer side is strong and getting stronger:

- 97% read reviews; 41% always do (29% in 2025).
- 47% refuse businesses with fewer than 20 reviews; only 9% will accept five or fewer.
- 74% only trust reviews from the last three months; 31% require 4.5+ stars (17% in 2025); 68% require 4+ (55% in 2025).
- 89% expect a reply; 19% expect it the same day; 81% within a week.
- 50% are put off by generic/templated replies; 80% are more likely to use a business that replies to all reviews.

The supply side is weaker than the demand:

- 47% of SMBs have fewer than 20 Google reviews.
- 64% ask regularly, but only 51% reply.
- 80% have some review process; 14% do nothing; 6% do not know they can respond.
- 85% have a Google Business Profile, but only 35% describe it as active; only 22% see Google as a top acquisition channel.
- 98% of owners are responsible for marketing; 25% think it will not make a real difference; 28% say it feels too technical.

**Implication:** the buyer does not need another dashboard that shows stars. They need a system that tells them *which complaint to fix this week*, *who owns it*, and *whether the fix worked*. That is a workflow product with a review-collection front door, not a review-collection product with a workflow tab.

### 3.2 Restaurants are a good beachhead, for different reasons than the draft gives

Verified restaurant facts:

- Food and drink is the **best-reviewed** SMB industry in BrightLocal’s sample: 35% under 20 reviews, 21% over 50, 60% reply, 64% ask.
- Restaurant review volume is high, so the absolute number of negative and unanswered reviews is high even when the percentage is better.
- Unit churn is high: RestaurantData counted 9,541 openings and 8,171 closures in H1 2026; 61% of openings were independent (BofA summary), 47.9% of closures were independent.
- New openings and ownership changes create a vendor re-selection moment.
- Multi-unit operators feel the comparison problem: “which of my five locations is losing stars, and why?”

**So the restaurant thesis is:** high volume + high churn + multi-location comparison + a manager who lives on a phone. Not “restaurants have no reviews”.

### 3.3 Market sizing, bottoms-up (estimate, not a analyst number)

Do not use a top-down “reputation management market is $X billion” figure. Build it from locations:

| Step | Value | Source / assumption |
|---|---|---|
| US NAICS 722 establishments with paid employees (2023) | 714,532 | Census County Business Patterns 2023 (**A**) |
| Independent share of tracked restaurant locations | 68.1% | RestaurantData, Sept 2026 file (**B**) |
| Multi-unit share | 31.8% | Same (**B**) |
| Multi-unit locations in 2–10-unit operators | ~50–60% of multi-unit locations (**estimate**) | No public count found; RestaurantData notes the 20-unit threshold is more meaningful, implying a long tail of small groups |
| Target locations (2–10 units) | ~114k–136k | 227k multi-unit × 50–60% (**estimate**) |
| English-speaking, metro, serviceable share | ~40% (**estimate**) | Excludes rural, non-English-first, and chain-dominated markets |
| Serviceable locations | ~46k–54k | Arithmetic |
| ARR per location at $79/month | $948 | Proposed price |
| **SAM (annual)** | **~$43M–$51M** | 46k–54k × $948 |
| 3-year SOM at 0.5–1.0% of SAM | ~$215k–$510k ARR | Requires ~45–110 locations at $79, or ~15–30 five-location groups |

This is small enough to be reachable by a founder-led sales motion and large enough to matter. It also shows why **$29 single-location deals cannot fund outbound**: the math only works with multi-location ACV or self-serve volume.

### 3.4 The buyer and the buying committee

| Role | Cares about | What blocks the sale | UX implication |
|---|---|---|---|
| Owner / operator (2–10 units) | Stars, covers, complaints, staff accountability | “I don’t have time to learn this”; “I already have a Google alert”; “Podium wants a 12-month contract” | 10-minute setup; one screen; no training; cancel anytime |
| Director of Operations | Location comparison, repeat complaints, audit trail | No per-location roll-up; no task ownership; no export | Location health table; owner/due date; CSV/PDF |
| General Manager | Daily inbox, replies, shift handover | Login friction; mobile layout; unclear “what next” | Mobile-first inbox; 2-tap reply; “assign to” |
| Marketing agency / consultant | White-label, client reporting, margin | No agency plan; no white-label; no API | Agency tier later; export first |
| Guest | 30 seconds, no app, no account | Long form; forced login; rating-gated path | 3 taps; optional identity; same path for all ratings |

**Disqualifiers:** chains >50 units, franchise systems with mandated vendors, businesses with <10 reviews and no website, 4.8★ with 3× the local median reviews, and any healthcare buyer before a BAA exists.

---

## 4. Buying-intent model that actually predicts a sale

The draft’s “verified lead” definition is directionally right (registry → Google → phone → email), but it mixes *existence* with *intent*. Separate them:

### 4.1 Fit score (is this our buyer?)

| Signal | Weight | Source | Why |
|---|---|---|---|
| 2–10 locations, independent or small group | +30 | TABC/licence data, website, Google | The product’s multi-location UX and price fit |
| Full-service or fast-casual, average ticket $15–$60 | +10 | Menu/website | Enough volume to generate reviews |
| English-speaking market | +10 | Address/website | Current product language and support |
| Owner/ops contact reachable | +10 | Website, licence, LinkedIn | Founder-led sales |
| Already using a review tool or agency | +5 | Website badges, “review us” links | Budget exists; switching cost exists |
| Chain/franchise >50 units | −40 | Brand site | Procurement, mandated vendors |
| <10 reviews and no website | −20 | Google | Probably inactive or too early |

### 4.2 Pain score (is it urgent?)

| Signal | Weight | How to measure | Decay |
|---|---|---|---|
| Rating 3.5–4.4 | +20 | Google listing at call time | Medium (weeks) |
| Review count below the median of the top 3 local competitors | +15 | Google Places / manual | Medium |
| Unanswered negative reviews in the last 60 days | +20 | GBP API or public listing | **Fast** (days) |
| No reply to any review in the last 30 days | +10 | Public listing | Fast |
| New opening / new licence / ownership change | +20 | TABC, inspections, press | **Very fast** (days–weeks) |
| Review velocity high but rating falling | +15 | 90-day trend | Medium |
| 4.8★ with 3× the local median reviews | −30 | Google | Slow |

### 4.3 Reachability score (can we get a conversation?)

| Signal | Weight | Verification |
|---|---|---|
| Published business phone answered by a human | +20 | Live call |
| Owner/manager name confirmed | +10 | Call, website, licence |
| Email on the business’s own domain, MX valid | +10 | Website + MX check |
| Generic inbox (`info@`, `hello@`) | +5 | Website | 
| Guessed email or catch-all domain | 0 | Do not guess | 
| Mobile-only number | −5 | Carrier lookup; TCPA risk |

**Intent = fit + pain + reachability, with timing as a multiplier.** A new opening with a 4.2★ existing location and an answered phone is worth 10 stale “high rating” rows.

### 4.4 Data quality rules (from the existing engine)

- 3,217 rows / 3,220 ledger IDs; 0 duplicate place IDs; 0 duplicate phones; one shared builder link ×3.
- Every CSV row is in the ledger; the 3 extra IDs are earlier removed rows.
- 24 B-grade emails have no MX: **never email them**.
- Two suspect addresses (`chucksautogr@live.co`, `black9@qq.com`): suppress.
- `IN` is stuck at 51 and `LA` at 53 because `--remaining` only selects states with zero leads. Use `--states IN --per-state 49` and `--states LA --per-state 47` if filling quotas.
- Quotas: 100 Text Search/day, ~100 Place Details/day, reset midnight Pacific (08:00 UTC).
- `PRIORITY.csv` is sorted by `need + fit`, not pure need. Need ≥60: 34 leads; ≥50: 93. Work the top 50 first, not the whole file.

### 4.5 Pipeline math (replace the draft’s optimistic funnel)

The draft’s “400 leads → 120 conversations → 30 trials → 10–15 paying” implies a 30% conversation rate, 25% trial rate and 40–50% close rate. For cold, founder-led calls to restaurants, that is not a plan; it is a hope.

Use a conservative base case and instrument it:

| Stage | Rate | 100 dials | 300 dials | 600 dials |
|---|---|---|---|---|
| Meaningful conversation (owner/manager) | 20–25% | 20–25 | 60–75 | 120–150 |
| Health Check sent | 60% of conversations | 12–15 | 36–45 | 72–90 |
| Trial / pilot started | 25–30% of checks | 3–5 | 9–14 | 18–27 |
| Paying within 30 days | 30–40% of trials | 1–2 | 3–6 | 6–10 |

At 1–2% dial-to-close, 600 dials produces 6–10 customers. That is the honest number to plan against; if the real rate is better, the instrumented funnel will show it.

---

## 5. Competitive landscape and pricing (verified)

### 5.1 The map

| Product | ICP | Published price | Contract | Core UX strength | Where it loses | Threat to BeyondVyu |
|---|---|---|---|---|---|---|
| **Podium** | Local services, multi-location | Not published; reported $399–$599/mo | 12 months (reported) | Messaging + payments + reviews in one inbox; strong mobile app | Price, contract, sales-led onboarding, overkill for a 2-unit restaurant | **High** on “all-in-one”, low on price |
| **Birdeye** | Multi-location services | Not published; reported $299–$449/location/mo | 12 months (reported) | Listings, reviews, messaging, surveys, AI; enterprise reporting | Price, complexity, contract | **High** on enterprise features |
| **Marqii** | Restaurants | $90 / $145 / $180 / $250 per location/mo, annual | Annual | Listings + menus + reviews + POS integrations; restaurant-native | Annual contract; setup; price at scale; menus/listings are the core, not complaint workflow | **Highest** restaurant-specific competitor |
| **Ovation** | Restaurants | Quote | Unknown | 2-question SMS survey; POS integrations; guest recovery | Narrower review syndication; sales-led | **High** on guest feedback UX |
| **Reviewshake** | SMB/agencies | $29 / $59 / $99 per account; agency $199 | None; 14-day trial | Self-serve, 100+ sites, white-label | Not restaurant-specific; no complaint workflow; per-account limits | **Medium** on self-serve price |
| **GatherUp** | SMB/agencies | $99 single; $60/location 2–10 (annual) | Annual pricing | Review generation + monitoring; simple | Dated UX; no restaurant workflow | **Medium** |
| **NiceJob** | Home services | ~$95 / $135 per month | None | Review requests + websites + repeat work | Not restaurant-specific | **Low–medium** |
| **BrightLocal** | SEO/agencies | From ~$41/location/mo + citations | Subscription | Local SEO, listings, citations, rank tracking | Not a feedback/ops tool | **Low** (partner, not competitor) |
| **Google native** | Everyone | Free | n/a | One-tap review link/QR; trusted | No workflow, no multi-location comparison, no recovery | **The real default** |

### 5.2 What the price map proves

- **Per-location pricing is the norm** in restaurant/multi-location tools: Marqii $90–$250, Birdeye $299–$449. Reviewshake is per account but caps locations/users.
- **Annual contracts are the norm** at the top: Marqii explicitly “based on annual contract”; Podium/Birdeye reported 12 months. “No contract” is a genuine wedge, but it is a *sales* wedge, not a product moat.
- **The self-serve floor is ~$29–$99 per account.** BeyondVyu’s $29 Starter sits exactly in the commodity band; its $59 Growth is below Marqii’s *base* plan and includes GBP sync + tasks. That is either a bargain or a signal that the product is undervalued. With no US proof, it is currently read as “cheap”, not “valuable”.
- **The current ladder is broken.** Pro ($99, 10 locations) is cheaper per location than Growth ($59, 3 locations) and far cheaper than Restaurant Group ($249, 5 locations). A multi-location buyer is economically irrational to choose anything but Pro. Fix this before any outbound campaign, or the first 10 calls will teach the wrong pricing lesson.

### 5.3 Recommended packaging (test, don’t lock)

| Plan | Price | Locations | Included | Why |
|---|---|---|---|---|
| **Free** | $0 | 1 | QR/link, feedback inbox, 50 AI credits, same Google path for all ratings | Remove friction; prove the guest flow |
| **Starter** | **$49/mo** | 1 | AI reply drafting, email requests, GBP sync, 500 credits, health check | Replaces the $29 commodity anchor; still self-serve |
| **Growth** | **$99/mo** | 3 | Everything + SMS (fair use 500), tasks/resolution, multi-location dashboard, 2,000 credits | The core SMB plan; matches Reviewshake Ultimate but per 3 locations |
| **Multi-location** | **$79/location/mo** | 4–10 | Everything + roll-up, location comparison, priority support, 1,500 credits/location | The restaurant-group plan; aligns price with value |
| **Restaurant Group (optional)** | **$395/mo** | 5 | Multi-location + onboarding + 7,500 credits | Only if it is priced *above* Multi-location; otherwise delete the SKU |
| **Agency** (later) | $199+/mo | 10 client locations | White-label, client reporting | Only after 5 US case studies |

Rules:

- **Monthly default, annual = 2 months free.** No setup fee. Cancel in-app in two clicks.
- **Never advertise “unlimited SMS.”** SMS and WhatsApp are pass-through costs. Show a fair-use allowance and a top-up price.
- **Show per-location price** on the pricing page for 2+ locations; add a simple slider/calculator.
- **Keep INR pricing separate**; fix the Terms Lite mismatch (§8).
- **Do not remove the Free plan**; it is the top of the funnel and the only way a 1-unit restaurant experiences the guest flow before paying.

### 5.4 Willingness-to-pay method (use on every call)

After showing the free Health Check, ask the four Van Westendorp questions:

1. At what monthly price would this be so cheap you’d doubt it works?
2. At what price is it a bargain?
3. At what price does it start to feel expensive but still worth considering?
4. At what price is it too expensive to consider?

Record: current tool, what they pay, contract end date, who decides, number of locations, and whether they would pay monthly or annually. After 30 calls, plot the curves. Decision rule: if the “expensive but would consider” median is below $79, do **not** drop to $29; reduce scope (fewer locations, no SMS) and keep the per-location anchor.

---

## 6. UX deep dive

> **Preservation note:** WhatsApp automation and reputation management are core, working surfaces. The recommendations below wrap them with clearer entry points, better defaults and measurable states. They do not remove, downgrade or rebuild either surface. Any change to those two areas requires regression tests and explicit approval.

### 6.1 Why UX is the GTM

The buyer’s constraints are not feature gaps; they are time and attention:

- 98% of SMB owners are responsible for marketing.
- 28% say marketing feels too technical; 25% doubt it makes a difference.
- 51% reply to reviews; 42% of consumers are unlikely to use a business that never replies.
- Restaurant managers work in 15-minute windows, on a phone, between services.

A product that requires a 45-minute onboarding, a desktop, or a course in review analytics will lose to “do nothing” — which is the actual competitor. The UX promise must be concrete and testable:

| Promise | Target | Why it sells |
|---|---|---|
| **Live in 10 minutes** | Signup → first QR downloaded in <10 min, ≤12 fields, no card | Beats sales-led onboarding and “we’ll set it up next week” |
| **Guest done in 30 seconds** | Scan → submit in ≤3 taps, ≤2 screens | Protects completion on a phone at the table |
| **Daily check in 2 minutes** | Open → see what needs action → reply/assign in ≤3 taps | Fits the shift manager’s real window |
| **Multi-location in 5 minutes** | Compare 2–10 locations, spot the worst, act | The reason a group pays per location |

### 6.2 The four journeys and their friction budgets

| Journey | Actor / device | Target time | Max steps | Success metric | Failure mode to design out |
|---|---|---|---|---|---|
| 1. Signup → first QR | Owner, desktop or phone | <10 min | 4 screens, ≤12 fields | `first_qr_downloaded` within 24h | Business search returns nothing; GBP OAuth scopes confuse; onboarding asks for data the owner does not know |
| 2. Scan → feedback submitted | Guest, phone | <60s | 3 taps, 2 screens | `feedback_submitted / feedback_started` ≥ 70% | Rating branch hides the Google path; too many tags; forced name/email; slow LCP |
| 3. Open dashboard → reply/assign | Manager, phone | <2 min | 3 taps | `reply_sent` or `task_created` within 24h of a negative review | Eight panels; no prioritisation; generic AI reply; no “resolve” state |
| 4. Compare locations → act | Ops director, desktop | <5 min | 4 taps | `location_compared` → `task_created` | No roll-up; inconsistent metrics; no owner/due date; export missing |

### 6.3 What the code actually does — audit with file/line evidence

This is a static read of all 50 `client/` routes plus the server plan and entitlement code (read-only; nothing was changed for this audit). Findings are ranked **P0** (blocks activation or breaks a public promise), **P1** (hurts conversion or repeat use), **P2** (polish/accessibility). Every row names the file and the behaviour a real buyer hits.

#### 6.3.1 P0 — promises the product cannot keep

| ID | Finding | Evidence | User impact | Fix | Acceptance criteria |
|---|---|---|---|---|---|
| **F1** | **Onboarding declares success before the business exists.** The wizard shows “You're all set — Your review-collecting QR code and link are ready to share” with three ✓ rows, but the business is only created when the final button is pressed, and no QR is rendered anywhere in the wizard. | `client/components/onboarding/onboarding-wizard.tsx:595-621` (success copy), `:641` (`finish()` → create), `:272` (“Skip for now”) | A user who closes the tab or skips leaves with **zero businesses** after being told they were done; a core signup cohort is silently lost. | Create the business when step 4 mounts (or on the step 3→4 transition) and render the live `/r/{slug}` QR + copy link inline. | Closing the browser on step 4 still leaves exactly one business; step 4 shows a scannable QR; “all set” copy is unreachable before a persisted record exists. |
| **F5** | **“Private feedback” is advertised on three surfaces and does not exist in the flow.** FAQ says private feedback is offered alongside the public option. The step order is `rate → language → mcq → review` with no private branch; the `PrivateStep` component and its `privateDone` state are dead code. | `client/components/marketing/faq-section.tsx:8`; `client/components/feedback/feedback-flow.tsx:270` (`STEP_ORDER`), `:1340` (`PrivateStep`, never rendered), `:42` (`privateDone`, unused) | This is the anti-gating compliance story (“we don't hide bad ratings”) and it is not implemented. A low rating is still routed to Google, the owner receives no private note, and the public claim is false. | Wire `PrivateStep` for ratings ≤3 (persist `privateNote`, show it in the inbox with a “private” badge and no Google CTA), **or** delete the claim from FAQ, pricing and onboarding. | Every marketing mention maps to a reachable screen and a stored, owner-visible record — or is removed from all copy. |
| **F10** | **Dashboard data failures render as zero.** The load path swallows the error and clears loading, so a failed API is indistinguishable from a brand-new account. | `client/app/dashboard/page.tsx:85-87` (`catch { // Handle error }`, no state change); `:192-198` (`StatCards` render 0 / 0 / 0%) | The owner concludes the product is not collecting reviews, not that the request failed — then churns. | Set an `error` flag and render the inline retry card pattern already used at `:111-128`; distinguish “no data” from “could not load”. | A forced 500 on any endpoint shows “Couldn't load X — Try again”, never zeros. |
| **F14** | **`/v2` is unreachable in production but sold as current.** v2 supplies Unified Inbox, Tasks, GBP Manager, Multi-Platform and Instagram; the pricing matrix and billing page name those features, while the route is gated to localhost + a dev email. | `client/lib/feature-flags.ts:8,15`; `client/components/dashboard/dashboard-sidebar.tsx:63-69`; `client/app/pricing/page.tsx:105-119`; `client/app/dashboard/billing/page.tsx:63`; `client/app/v2/page.tsx` (“Six validated features”) | Paying customers buy plan rows whose only implementation is a hidden preview; support and GTM will over-promise. | Either expose v2 entry points for entitled plans, or remove the corresponding rows from pricing and billing until GA. Do not delete v2. | No plan feature string maps only to an `isV2Visible`-gated route. |
| **P0-5** | **Pricing ladder is economically incoherent.** Pro ($99) includes 10 locations; Restaurant Group ($249) includes 5; Growth ($59) includes 3. | `client/app/pricing/pricing-table.tsx:39-133`; `server/src/index.ts:570-577` | A rational multi-location buyer takes Pro and gets double the locations for 40% of the price; Restaurant Group cannot be sold honestly. | Repackage per §5.3; reprice or remove Restaurant Group; add a per-location calculator. | No plan is dominated by a cheaper plan with more locations; the ladder is explainable in one sentence. |
| **P0-6** | **Terms list a hidden Lite ₹100 plan** that the pricing page never shows and `llms.txt` skips. | `client/app/terms/page.tsx:77`; `server/src/index.ts:560-561`; `showLitePlan` read only in admin (`server/src/routes/admin.ts`) and written nowhere | Legal/price mismatch; refund and billing disputes; trust loss at the exact moment of payment. | Either expose Lite or remove it from Terms; derive Terms from the same plan source as pricing. | Terms and pricing list the same plans and prices; a test fails if they drift. |
| **P0-7** | **No registered entity or postal address** anywhere in the legal or contact surface. | `client/app/terms/page.tsx`, `client/app/contact/page.tsx:50-52`, `client/app/refund/page.tsx:100-102` (emails only) | CAN-SPAM requires a physical postal address in commercial email; US B2B buyers cannot verify who they contract with; payment/app reviews stall. | Add legal entity, registered address, jurisdiction, contact and tax IDs; reuse the same block in every email footer. | Footer, Terms, Privacy, Contact and email templates show one identical legal identity and address. |

#### 6.3.2 P1 — hurts conversion or repeat use

| ID | Finding | Evidence | User impact | Fix | Acceptance criteria |
|---|---|---|---|---|---|
| **F2** | **Business name is asked twice and the signup field is mislabeled.** Signup labels an input “Business Name” but submits it as the *user's* `name`; onboarding then asks for the business again. | `client/app/(auth)/signup/page.tsx:120-131`; `client/lib/auth-context.tsx:19`; `client/components/onboarding/onboarding-wizard.tsx:289` | Re-entry fatigue on the highest-friction screen; Google signup skips the field entirely, so the data is inconsistent. | Relabel to “Your name”, or drop it and collect the business name only in onboarding. | Signup never implies business creation; `User.name` holds the person; `Business.name` is captured once. |
| **F3** | **Empty-state secondary CTA dead-ends.** “Browse QR codes” leads to a page that says “No businesses found / Create a business first”. | `client/app/dashboard/page.tsx:148`; `client/app/dashboard/qr/page.tsx:31-51` | A new user's second-choice action loops back to the first. | Hide the CTA until `businesses.length > 0`, or open the QR generator in demo mode. | No dashboard CTA leads to a page telling the user to create what they don't have. |
| **F6** | **The guest flow navigates away on a timer.** When the countdown hits zero, the Google post fires automatically, possibly while the customer is still editing the generated review. | `client/components/feedback/feedback-flow.tsx:257-265` (`confirmGooglePost()` at 0), `:1450` (“Opening Google in Ns…”), `:1315` (explicit CTA it bypasses) | Involuntary navigation mid-typing; anyone who wanted to copy their text loses it. | Stop at zero and require the explicit “Post your review on Google” tap; pause the countdown on any input or scroll. | No navigation without a user gesture; countdown pauses on interaction. |
| **F7** | **Global consent/install overlays bleed into the guest flow.** Cookie banner and “install app” sheet are mounted app-wide with no pathname guard. | `client/app/layout.tsx:8`; `client/components/consent/cookie-consent-banner.tsx:14-19` (500 ms then show, no guard); `client/components/global-install-modal.tsx` (no `/r/` exclusion) | A stranger who just scanned a table QR gets a consent banner and an app-install prompt on top of a 60-second 4-step flow. | Suppress both on `/r/*`, `/w/*`, `/c/*`; collect consent at submission if needed. | No overlay renders on public customer routes; consent state still persists. |
| **F8** | **The owner's billing state is shown to their guests.** If the subscription is not `active|authenticated|past_due`, the guest sees a dead-end screen with a direct Google link. | `client/app/r/[slug]/page.tsx:82-91` (logic), `:73-77` (comment arguing the opposite for credits) | The end customer is punished for the owner's dunning state, and the owner never learns the QR stopped working. | Keep the flow live and degrade AI features; notify the owner in-app. | An inactive plan never changes the guest's screen; the owner sees an in-app “QR paused/limited” banner. |
| **F11** | **“Task & resolution workflow” is sold and summarized but has no reachable task screen.** Billing renames plan features into “Task workflow…” and “Task & resolution workflow”; the only task UI is `/v2/tasks`, which is production-hidden. The dashboard renders an `IssueResolutionReport` (a report, not a queue). | `client/app/dashboard/billing/page.tsx:58-63`; `server/src/features/review-tasks/review-tasks.routes.ts:46-438` (API exists); `client/app/v2/tasks` (hidden); `client/app/dashboard/page.tsx:226` | Paid entitlement with no screen; the same feature is named three different ways on one page. | Link the report to a real task list, or mark it “Coming soon” in billing; keep one name. | Every billing feature string resolves to a reachable route; naming is identical across billing, pricing and dashboard. |
| **F12** | **Mobile nav hides half the product and always highlights Overview.** Five tabs (Overview, Insights, QR, Plan, Settings) omit Inbox and Reputation, and `startsWith('/dashboard')` matches every dashboard URL. | `client/components/dashboard/dashboard-mobile-nav.tsx:12-16`, `:37` | The two highest-value screens need the hamburger; the active tab misreports location on every route. | Exact-match `/dashboard` (`pathname === href`); replace Insights or Plan with Inbox. | Exactly one tab active per route; inbox reachable in one tap on mobile. |
| **F15** | **The currency claim has no corresponding setup step.** Pricing says currency is set from the business location at setup; the wizard has no country/currency field, pricing geo-detects from headers, and billing is a third context. | `client/app/pricing/pricing-table.tsx:251`; `client/components/onboarding/onboarding-wizard.tsx:289,320,554,595`; `client/app/pricing/page.tsx:8` | A billing-accuracy promise the product cannot honour; INR/USD mismatch is a refund driver. | Add a country selector in step 1 populating `Business.country/currency`, or change the copy to “billed in INR or USD based on your billing country, chosen at checkout.” | Checkout currency equals the currency shown on pricing for the same user; copy matches the mechanism. |
| **F16** | **Every plan CTA discards plan intent.** All five cards link to `/signup` with no `?plan=` or currency, so the choice is re-made inside billing. | `client/app/pricing/pricing-table.tsx:401` | Conversion attribution is impossible and the user re-picks a plan. | `/signup?plan=<slug>&currency=<INR|USD>`, carried into onboarding and billing. | After signup, billing preselects the chosen plan and currency. |
| **F19** | **Star rating is announced as unselected.** Every radio hardcodes `aria-checked={false}` inside a `radiogroup` with no roving tabindex or arrow-key handling. | `client/components/star-rating.tsx:66` (`aria-checked={false}`), `:58` (radiogroup), `:19` (no key handler) | Screen-reader users cannot tell which star is chosen; keyboard users tab through all five. | `aria-checked={value === star}`, one tab stop, arrow/Home/End handling. | SR announces “3 of 5, selected”; arrow keys change the rating. |
| **F20** | **Build safety nets are off.** Type errors are ignored at build and images are globally unoptimized. | `client/next.config.mjs:9-14` (`typescript.ignoreBuildErrors: true`, `images.unoptimized: true`) | A type error ships as a runtime crash on a customer-facing flow; no image optimisation on a mobile-first product. | Re-enable type checking in CI; scope `unoptimized` to the QR data-URL case only. | CI fails on a type error; public pages serve optimized images. |
| **F13** | **“Export Report” prints the page.** | `client/app/dashboard/insights/page.tsx:148` (`window.print()`) | No usable artifact for an ops director; not a report. | CSV/PDF download. | Export produces a file. |
| **F17** | **“About 2 minutes” is unsubstantiated.** Signup (3 fields + 3 consent boxes) + 4 onboarding steps + Google/Place-ID lookup + a later QR download. | `client/components/marketing/value-proposition.tsx:140,145`; `client/components/marketing/cta-section.tsx:66`; `client/components/marketing/faq-section.tsx:36` | Small credibility loss at the claim that matters most. | Keep the number only after F1 is fixed; otherwise drop it. | The claim is measured against real onboarding timings. |
| **F23** | **Heavy client bundles.** All marketing sections are `"use client"`, three Google font families load globally, billing is a single 1,133-line client page, and the dashboard eagerly imports eight panels. | `client/components/marketing/review-showcase.tsx:1`; `client/app/layout.tsx:11-20`; `client/app/dashboard/billing/page.tsx`; `client/app/dashboard/page.tsx:10-16` | Slow LCP/INP on restaurant Wi-Fi and mid-range Android. | Server-render static sections; lazy-load dashboard panels. | p75 LCP ≤2.5 s, INP ≤200 ms on a Moto G-class device over 4G. |

#### 6.3.3 P2 — polish and accessibility

| ID | Finding | Evidence | User impact | Fix |
|---|---|---|---|---|
| **F4** | Silent form gating: “Continue” is disabled with no inline reason (same for signup consent boxes). | `client/components/onboarding/onboarding-wizard.tsx:636` (`canAdvance()`) | User cannot tell what is missing. | One-line reason under the button; disabled primary always has adjacent explanatory text. |
| **F9** | Rating tap advances instantly with no confirmation, so a mis-tap costs two backs; “View customer flow” can fall back to a demo business (`/r/brightsmile`). | `client/components/feedback/feedback-flow.tsx:308`; `client/components/dashboard/dashboard-sidebar.tsx` | Mis-taps; owners see fake data. | 200 ms selected-state beat; fall back to the user's own slug or hide the link. |
| **F18** | Compliance disclosure is 11 px at 70% opacity. | `client/components/marketing/value-proposition.tsx:147-151` | The one legally important sentence is the least readable. | ≥13 px and full-contrast muted text (WCAG AA at 100% zoom). |
| **F21** | Step changes are silent to assistive tech: full-screen content swaps with no `aria-live` or focus move; progress text is 10 px. | `client/components/feedback/feedback-flow.tsx:275-298`, `:283` | Screen-reader users do not know the step changed. | Focus the new `h2`; announce “Step 2 of 4: Language”. |
| **F22** | Mobile viewport risk: `min-h-[480px]` inside `overflow-hidden`, plus a fixed header/footer and an inner `max-h-[320px]` scroll, can push the Review CTA below the fold with the keyboard open. | `client/components/feedback/feedback-flow.tsx:300`, `:575` | CTA unreachable at the exact moment of submission. | `min-h-0` + `flex-1` with `dvh` sizing and a sticky CTA. |

#### 6.3.4 The entitlement problem: almost every “plan-only” row is unenforced

There is **no** `requirePlan`, `FEATURE_*`, or entitlement middleware anywhere in the server. The only real gates are monthly credits, `businessLimit`, and a downgrade guard:

| Gate | Code | What it enforces |
|---|---|---|
| `requireSubscription` | `server/src/middleware/subscription.ts:35-58` | Auto-provisions **Free** if missing — it never blocks |
| `consumeCredits` / `checkCreditLimit` | `server/src/middleware/subscription.ts:68-112,188-192` | Monthly credits, then top-ups |
| `businessLimit` | `server/src/routes/businesses.ts:16-27,262-273` | Blocks location N+1 (`403 BUSINESS_LIMIT_REACHED`) |
| Downgrade guard | `server/src/routes/payments.ts:893-900` | Refuses a downgrade below the current location count |

Consequence: the pricing matrix's differentiation is **marketing copy, not product behaviour**.

| Sold as plan-gated | Reality | Evidence |
|---|---|---|
| AI reply drafting — “not in Free” | Free gets 30 credits and can call the endpoint (1 credit) | `server/src/routes/ai.ts:104-108` |
| AI insights — “not in Free” | 2 credits, any plan | `server/src/routes/ai.ts:636-638` |
| GBP sync — “Growth/Pro only” | OAuth, sync and reply are `authRequired` only | `server/src/routes/google-reviews.ts:108,159,588,689`; `gbp.routes.ts:33,63,252` |
| Task workflow — “Growth+” | All routes `authRequired` only | `server/src/features/review-tasks/review-tasks.routes.ts:46-438` |
| SMS/email requests — “Starter+” | `authRequired` only; the only limit is a 30-day cooldown | `server/src/routes/communications.ts:121,175`, `:94-114` |
| Multi-location dashboards — “Pro” | No aggregate endpoint exists at all; every screen is `currentBusiness` | `client/app/dashboard/page.tsx:164`; `client/app/dashboard/insights/page.tsx:80-109` |
| WhatsApp — “all plans” | True: routes are `authRequired` only; drafts cost 1 credit | `server/src/features/whatsapp/whatsapp.routes.ts:403-850,1018-1041` |
| `teamSeats` / “no per-user fee” | Nothing reads `teamSeats`; there is no team or role model | `server/prisma/schema.prisma:316`; `client/app/pricing/pricing-table.tsx:296,611-612` |
| Free trial | `Subscription.trialEnd` exists but is never read or written; pricing says there is no time-limited trial | `server/prisma/schema.prisma:339`; `client/app/pricing/pricing-table.tsx:631-632` |

Two further packaging facts that must be reconciled before outbound:

- The server catalog holds **17 plan rows**: 9 INR (including `lite` ₹100/mo and `lite-yearly` ₹1,200/yr) and 8 USD (including `restaurant-group-usd`). `server/prisma/seed.ts:16-24` is a **stale duplicate** with no currency, no USD, and copy claiming “Review inbox (Google + **Facebook**)” and “Review **widgets**” — neither exists in the code, and the read-time sanitizer does not strip those strings (`server/src/utils/plan-features.ts:11-25`).
- Tests cover credits/tax, WhatsApp helpers, review-request compliance, currency regions, email provider resolution and Meta deletion — but **no tests** for payment routes, plan visibility, `businessLimit`, GBP sync/reply, SMS send, consent endpoints, or entitlement gating (`server/package.json:15`).

**Implication for GTM:** either enforce the ladder (feature flags per plan) or stop selling it as tiered. A buyer on Free already has most of what the matrix calls “Growth”. Charging $59–$99 for the same capability is a refund waiting to happen — and it is the easiest objection a competitor can make.

#### 6.3.5 What is already good — and must be protected

- **The guest flow has a real “same path for every rating” design** and a no-reviews screen; the intent is right even though the private branch is missing. Do not “optimise” it into gating.
- **The dashboard has skeleton loading and a usable empty state**; keep them when fixing F10.
- **The health check is a strong no-account lead magnet** with live Google data and a clear “unlocks with a free account” step.
- **WhatsApp automation is unusually deep** — per-business WABA, templates (marketing/utility/authentication), campaigns, automations, two-way inbox, delivery/read status, durable media re-upload, STOP handling, signed HMAC event sources, opt-out and 500-message batch caps. That is a real differentiator in India/Gulf; **keep it exactly as it is** and only add surfacing (template category, estimated Meta cost, 24-hour-window state, plain-language failure reason such as `131042`).
- **Reputation management already connects GBP OAuth/sync/reply, review gap, insights, touchpoint analytics and the task/report layer.** The gap is *surfacing and enforcement*, not capability. **Do not remove or simplify it.**
- **Consent capture, review-request cooldown/footer, data export, audit log and the Meta deletion callback are implemented and partly tested** — treat them as load-bearing.

### 6.4 What “good” looks like in this category

| Benchmark | What it teaches | Source |
|---|---|---|
| **Ovation’s 2-question SMS survey** | Fewer questions, higher completion. Ovation claims ~20% participation vs ~0.1% for long surveys (**C**). The lesson is the format, not the number. | Ovation/partner pages (**C**) |
| **Google’s native review link/QR** | The default is one tap and a Google account. Every extra screen loses people. | Google Business Profile help (**A**) |
| **Marqii’s restaurant suite** | Restaurants will pay $90–$250/location for listings + menus + reviews + POS. BeyondVyu cannot win on breadth; it can win on complaint-to-resolution and price. | Marqii pricing (**A**) |
| **Reviewshake’s self-serve trial** | 14 days, no card, no contract, 15-minute setup. This is the UX bar for self-serve. | Reviewshake (**A**) |
| **Podium/Birdeye** | A unified inbox and mobile app are table stakes at the top; their weakness is sales-led setup and contract. | Third-party reports (**C**) |
| **WCAG 2.2 AA** | 24×24 target size (2.5.8), 4.5:1 contrast (1.4.3), 320px reflow (1.4.10), error identification/suggestion (3.3.1/3.3.3), accessible authentication (3.3.8). | W3C (**A**) |
| **Core Web Vitals** | LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at the 75th percentile, mobile and desktop. | web.dev (**A**) |
| **Nielsen’s 10 heuristics** | Visibility of status, match to the real world, user control, consistency, error prevention, recognition over recall, flexibility, minimalism, recovery, help. | NN/g (**A**) |

US web traffic is roughly split desktop/mobile (Statcounter, Nov 2026: 52.3% desktop / 47.7% mobile), but the **guest** flow is effectively phone-only. Design the guest flow mobile-first and the ops flow responsive, not the reverse.

### 6.5 Ten UX changes, ranked by impact per unit of effort

| # | Change | Problem it solves | Effort | Metric | Depends on |
|---|---|---|---|---|---|
| 1 | **“Today” home block** | Manager cannot see what needs action | S | Time-to-first-action; negative-review reply rate | Existing APIs |
| 2 | **3-tap guest flow** | Drop-off at the table | M | Start→submit ≥70%; median <60s | Feedback flow refactor |
| 3 | **Google-first onboarding** | Setup abandonment | M | Business created <3 min; first QR <10 min | Places API, onboarding wizard |
| 4 | **Per-location health table** | Multi-location buyer cannot compare | M | Location compared → task created | Metrics endpoint |
| 5 | **Grounded reply composer + resolve** | Generic replies; no closure | M | Reply rate; edit rate; resolution rate | AI service, inbox |
| 6 | **Request composer with cost/consent preview** | Surprise bills; compliance risk | S–M | Opt-out rate; failed-send rate; cost per review | SMS/WhatsApp services |
| 7 | **Pricing page: 3 cards + calculator** | Choice overload; wrong plan | S | Pricing→signup; plan mix | Plan repackaging |
| 8 | **Trust center** (status, DPA, subprocessors, security) | US/EU buyer due diligence | S | Sales cycle; security questionnaire pass rate | Legal docs |
| 9 | **Accessibility pass** | Excludes users; legal risk | M | WCAG 2.2 AA audit pass | Design system |
| 10 | **Unify `/v2` and `/dashboard` shell** | Wayfinding tax | M–L | Support tickets; nav confusion | Product decision |

**Before any of these: fix the two P0 promise gaps** — F1 (onboarding says “all set” before the business exists) and F5 (advertised private feedback that does not exist). They are hours of work and they define whether the product can be trusted. Then **do #1, #3, #6, #7 and instrumentation first.** They are small, reversible and directly affect activation and revenue. #2 and #4 are the moat; schedule them next. #10 is a decision, not a sprint.

### 6.6 UX research plan (two weeks, low cost)

**Participants**

- 5 owner/operators of 2–10-unit restaurants in Houston (recruited from the lead list; pay a $100 gift card; 30 minutes).
- 5 guests at 2 partner restaurants (5-minute intercept after they scan; $10 gift card).
- 3 agency/consultant buyers (for the multi-location/white-label question).

**Sessions**

1. **5-second test** on the pricing page: “Which plan would you choose for 4 locations, and why?” Success: ≥4/5 choose the multi-location plan and can explain the price.
2. **Task-based onboarding**: “Set up your restaurant and get a QR code you could print.” Measure time, errors, where they hesitate. Success: <10 min, no facilitator help.
3. **Guest flow**: hand them a phone with the live QR. Measure taps, time, completion, and whether they understand the Google step. Success: <60s, ≥3/5 complete without help.
4. **Daily check**: “Find the review that needs you most and reply.” Measure time-to-action and whether they use the AI draft. Success: <2 min.
5. **Multi-location**: “Which location is worst this month, and what would you fix?” Success: <30s to identify; a concrete task.

**Instrumentation (ship before the research)**

Events: `signup_started`, `signup_completed`, `business_search_used`, `business_created`, `onboarding_step_viewed`, `onboarding_abandoned`, `qr_viewed`, `qr_downloaded`, `first_scan`, `feedback_started`, `feedback_submitted`, `google_cta_clicked`, `review_request_sent`, `review_request_failed`, `reply_drafted`, `reply_sent`, `task_created`, `task_resolved`, `location_compared`, `trial_started`, `paid`.

Properties: plan, location count, channel, device, country, consent status, provider error code. No message content, no review text, no PII in analytics.

**Decision rules**

- If <50% of new businesses reach `first_qr_downloaded` in 24h, fix onboarding before any pricing test.
- If guest completion <60%, cut a screen before adding a feature.
- If <30% of negative reviews get a reply/assignment in 24h, the “Today” block is not working.
- If the 5-second test cannot distinguish plans, the packaging is still wrong.

### 6.7 Preserving WhatsApp automation and reputation management

**WhatsApp automation — keep intact**

- Keep the per-business WABA model, template library, flows, automations, two-way inbox, delivery/read status, media handling and pass-through Meta fees.
- UX additions only: show template category (marketing/utility/authentication), estimated Meta cost, opt-in status, 24-hour window state, and a plain-language failure reason (`131042`, `131058`, etc.) with the next action.
- Never send outside the 24-hour window without an approved template; never imply delivery without a `DELIVERED`/`READ` webhook.
- Regression tests: template send, window expiry, opt-out, media, failed-send reason, fee display.

**Reputation management — keep intact**

- Keep GBP OAuth/sync/reply, review gap, insights, AI visibility (clearly labelled modeled), touchpoint analytics and the task/resolution workflow.
- UX additions only: surface the three things that need action on “Today”; add per-location comparison; add “resolve” from the inbox; keep all existing reports.
- Do not remove the AI visibility page; label it “modeled estimate” and keep it out of the primary sales claim until it has a measured data source.

**Change control**

- Any PR touching `client/components/v2/whatsapp/*`, `server/src/services/whatsapp*`, `client/app/dashboard/reputation/*` or `server/src/routes/ai-visibility.ts` requires: regression test, screenshot before/after, and explicit approval. This document does not authorise code changes to those surfaces.

### 6.8 UX acceptance criteria (definition of done)

A UX change is done only when:

1. It has a named metric and a baseline.
2. It works at 390×844 and 1440×900, keyboard-only, and with 200% zoom.
3. It passes WCAG 2.2 AA for the touched components (labels, focus, contrast, target size, errors).
4. It has loading, empty, error and offline states.
5. It does not regress WhatsApp or reputation flows (tests + manual check).
6. It is instrumented; the event fires once and only once.
7. The public claim it supports is true in the product.

---

## 7. Product, compliance and operational gaps

| Gap | Why it blocks revenue | Evidence | Fix | Effort |
|---|---|---|---|---|
| **No plan enforcement** | Every tier sells the same capability; a Free account can use AI drafting, GBP sync, tasks and SMS/email requests. The ladder cannot be defended in a sales call and invites refunds. | §6.3.4; `server/src/middleware/subscription.ts` (credits only), no `requirePlan` anywhere | Add per-plan capability flags, enforce them server-side, and make the pricing matrix reflect the flags — or stop selling tiers | M |
| **Two P0 promise gaps** | Onboarding announces a QR before the business exists; “private feedback” is advertised but absent. Both are cheap to fix and expensive to leave. | `onboarding-wizard.tsx:595-641`; `faq-section.tsx:8`; `feedback-flow.tsx:270,1340` | Create the business on step-4 entry; wire or remove the private branch | S |
| **GBP API access/quota unverified** | Without 300 QPM, GBP sync/reply cannot scale; the 60-day profile requirement may not be met | Google prerequisites; project quota shows 0 or 300 QPM | Check Cloud Console quota; confirm the verified GBP is 60+ days old; submit the basic-access form if needed | S |
| **US SMS 10DLC + TCPA** | US review-request SMS will be filtered or illegal without brand/campaign registration and consent | Twilio/CTIA; TCPA | Register brand + campaign; capture prior express written consent; STOP handling; quiet hours | M |
| **Production email off** | No transactional email in production; password resets and review requests fail | `/api/health` `email.configured:false` until Render env vars are set | Add `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` in Render; verify a real send and a `delivered` event | S (user action) |
| **No postal address/legal entity** | CAN-SPAM; US contracts; payment/provider reviews | Terms/Contact/Refund | Add entity, address, jurisdiction, tax IDs; use the same block in email footers | S |
| **DPDP-only privacy** | EU/UK/Canada buyers need GDPR/PECR/CASL posture, DPA, subprocessors, SCCs | Privacy page | Add a DPA, subprocessor list, transfer mechanism, retention schedule, DSR process | M |
| **No US case studies or G2/Capterra** | US buyers rely on peers/review sites | Marketing site | 3 case studies with measured before/after; G2/Capterra after 5 customers | M |
| **No POS/shop-management integration** | Automatic post-visit requests are the retention driver | Codebase (no Toast/Square) | Scope one integration after 10 customers; CSV import is the substitute now | L |
| **Razorpay-only USD** | International card declines; US buyers expect Stripe | Billing code | Add Stripe for USD when ready; keep Razorpay for INR | M |
| **AI visibility is modeled** | Selling it as measured would be a false claim | `server/src/routes/ai-visibility.ts` | Label “modeled”; add a measured source or keep it as a secondary insight | S |
| **Meta Business Verification `not_verified`** | WABA limits and trust | Meta dashboard | Complete verification; resolve `131042`; test `DELIVERED`/`READ` | M |
| **Token encryption key/DB password rotation** | Security debt; incident risk | Ops notes | Rotate; document; verify no secrets in logs | S |

---

## 8. The 90-day plan (revised, with UX as a workstream)

| Weeks | GTM | UX | Engineering / compliance | Gate |
|---|---|---|---|---|
| **0–2** | Fix plan ladder, Terms and entitlement flags; write the one-page ICP and offer; pick Houston | Fix the two P0 promise gaps; ship “Today” block, Google-first onboarding, request cost/consent preview, pricing calculator | Instrument the 20 events; verify GBP quota; set Brevo env vars; add legal entity/address | A US owner can sign up, get a QR, and send a compliant request in <10 min |
| **2–6** | 100 hand-dialled calls to top `PRIORITY.csv`; 20 Health Checks/week; 3 pilots | 5 owner interviews; guest intercepts; 3-tap guest flow; reply composer + resolve | 10DLC registration; DPA/subprocessor draft; fix dashboard error states | 20+ conversations, 5+ trials, 1 paid; guest completion ≥60% |
| **6–10** | DFW with the same pipeline; 2 agency partner pilots; first case study | Per-location health table; accessibility pass; mobile nav cleanup | Stripe USD (if ready); POS integration scoping; Meta verification | 8–10 paying customers; 3 case studies in progress |
| **10–13** | Price test at $79/location with 10 buyers; G2/Capterra listing | Unify `/v2` and `/dashboard` shell (decision + plan); trust center | Security rotation; retention/export; cost dashboards | Repeatable funnel with known conversion; price accepted by ≥3 multi-location buyers |

**Weekly metrics**

Leads built, % verified on call, conversations, Health Checks sent, trials, paid, price accepted, churn reasons, activation rate, guest completion, time-to-first-action, negative-review reply rate, task resolution rate.

---

## 9. Unit economics (simple, honest)

Assumptions: 80% gross margin (hosting + AI + email/SMS pass-through), 2% monthly logo churn, founder-led CAC.

| Scenario | ACV | CAC | Payback | 12-month gross profit per customer | Verdict |
|---|---|---|---|---|---|
| $29 single location | $348 | $600 | ~26 months | ~$334 | Does not fund outbound |
| $49 single location | $588 | $600 | ~15 months | ~$564 | Marginal |
| $99 single location | $1,188 | $600 | ~7.5 months | ~$1,140 | Workable |
| $79 × 5 locations | $4,740 | $1,500 | ~4.7 months | ~$4,550 | The target |
| $79 × 10 locations | $9,480 | $2,000 | ~3.2 months | ~$9,100 | Strong, but higher support load |

The point is not the precision; it is the shape. **Single-location $29 cannot carry a salesperson; multi-location $79 can.** That is why the packaging fix precedes the pricing test.

---

## 10. What to stop doing

1. **Stop repeating unverified market stats.** If it is not in §2 as Verified/Partly, do not put it on a slide.
2. **Stop claiming “Google bans AI reviews” or “Google approves AI reviews.”** Neither is true. Describe the customer-authored process.
3. **Stop cold-emailing from `beyondvyu.com`.** Use a separate domain and infrastructure, warmed up, plain text, ≤30/day/inbox, with a postal address and opt-out.
4. **Stop selling “verified leads” without a phone call.** A registry row plus a Google listing is a *candidate*, not a verified lead.
5. **Stop adding surfaces before activation works.** `/v2` is valuable; a second unlinked product is not.
6. **Stop discounting to $29 to win a logo.** It sets the anchor and cannot pay back the sales cost.
7. **Stop treating WhatsApp and reputation as “later”.** They are working differentiators; protect them and surface them better.
8. **Stop using “unlimited SMS” or “free WhatsApp”.** Both are pass-through costs; say so.

---

## 11. Open decisions only the owner can make

1. **Legal entity and postal address** for Terms, Privacy, invoices and email footers.
2. **Target market order:** US-first, India-first, or both. The product and pricing differ; the GTM cannot be both at once.
3. **Restaurant Group SKU:** reprice above Multi-location, or delete it.
4. **SMS/WhatsApp fee policy:** pass-through at cost, or a bundled allowance with a margin. (Current public position is pass-through; keep it.)
5. **AI visibility:** keep as a labelled modeled insight, or invest in a measured data source.
6. **POS integration:** Toast, Square, or neither in the first 90 days.
7. **Agency/white-label:** now (revenue) or after 10 direct customers (focus).

---

## 12. Sources

**Consumer and SMB demand**
- BrightLocal, *Local Consumer Review Survey 2026*, 21 Oct 2026 — https://www.brightlocal.com/research/local-consumer-review-survey/
- BrightLocal, *Small Business Marketing Report 2026* (n=1,002 US owners), Oct 2026 — https://www.brightlocal.com/research/smb-marketing-report/
- BrightLocal, *Small businesses can’t keep up with consumer review expectations*, 22 Oct 2026 — https://www.brightlocal.com/research/smb-report-enough-reviews/
- Social Places, *2025 Digital Marketing & Customer Experience Survey Report* (2,122 decision-makers) — https://socialplaces.io/reports/2025-digital-marketing-customer-experience-survey-report.pdf

**Platform and law**
- Google, *New ways we’re protecting businesses on Maps*, 16 Apr 2026 — https://blog.google/products-and-platforms/products/maps/new-ways-were-protecting-businesses-on-maps
- Google Business Profile APIs, *Latest updates*, 8 Dec 2026 — https://developers.google.com/my-business/content/latest-updates
- Google Business Profile APIs, *Prerequisites* (60+ day verified profile; 300 QPM approval) — https://developers.google.com/my-business/content/prereqs
- Google Business Profile Reviews API v1alpha — https://developers.google.com/my-business/content/reviews-api
- Google Maps UGC policy: incentivised/biased reviews, fake engagement, rating manipulation, solicitation — https://support.google.com/contributionpolicy/answer/16597558
- Google Business Profile, *Tips to get more reviews* — https://support.google.com/business/answer/3474122
- FTC, *Consumer Reviews and Testimonials Rule* (16 CFR 465), effective 21 Oct 2024 — https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers
- FTC, *A warning letter (or ten) for businesses*, Dec 2025 — https://www.ftc.gov/business-guidance/blog/2025/12/warning-letter-or-ten-businesses-comply-ftcs-consumer-review-rule
- FTC, *Inflation-adjusted civil penalty amounts* ($53,088) — https://www.ftc.gov/news-events/news/press-releases/2025/02/ftc-publishes-inflation-adjusted-civil-penalty-amounts-2025
- GDPR Art. 28 — https://gdpr-info.eu/art-28-gdpr/
- India DPDP Rules 2025, PIB — https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- Meta, *Pricing on the WhatsApp Business Platform* (per-message, 24h window, Oct 2026 changes) — https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing

**Competitors (accessed 12 Dec 2026)**
- Marqii pricing — https://marqii.com/pricing
- Reviewshake pricing — https://reviewshake.com/pricing
- GatherUp pricing — https://gatherup.com/pricing/
- NiceJob pricing — https://get.nicejob.com/pricing
- BrightLocal pricing — https://www.brightlocal.com/pricing/
- Podium pricing (third-party) — https://ziwimarketing.com/blog/podium-pricing
- Birdeye pricing (third-party) — https://feedback-guru.com/pricing-guides/birdeye-pricing
- Ovation — https://ovationup.com/restaurant-satisfaction

**Market data**
- National Restaurant Association, *2026 State of the Restaurant Industry* — https://restaurant.org/research-and-media/research/research-reports/state-of-the-industry/
- US Census, *2023 County Business Patterns* — https://www.census.gov/programs-surveys/cbp.html
- RestaurantData, *First-Half 2026 Restaurant Closure Report* — https://restaurantdata.com/first-half-2026-restaurant-closure-report
- Luca, M., *Reviews, Reputation, and Revenue: The Case of Yelp.com*, HBS 2011 — https://www.hbs.edu/faculty/Pages/item.aspx?num=41233

**UX standards**
- W3C, *WCAG 2.2 Quick Reference* — https://www.w3.org/WAI/WCAG22/quickref/
- web.dev, *Web Vitals* — https://web.dev/articles/vitals
- Nielsen Norman Group, *10 Usability Heuristics for User Interface Design* — https://www.nngroup.com/articles/ten-usability-heuristics/
- Statcounter, *Desktop vs Mobile Market Share, United States, Nov 2026* — https://gs.statcounter.com/platform-market-share/desktop-mobile/united-states-of-america

**Internal**
- `docs/GTM-US-FIRST-LEADS-AND-PRICING.md` (existing GTM analysis)
- `lead-engine/output/ALL-STATES.csv`, `lead-engine/output/PRIORITY.csv`, `lead-engine/ledger/delivered.jsonl`
- `docs/EMAIL-BREVO.md`
- `server/src/index.ts` (plan seed), `client/app/pricing/pricing-table.tsx`, `client/app/terms/page.tsx`


