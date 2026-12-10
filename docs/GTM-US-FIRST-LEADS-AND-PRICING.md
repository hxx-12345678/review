# BEYONDVYU — US-First GTM: Verified Leads, Demand, Pricing (Dec 2026)

Written 2026-12-09. US first; UK, Canada, Middle East (UAE), Australia follow in that order.
Evidence grades: **A** = official/primary source, **B** = reputable secondary, **C** = vendor blog or single small sample. Anything not graded is our own reasoning.

---

## 0. The answer in ten lines

1. **Demand is real.** 97% of US consumers read local reviews; 41% now *always* read them (up from 29%); 45% use ChatGPT-style tools for local recommendations (BrightLocal 2026, **A/B**). US SMBs already pay $75–$600/month for review tools (**C**, consistent across many sources).
2. **The wedge is not "cheaper Podium".** It is: *no contract, honest (no gating), and we show you which complaint is costing you stars and track the fix.* Podium/Birdeye cancellation and auto-renewal complaints are common (**C**).
3. **Start: restaurant groups (2–10 locations) in Houston, then Dallas–Fort Worth.** Texas leads US restaurant openings, publishes free daily data that shows *which operator is opening a new location before it opens* (TABC pending liquor applications), and the product already has restaurant-group features. Auto repair / home services in California are the second test. Not dental yet — patient feedback is very likely HIPAA-protected and dentists will ask for a BAA you cannot sign (see §3.3). City-by-city source map: **§3A**.
4. **"Verified leads" are not something you buy; they are a 4-step process:** official registry (exists + licensed) → Google listing (operating + review pain = intent) → live phone call (human-verified) → owner email from their own website. Contact data decays ~22–30%/year (**C**), so build small fresh batches weekly, never one big list.
5. **Best free US sources, ranked by accuracy:** state license data (CA BAR auto repair, CA CSLB contractors, TX TDLR — **A**, updated daily), city restaurant-inspection data (**A**), CMS NPI registry (**A**, but self-reported and often stale), Overture Maps with confidence ≥ 0.9 (**C**: ~95% correct in one sample), Google Places for live qualification only. OpenStreetMap and resold "lead lists" are not good enough.
6. **Channel order: phone first, email second, partners third.** Live, hand-dialed calls to business landlines are outside the Do Not Call registry for B2B (**A**). No autodialers, no prerecorded messages, avoid mobile numbers.
7. **Pricing: raise the US floor.** $29 Starter puts you in the $7–$29 AI-tool price war and cannot pay back outbound sales cost. Move to **$49 Starter / $99 Growth / $79 per location for 2–10 sites**, month-to-month, with a founding-customer offer to learn willingness to pay (§5).
8. **Fix three product blockers before US outbound:** (a) customer review drafts must stay grounded in the customer's own input (done, see §7), (b) USD billing runs through Razorpay until Stripe is live (Stripe is expected within days; keep Razorpay for INR), (c) US SMS needs Twilio A2P 10DLC registration.
9. **First 90 days target:** 400 verified leads → 120 conversations → 30 trials → 10–15 paying US customers, plus willingness-to-pay data from every call.
10. **Code changes already made** in this pass are listed in §8.

---

## 1. What the product is (code review summary)

Verified by reading the server routes, Prisma schema, client flows and tests.

| Area | What exists | State |
|---|---|---|
| Feedback capture | QR / link / NFC / SMS / email / WhatsApp, multilingual (US: English + Spanish), industry-specific question sets | Solid |
| Review path | Same Google review path for every rating (no gating) | Good — a real US differentiator |
| AI | Talking points (reminders) and a **full review draft** in the customer's voice (`/api/ai/generate-review`), reply drafting, insights, multi-provider failover | Draft = compliance risk, see §7 |
| Intelligence | Journey analytics, touchpoint attribution, review-gap vs competitors, AI-visibility check | Strong and unusual at this price |
| Improve | Complaint → task with owners, due dates, escalation, recurrence after resolution | Strongest moat vs cheap tools |
| Google Business Profile | OAuth, sync, reply | Works when connected |
| WhatsApp | Full automation workspace on the customer's own WABA | Strong for India/UAE, minor in US |
| Billing | Razorpay subscriptions in INR and USD, credits, top-ups | US-unfriendly (see §7) |
| Countries | Only `IN` and `US` (`Business.country`); unknown locations default to India/INR | Blocks UK/CA/AU/UAE |

**Gaps that matter for the US buyer**

- No HIPAA posture (no BAA, AI providers via routers, feedback can contain health details) → blocks dental, med spa, chiro, optometry.
- US SMS lacked opt-out language, consent capture and frequency caps → **fixed in this pass** (§8).
- Review-request email lacked CAN-SPAM footer and replies went to a no-reply box → **fixed**.
- No integrations with the systems US shops run on (auto shop management software, Square/Toast POS, dental PMS). Review requests stay manual, which is the #1 reason SMBs stop using review tools.
- No US social proof yet (case studies, G2/Capterra reviews).

---

## 2. Is there US demand? Yes — and where it is strongest

**Evidence**
- 97% read reviews for local businesses; 41% "always" read them (29% last year); Google is still the main review site at 71%; Apple Maps rose to 27%; 45% use generative AI for local recommendations. — BrightLocal Local Consumer Review Survey 2026 (**A** for the publisher, figures provisional until checked against the full report).
- A one-star rating increase is linked to a 5–9% revenue increase for independent restaurants (Harvard Business School, Yelp data — **A**, older but the standard citation).
- FTC Consumer Review Rule (16 CFR 465) is now being enforced: warning letters went to 10 companies on 22 Dec 2025, published April 2026; penalties up to $53,088 per violation. Targets: review suppression, undisclosed incentives, fake reviews (**A/B**). Owners are anxious about doing reviews "the legal way" — a selling point *if the product itself is clean*.
- Spend already exists: NiceJob ~$75–95/mo, GatherUp ~$99/mo, Grade.us $25–99, Podium ~$399–599/mo on 12-month terms, Birdeye ~$299–449 per location per month; agencies charge SMBs $500–2,000/month for managed reputation (all **C**, consistent across sources).

**Who buys fastest (our reasoning from the evidence)**
Businesses where (1) one customer is worth a lot, (2) customers choose by searching "near me", (3) quality varies visibly, and (4) the owner answers the phone:

| Vertical | Review dependence | Avg ticket | Free verified lead source | HIPAA | Verdict |
|---|---|---|---|---|---|
| **Restaurant groups (2–10 units)** | High | $20–60 × high volume | TX TABC pending applications + licence data, Comptroller mixed-beverage receipts, city inspections (**A**) | No | **Start here (Houston → DFW)** — see §3A |
| **Independent auto repair** | Very high (trust problem) | $400–700 | CA Bureau of Automotive Repair registrations (**A**); Texas does not license repair shops | No | Second test (California) |
| **Home services** (HVAC, plumbing, electrical, roofing) | Very high | $300–10k | CA CSLB master contractor list, TX TDLR daily CSV (**A**) | No | Third |
| Dental | Very high | $200–2k+ | CMS NPI + TX TSBDE daily download (**A**) | **Yes** | Phase 2 after BAA |
| Med spa / chiro / optometry | High | $150–1k | NPI (**A**) | Yes | Phase 2 |
| Single restaurants | High but low ticket | $20–60 | City inspection data (**A**) | No | Low ARPU, high churn — only via groups or inbound |
| Salons / barbers | Medium | $40–150 | TX TDLR (**A**) | No | Later, low ARPU |

---

## 3. Verified leads — what to do (US)

### 3.1 What "verified" must mean

A lead counts as verified only when all four are true:

1. **Exists and is legitimate** — appears in an official registry (state licence, NPI, city inspection) with an active status.
2. **Is operating now** — Google listing is open, has reviews in the last 90 days.
3. **Has pain we solve** — measurable review gap or rating problem (§3.4).
4. **Reached a human** — someone at the business answered the published business number, and you have the owner's/manager's name.

Steps 1–3 are automated. Step 4 is the phone call, and it is the only verification that cannot go stale between the list and the sale. B2B contact data loses roughly 22–30% of its accuracy per year (**C**, HubSpot model cited widely); 1 in 4 businesses opens, closes or moves each year (Overture, **B**). Therefore: **build 100–150 leads per week, call them within 7 days, never buy or build a 10,000-row list.**

### 3.2 US sources, ranked by measured accuracy

| # | Source | Cost | What you get | Accuracy evidence | Use it for |
|---|---|---|---|---|---|
| 1 | **State licensing data** — CA DCA open data (incl. Bureau of Automotive Repair), CA CSLB master contractor list, TX TDLR licence files (CSV, updated daily), TX TSBDE dentists (daily download) | Free | Legal name, licence status, address, often phone | **A** — the legal record; status is maintained because licences expire | Step 1 (exists + licensed). Best source in the US. |
| 2 | **City restaurant-inspection open data** — NYC (43nn-pn8j), Chicago (4ijn-s7e5), Austin, SF, etc. via Socrata, keyless | Free | Every food business inspected, with address; new ones appear before/at opening | **A**, but freshness varies by city — check the newest row date | Restaurant groups and **new openings** (high intent) |
| 3 | **CMS NPI Registry API / monthly file** | Free, keyless | Practice name, practice-location phone, *authorized official* (usually the owner), enumeration date | **A** source but self-reported: a 2013 HHS OIG audit found 48% of records had some inaccuracy, mostly addresses (**A**, old) | Dental/health in Phase 2. Always cross-check with Google. Script provided (§8). |
| 4 | **Florida Sunbiz daily filings** | Free (SFTP) | New companies filed that day | **A**, but no phone, and many filings never open a storefront | Trigger list for new businesses only |
| 5 | **Overture Maps Places** (AWS/Azure Parquet, BigQuery public dataset) | Free | 64M+ places, phone, website, category, `confidence`, `operating_status` | **C**: in one 308-place sample, 63% correct overall, 81% at confidence ≥ 0.6, **95% at ≥ 0.9**. US operating status refreshed for 8.5M places from June 2026 (**B**) | Covering states with no licence data (auto repair outside CA, home services). Keep confidence ≥ 0.9 only. |
| 6 | **Google Places API (New)** | Free tier: Text Search Pro 5,000/month, Place Details Essentials 10,000/month (**A**) | Live rating, review count, website, open/closed | Best *freshness* signal, but closures are crowdsourced and sometimes wrong (**B**) | Step 2–3 qualification **only**. Google's terms limit storing Places content — keep place IDs, re-fetch at call time, do not resell or keep a permanent copy. Check the current Maps Platform terms. |
| 7 | OpenStreetMap | Free | POIs | **C**: 23–47% coverage of real businesses in US studies; phones sparse | Do not use as a lead source |
| 8 | Resold "verified lists" (marketplaces, scrapers, list brokers) | Paid | Whatever they scraped | Unknown provenance, often the same public sources, already stale | Do not use |

**Free email verification reality:** syntax + MX + SMTP checks catch only ~60–70% of bad addresses and say nothing on catch-all domains, which are common for small businesses (**C**). So: take the email from the business's own website contact page or ask for it on the call. Never guess `firstname@domain`.

### 3.3 Why not dental first (HIPAA)

A dental practice is a HIPAA covered entity. A feedback tool that stores a patient's phone/email plus what they said about their treatment is very likely handling protected health information, so the practice needs a Business Associate Agreement from you and from every sub-processor (hosting, email, SMS, AI providers). Competitors serving dental (Podium, Birdeye, Weave) sign BAAs; buyers ask in the first call. Confirm with a US healthcare-privacy lawyer before selling to any provider.

What it takes: BAA template, BAA-capable hosting, email and SMS providers; an AI provider path with a BAA or zero-retention terms; audit logging; a "do not enter health details" design on the feedback form. Plan 4–8 weeks. Until then, the NPI script is useful for list building and market sizing only.

### 3.4 Buying-intent score (who to call first)

From the Google listing (re-fetched at call time):

- Rating **3.5–4.4** (losing clicks, fixable) → strongest
- Review count **below the median of the top 3 local results** for their category + city → strong
- **Unanswered negative reviews** in the last 60 days → strong (they feel pain this month)
- **New business** (new licence, new inspection, NPI enumerated < 12 months, new Sunbiz filing) → strong; they have no habits or contracts yet
- Already 4.8★ with 3× the local median reviews → skip (has a tool or doesn't need one)
- Fewer than 10 reviews and no website → low priority (may be inactive)

`server/src/scripts/us-leads/npi-leads.lib.ts → scoreLead()` implements the first two and the skip rules.

### 3.5 The weekly lead machine (one founder, ~10 hours/week)

| Day | Work | Output |
|---|---|---|
| Mon | Pull 150 records for one metro + one vertical from source #1/#2 (or #5) | Raw list |
| Mon | Qualify with Google (open, rating, reviews, last review date); drop chains/franchises | ~100 qualified |
| Tue–Thu | Call 25–35/day, 10:00–11:30 and 14:00–16:00 local time (avoid lunch rush for restaurants, mornings for auto shops are busy) | 25–40 conversations |
| Same call | Get owner name + best email, ask the 4 pricing questions (§5.4) | Verified lead + WTP data |
| Within 1 hour | Send the free **Review Health Check** for their business (your `/health-check` page) — personalised, not a pitch | Trial bookings |
| Fri | Follow-up email to "not now" contacts; log everything; re-score | Pipeline |

**Rules:** one metro at a time (local references sell: "we work with 3 shops in Sacramento"); hand-dial only; business numbers only; honour "don't call again" immediately and keep an internal do-not-contact list. Florida, Oklahoma, Washington and Maryland have stricter state telemarketing laws (**C**) — start elsewhere (California and Texas are the best-documented data states).

### 3.6 Email outreach (second channel)

- **Law (US):** CAN-SPAM allows B2B cold email without prior consent if you use honest headers and subject, identify yourself, include a postal address and an opt-out honoured within 10 business days (**A/B**).
- **Deliverability:** Google/Yahoo require SPF, DKIM, DMARC, one-click unsubscribe for bulk mail and a spam rate under 0.3% (target < 0.1%) (**A**, Google FAQ). Use a separate outreach domain (e.g. `trybeyondvyu.com`), warm it up, send ≤ 30/day per inbox, plain text, one link.
- **Benchmarks:** cold email averages ~3–4% replies; small, locally specific lists do better (6% for 21–50 recipients) (**C**). Phone converts SMB owners faster when they answer (**C**). Use email to follow up calls, not instead of them.
- **Message:** lead with *their* data: "Your shop has 38 Google reviews and a 4.2; the three shops ranking above you near 95814 average 210 and 4.7. Here's your free report." Never claim results you don't have.

### 3.7 Partner channels (fastest scale after the first 10 customers)

1. **Local marketing agencies** that already sell SEO/websites to auto shops and contractors: agency price, white-label, they resell at $150–300/month. Agencies are also easy to find from the footers of client websites you see during lead qualification.
2. **Shop-management / POS integrations:** automatic review requests after a repair order or payment is the feature that stops churn. Toast has a formal partner application; Square's marketplace requires partner approval and one developer-forum post says onboarding was paused in Oct 2026 — check before investing. For dental later, Open Dental has a documented API with developer keys.
3. **Associations and trade shows** in the beachhead vertical (state auto repair associations, contractor associations): Capterra's 2026 data shows successful SMB buyers rely on industry experts (51%) and review sites (45%) (**B**). Get listed on G2/Capterra once you have 5 US customers who will review you.

---

## 3A. Where to start — city/state lead-source map (US)

### 3A.1 Choosing the first city

| Signal | Evidence |
|---|---|
| Restaurant openings, 2026 | Coming Soon Project (66 metros, to Nov 2026): NYC #1, **Dallas–Fort Worth #2, Houston #3**, LA #4, Atlanta #5, Phoenix #6, Austin #9. RestaurantData H1 2026: **Houston #1 city** (265 records); summer 2026: **DFW #1** region (469), Austin–San Antonio #2, Houston–Galveston #3 (**B/C**) |
| Small-business formation | Austin named fastest-growing small-business city 2026; Miami leads new applications per capita among large metros (**C**) |
| Ownership churn | Restaurant ownership transfers nearly doubled in 2026 (**C**) — a new owner re-chooses vendors |
| Free official data | Texas has the deepest free stack (below); Chicago is second; Florida is good but has a strict telemarketing law |

**Decision: Houston first (weeks 1–6), Dallas–Fort Worth second (same Texas data, no new setup), Chicago third.** NYC and LA have demand but are the most crowded and expensive markets for a first reference base. One metro at a time so every new customer becomes a local reference.

**Texas rules to respect:** SB 140 (effective 1 Sep 2025) brought text messages under Texas telemarketing law, with registration and a $10,000 bond unless an exemption applies; consent-based texting was confirmed exempt after the Nov 2025 settlement (**B**). So: **never cold-text Texas prospects.** Chapter 302 has a "certain commercial sales" (business purchaser) exemption (§302.056) — I could not read its exact conditions from the official statute page, so have a Texas lawyer confirm it before calling at volume. Live, hand-dialled calls to published business lines + CAN-SPAM-compliant email are the plan. For BEYONDVYU's own customers, the consent checkbox added in this pass (§8) keeps their review-request texts on the consent-based side.

### 3A.2 Texas (Houston, Dallas–Fort Worth, Austin, San Antonio) — verified sources

| Source | What it tells you | Access | Use |
|---|---|---|---|
| **TABC Pending Original (new) Licence Applications** | New bars/restaurants applying for alcohol licences — weeks before opening; includes applicant entity | Free, daily (data as of midnight prior day); CSV/JSON; City of Austin portal `mxm5-tdpj`, mirrored on data.gov (**A**) | **#1 trigger: "you're opening location #3"** |
| **TABC Licence Information** | All active licences; same legal entity on several licences = a restaurant group | Free, Texas Open Data Portal, API (**A**) | Find multi-unit operators and count locations |
| **Mixed Beverage Gross Receipts** (Comptroller) | Monthly alcohol receipts per taxpayer and location | Free, Texas open data (**A**; check the current state-portal dataset) | Size the operator; skip tiny ones; spot falling sales |
| **TDLR TABS project records** | Accessibility-review filings for new construction/renovation, with facility name, address and start date | Free search on tdlr.texas.gov (**A**) | Early signal (months before opening) |
| **City health inspections** — Houston (data.houstontx.gov; check newest fiscal-year file, older files are stale), Dallas open data food scores, Austin (`ecmv-9xxi`) | Every operating food business; first inspection ≈ just opened | Free (**A**, freshness varies) | Confirm it is operating; new-opening trigger |
| **TABC Public Inquiry / application status** | Single-record lookup | Free (**A**) | Verify one prospect, not for lists |
| TDLR licence files, TSBDE dentists, NPI | Other verticals | Free daily CSV (**A**) | Phase 2 |

### 3A.3 Other priority metros — verified sources

| State / metro | New-opening or ownership signal | Operating-business list | Owner names | Notes |
|---|---|---|---|---|
| **Illinois — Chicago** | Business Licenses dataset `r5kz-chrr`, 2002–present, updated daily; "Current Liquor & Public Places" view | Current Active Licenses `uupf-x98q`; food inspections `4ijn-s7e5` | **Business Owners dataset** (joins on account number) | Best owner data of any US city (**A**) |
| **California — LA, SF, San Diego** | **ABC New Applications** daily report + daily CSV export (7am PT), by county | LA County restaurant & market inspections (data.lacounty.gov); note LA reports after 25 Aug 2025 need a records request | — | ABC feed is excellent; also DCA/BAR (auto repair), CSLB (contractors) (**A**) |
| **New York — NYC** | **SLA Current Pending Licenses** `f8i8-k2gm` on data.ny.gov | SLA active licences `9s3h-dpkz`; DOHMH inspections `43nn-pn8j` | — | Strong data, very crowded market (**A**) |
| **Florida — Miami, Tampa, Orlando** | **DBPR Hotels & Restaurants**: "new and change-of-owner food service licences issued" CSV; Sunbiz daily filings | DBPR district lists of active food establishments | Sunbiz officers | Free under Ch. 119 (**A**). Florida's telemarketing law is strict — email and in-person first |
| **Arizona — Phoenix** | Maricopa Restaurant Ratings Tool (last 7 days only) | Same | — | No bulk download found — weaker |
| **Georgia — Atlanta** | No official open dataset found | News roundups only | — | Weak; use Overture + Google |

### 3A.4 What ChatGPT's Houston list got right and wrong

| Claim | Verdict |
|---|---|
| Don't rely on Apollo/Clay for owner-operated restaurants; waterfall enrichment adds coverage, not proof | **Agree.** Same conclusion as §3.1 |
| Account-level research: find a dated reason to contact (new location) before hunting emails; aim for ≥70% usable leads per batch | **Agree** — good internal bar; use it as the QA gate in §3.5 |
| "MorningSheet Houston", "PourWire Houston" | **Not found** in any search — treat as invented; do not use |
| Houston Permit Portal | Real (city permitting); construction permits are noisy — TDLR TABS and TABC pending applications are more specific |
| Harris County food establishment search | Harris County requires food permits, but I found no public searchable permit database; Houston city inspections are on data.houstontx.gov |
| TABC Public Inquiry | Real, but one-at-a-time; the **bulk TABC datasets above are the better source** |
| Texas SOS searches cost $1 | Plausible (SOSDirect is paid); not needed — TABC licence data and the Comptroller give the legal entity free |

### 3A.5 The Houston restaurant-group playbook

1. **Every Monday:** pull TABC pending originals for Harris, Fort Bend and Montgomery counties. Match each applicant entity against TABC active licences → keep entities that already hold **1–9 other licences** (an existing group opening another unit).
2. **Size check:** Comptroller mixed-beverage receipts for their existing locations — skip operators too small to pay $79 × locations.
3. **Operator + decision maker:** restaurant website "About/Team", the entity on the licence, LinkedIn for "Director of Operations / Owner / Partner". Record the source for every name (the 70% test).
4. **Pain check:** Google rating and reviews of their *existing* locations — the location with the worst rating or most unanswered 1–2★ reviews is your opening line.
5. **Reason to call, dated:** "Saw your TABC application for the new Heights location — before it opens, here is how your other two locations compare on reviews, and the three complaints that keep repeating."
6. **Offer:** set up the new location free until opening day, plus the Review Health Check for existing ones; Multi-location plan after opening.
7. **Volume:** expect tens, not hundreds, of high-quality group signals per month in Houston — that is enough. Fill the rest of the week with operating multi-unit groups from the TABC licence data (step 1 without the "pending" filter).

---

## 4. Other markets (after the US loop works)

| Market | Cold B2B email | Best free official sources | Product blockers |
|---|---|---|---|
| **UK** | PECR allows email to corporate subscribers (limited companies) with identity + opt-out; sole traders/partnerships need consent (**B**, confirm with ICO) | Food Standards Agency hygiene-rating API — every food business, free, no key, updated daily (**A**); Companies House free monthly snapshot (**A**); CQC API for dentists (**A**, key may be needed) | GBP country, `+44` phones, GBP billing, UK GDPR |
| **Canada** | CASL: consent required; "conspicuous publication" implied consent only if the address is published without a no-spam statement and the message is relevant to their role; up to CAD 10M penalties (**B**) | Toronto DineSafe, Vancouver/Hamilton business licences, StatCan Open Database of Businesses (partial) (**A**) | CAD billing, CASL consent records, French for Quebec |
| **UAE** | WhatsApp-first culture; email/phone outreach common in B2B | Dubai Pulse: DED licence master (mainland), Dubai Municipality food business data (some datasets need a permission request) (**A**) | AED billing, Arabic, WhatsApp product is the lead offer here |
| **Australia** | Spam Act: consent required, inferred consent for conspicuously published business addresses (**B**) | ABN Lookup web services, free with registration GUID (**A**) | AUD billing, `+61` phones |

All four need the country model in `inferCountryAndCurrency()` and `normalizePhoneNumber()` extended — today a UK business silently becomes an Indian business billed in INR.

---

## 5. Pricing and willingness to pay (US)

### 5.1 Market price map (per month, one location)

| Tier | Products | Price | What the buyer gets |
|---|---|---|---|
| Budget AI tools | WiserReview and similar | $7–29 | Review requests + AI replies |
| Self-serve SMB | NiceJob, GatherUp, Grade.us | $25–135 | Review requests, widgets, no contract |
| Platforms | Podium, Birdeye | $299–600 (annual contracts) | Reviews + messaging + payments, sales-led |
| Agency retainer | Local agencies | $500–2,000 | Done-for-you |

Sources are mostly third-party (**C**) but agree on the ranges.

### 5.2 Where BEYONDVYU fits

Your product does more than the self-serve tier (task workflow, recurrence tracking, touchpoint analytics, AI visibility) but is unknown and has no US proof. The realistic band is the **self-serve tier: $49–$99 per location**. Staying at $29 means:
- you are compared with $7–29 tools on price, not with NiceJob/GatherUp on value;
- outbound sales cost (calls + demos + onboarding) does not pay back. Illustration, not data: if it takes ~4 hours of founder time to land one customer, at $29/month gross profit of ~$25 that is a long payback before churn; at $99 it is a few months.

### 5.3 Recommended US packaging (test, then lock)

| Plan | Price | Who | Includes |
|---|---|---|---|
| Free | $0 | Try-out | 1 location, QR + link, feedback inbox, basic analytics |
| **Starter** | **$49/mo** ($490/yr) | Single shop | AI reply drafting, insights, email requests, Review Health Check |
| **Growth** ★ | **$99/mo** ($990/yr) | Single shop that wants results | Everything + SMS requests (fair-use cap), GBP sync, complaint→task workflow, monthly owner report |
| **Multi-location** | **$79 per location/mo**, 2–10 locations | Small chains, restaurant groups | Everything + location comparison dashboards |

- **Month-to-month, cancel in-app, no setup fee.** Put "No annual contract. Cancel in two clicks." next to the price — it answers the #1 complaint about Podium/Birdeye directly.
- **Founding-customer offer (first 50 US customers):** Growth at $49/month locked for 24 months in exchange for a 20-minute case-study call and a G2 review. It buys proof and gives clean willingness-to-pay data.
- **Remove "Restaurant Group $249"** as a separate SKU; it is cleaner as Multi-location × locations.
- **SMS is a real cost** (Twilio per-message + carrier fees + 10DLC registration fees): include a fair-use allowance on Growth and sell top-ups; do not offer unlimited SMS.
- **Keep India pricing separate** — the INR plans are a different market.

### 5.4 How to measure buying and paying intent (do this on every call)

Ask exactly these four questions (Van Westendorp-style) after showing their Review Health Check:
1. At what monthly price would this be so cheap you'd doubt it works?
2. At what price is it a bargain?
3. At what price does it start to feel expensive, but you'd still consider it?
4. At what price is it too expensive to consider?

Also record: current tool and what they pay; contract end date; who decides; number of locations. After 30 calls, plot the four curves; the "expensive but would consider" median is your Growth price. If most owners say "expensive" below $99, drop Growth to $79 — do not go back to $29.

Leading indicators of paying intent (in order of strength): they ask about contract terms → they ask how long setup takes → they give you their Google login to connect GBP → they print the QR code. Treat anyone who reaches step 3 as a closing opportunity that week.

---

## 6. 90-day plan (US)

| Weeks | Goal | Done when |
|---|---|---|
| 0–2 | **Fix blockers** (§7): review drafts off (done), Stripe for USD when live, Twilio 10DLC, outreach domain warm-up, US case-study-ready onboarding | A US shop can sign up, pay in USD and send a compliant SMS |
| 2–6 | **Houston restaurant groups** (§3A.5): TABC + Comptroller + Google, phone first, email second | 40+ conversations with operators, 8–10 trials, WTP data from 30 calls |
| 6–10 | **Dallas–Fort Worth** with the same pipeline; start a small **California auto repair** test (BAR data) to compare verticals; 2 agency partner pilots | 10–15 paying customers (mostly multi-location), 3 case studies |
| 10–13 | Decide price from WTP data; G2/Capterra listing; one POS or shop-software integration scoped; start HIPAA/BAA work if dental remains the larger prize | Repeatable weekly funnel with known conversion rates |

Metrics to track weekly: leads built, % verified on call, conversations, Health Checks sent, trials, paid, price accepted, churn reasons.

---

## 7. Product blockers to fix before scaling US outbound

1. **Customer review drafts (highest risk).** `client/components/feedback/feedback-flow.tsx` auto-calls `/api/ai/generate-review`, which writes a full review "like a real customer typing on their phone" that the customer can copy. Your own FAQ and JSON-LD say AI "never invents … wording they can paste". Secondary sources report that Google treats business-proposed or AI-written review text as a policy violation even when the experience is real (**C**, check Google's prohibited-content policy directly), and the FTC Consumer Review Rule makes this a live US enforcement topic. Decide one of:
   - keep only talking points (bullets) and a blank review box — matches the published claim; or
   - keep the draft but change every public claim, add a clear "AI-assisted — edit into your own words" step, and accept platform risk.
   **Resolved (third pass):** writing help is back as a feature, rebuilt to stay inside the rules: drafts come only from what the customer ticked, typed or said (business signature items and AI talking points are no longer fed in); any draft that adds a number or name the customer didn't give is rejected and retried, then replaced by the customer's own words; nothing is drafted from a star rating alone; the customer edits and posts it themselves. Dictated reviews get a "Tidy up my words" button (punctuation and filler words only), and speech recognition now uses the business's country accent. Owner-written review text (`/reviews/generate-draft`) has its own flag, `OWNER_REVIEW_DRAFTS_ENABLED`, off by default. Public claims (FAQ, Terms, Trust, settings) updated to match.
2. **USD billing.** Razorpay only for now; every non-India business is billed in USD through it. Stripe is expected in a few days: when it lands, route USD to Stripe and keep Razorpay for INR. Expect more international-card declines on Razorpay meanwhile, so offer a payment link as a fallback on sales calls. US sales tax on SaaS still needs a decision once revenue starts.
3. **Twilio A2P 10DLC** brand + campaign registration, or US SMS will be filtered.
4. ~~Country model limited to IN/US~~ — **fixed in second pass** (IN, US, CA, GB, AU, AE, NZ, IE, SG, SA, QA).
5. **HIPAA/BAA** before any healthcare vertical.
6. **Integrations** for automatic post-visit requests (largest driver of retention).

---

## 8. Changes made in this pass

| Change | Files |
|---|---|
| US SMS review requests now name the business and append "Reply STOP to opt out."; body is shortened so the opt-out line is never cut | `server/src/utils/review-request-compliance.ts`, `server/src/routes/communications.ts` |
| Owner must confirm the customer agreed to be contacted (checkbox in UI, enforced by API) | `client/components/dashboard/qr-generator.tsx`, `client/lib/api.ts`, `server/src/routes/communications.ts` |
| One review request per customer per business per 30 days (SMS and email) | `server/src/routes/communications.ts` |
| Twilio "recipient opted out" (21610) returns a clear message instead of a generic error | `server/src/services/sms.ts`, `server/src/routes/communications.ts` |
| Review-request email: CAN-SPAM footer (who, where, why, how to stop), replies and List-Unsubscribe go to the business owner, owner-written templates are HTML-escaped | `server/src/services/email.ts` |
| Free US lead builder from the CMS NPI registry with optional Google review-signal scoring and CSV output (formula-injection safe); output folder git-ignored | `server/src/scripts/us-leads/*`, `.gitignore` |
| Unit tests for both, added to `npm test` | `*.test.ts`, `server/package.json` |

Run the lead builder:

```bash
cd server
npx tsx src/scripts/us-leads/us-leads.ts --state TX --city Austin --taxonomy "Dentist"
npx tsx src/scripts/us-leads/us-leads.ts --state TX --zips 78701,78704 --enrich --max-enrich 200
```

The NPI host could not be reached from the build machine, so the script was tested against a fixture of the documented v2.1 response, not live. Run it once and check the first rows by hand.

### Second pass

| Change | Files |
|---|---|
| **All regions:** one country model (IN, US, CA, GB, AU, AE, NZ, IE, SG, SA, QA); country is detected from the business address (UK postcodes, Canadian provinces, Australian states, US state + ZIP, Indian PIN); "UK" is accepted as GB | `server/src/utils/regions.ts`, `server/src/routes/businesses.ts` |
| Phone numbers for every supported country (+44 07…, +1 for Canada, +61, +971, "(0)" trunk digits); India and US behaviour unchanged and tested | `server/src/utils/phone.ts` |
| SMS: every non-India number goes through Twilio, with the business name and STOP line | `server/src/services/sms.ts`, `server/src/routes/communications.ts` |
| Billing: INR for India, USD for everyone else (Razorpay); pricing page and billing page labels match. **No price amounts changed** | `server/src/routes/payments.ts`, `client/app/pricing/pricing-table.tsx`, `client/app/dashboard/billing/page.tsx` |
| WhatsApp templates use the business's country locale | `server/src/services/whatsapp*.ts` |
| AI customer review drafts off by default (server returns 410; UI hides the button) | `server/src/config/env.ts`, `server/src/routes/ai.ts`, `server/src/routes/reviews.ts`, `client/lib/feature-flags.ts`, `client/components/feedback/feedback-flow.tsx` |
| **US lead engine** (separate folder): Google Places → own-website verification → buying-intent score → ranked CSV per state | `lead-engine/` (see its README) |
| Tests for regions and phones | `server/src/utils/regions.test.ts` |

---

## 9. Sources

Consumer demand and market
- [BrightLocal Local Consumer Review Survey 2026](https://www.brightlocal.com/research/local-consumer-review-survey/)
- [Digital Applied — online review statistics 2026](https://www.digitalapplied.com/blog/online-review-statistics-2026-consumer-trust-data)
- [Capterra 2025 Tech Trends: SMB vs enterprise](https://www.capterra.com/resources/tech-trends-smb-enterprise-software-purchase-tips/)
- [Capterra press release Oct 2025 (2026 report)](https://www.businesswire.com/news/home/20251007148096/en/Businesses-With-Disappointing-Software-Purchases-Twice-as-Likely-to-Overspend-in-the-Next-Year-Capterra-Report-Finds)
- [Chris Hinman — State of ORM 2026](https://chrishinman.com/state-of-orm-2026)
- [Census 2023 County Business Patterns](https://www.census.gov/newsroom/press-releases/2025/2023-county-business-patterns.html)

Competitor pricing and complaints
- [Feedback Guru — review software pricing 2026](https://www.feedback-guru.com/pricing-guides/review-management-software-pricing)
- [Birdeye pricing 2026 (ContractorToolStack)](https://contractortoolstack.com/software/birdeye/pricing/)
- [Podium pricing 2026 (Replifast)](https://www.replifast.com/blog/podium-pricing-2026)
- [Grade.us pricing (G2)](https://www.g2.com/products/grade-us/pricing), [GatherUp pricing (Capterra)](https://www.capterra.com/p/239159/GatherUp/pricing)
- [Podium alternatives (SocialPilot)](https://www.socialpilot.co/reviews/alternatives/podium-alternatives), [Quo — Podium alternatives](https://www.quo.com/blog/podium-alternatives/)
- [Praising.ai — reputation management cost 2026](https://praising.ai/blog/reputation-management-cost-guide-2026)

Law and platform policy
- [DLA Piper — FTC 2026 enforcement approach to fake reviews](https://www.dlapiper.com/en/insights/publications/2026/07/ftcs-2026-enforcement-approach-to-fake-reviews-takes-shape-takeaways-for-companies)
- [Arnold & Porter — FTC warning letters](https://www.arnoldporter.com/en/perspectives/blogs/consumer-products-and-retail-navigator/2026/01/ftc-warning-letters-over-consumer-review-rule)
- [WiserReview — Google review policy 2026](https://wiserreview.com/blog/google-review-policy/), [ReplyOnTheFly — Google 2026 policy update](https://www.replyonthefly.com/blog/google-review-policy-update-2026)
- [FTC — Telemarketing Sales Rule / who must comply](https://www.ftc.gov/tsr), [Wipfli — TCPA and B2B](https://www.wipfli.com/insights/articles/does-tcpa-apply-to-b2b-marketing-key-rules), [NatLawReview — business number TCPA case](https://natlawreview.com/article/once-business-number-not-always-business-number-court-finds-shelton-can-sue-b2b)
- [Google email sender guidelines FAQ](https://support.google.com/mail/answer/14229414?hl=en-GB), [Red Sift — bulk sender requirements](https://redsift.com/guides/bulk-email-sender-requirements)
- [Cold email laws by country (iscoldemaillegal.com)](https://iscoldemaillegal.com/blog/cold-email-laws-by-country/), [Rework — CAN-SPAM, PECR, CASL](https://resources.rework.com/libraries/outbound-prospecting/cold-outreach-laws-explained)

Lead sources and data quality
- [CMS NPPES data dissemination](https://www.cms.gov/medicare/regulations-guidance/administrative-simplification/data-dissemination), [HHS OIG NPPES accuracy report](https://oig.hhs.gov/oei/reports/oei-07-09-00440.pdf), [NPPES vs commercial data](https://getprovyx.com/resources/nppes-vs-commercial-provider-data/)
- [California DCA Open Data Portal](https://dca.ca.gov/data), [CSLB master contractor list](https://www.cslb.ca.gov/OnlineServices/DataPortal/ContractorList.aspx)
- [Texas TDLR licence files](https://www.tdlr.texas.gov/LicenseSearch/licfile.asp), [TDLR — All Licenses (data.gov)](https://catalog.data.gov/dataset/tdlr-all-licenses), [Texas TSBDE licensee lists](https://tsbde.texas.gov/resources/licensee-lists/)
- [Florida Sunbiz daily data](https://dos.fl.gov/sunbiz/other-services/data-downloads/daily-data/)
- [Restaurant inspection data by city (DEV)](https://dev.to/mayd-it/restaurant-health-inspection-data-by-city-apis-and-traps-2o9p)
- [Overture Places guide](https://docs.overturemaps.org/guides/places), [Overture place schema](https://docs.overturemaps.org/schema/reference/places/place), [Overture in Earth Engine](https://developers.google.com/earth-engine/datasets/catalog/overture-maps_places_place?hl=en)
- [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [March 2025 changes](https://developers.google.com/maps/billing-and-pricing/march-2025)
- [Google Maps — combatting spammy closed labels](https://maps.googleblog.com/2011/09/combatting-spammy-closed-listing-labels.html), [DreamHost — GBP vs website mismatches](https://www.dreamhost.com/blog/google-business-profile/)
- [OSM South Bay parity study](https://wiki.openstreetmap.org/wiki/User:Minh_Nguyen/South_Bay_parity), [Glassman — Seattle restaurants in OSM](https://www.openstreetmap.org/user/Glassman/diary/40757), [SafeGraph vs OSM](https://www.safegraph.com/?p=947)
- [HubSpot-model data decay (Landbase)](https://www.landbase.com/blog/data-decay-rate-statistics), [Airscale — contact data decay](https://airscale.io/blog/b2b-contact-data-decays-faster-than-you-think-here-is-the-evidence)
- [Prospeo — email existence checks](https://prospeo.io/s/how-to-see-if-an-email-address-exists)
- [Mailshake — cold email benchmarks 2026](https://mailshake.com/blog/cold-email-benchmarks-2026/), [Modern Inbound — email vs calling](https://moderninbound.com/blog/cold-email-vs-cold-calling-2026)

Partners
- [Square App Marketplace](https://developer.squareup.com/docs/app-marketplace), [Toast integration partner process](https://doc.toasttab.com/doc/devguide/integrationDevProcess.html), [Open Dental API setup](https://opendental.com/site/apisetup.html)

City/state sources (§3A)
- [Coming Soon Project — restaurant openings 2026](https://comingsoonproject.com/openings/2026/), [Restaurant Magazine — H1 2026 development](https://www.restaurantmagazine.com/restaurant-development-sun-belt-western-markets-first-half-2026/), [RestaurantData — summer 2026](https://restaurantdata.com/summer-2026-restaurant-opening-cross-tab-analysis/), [ownership transfers 2026](https://theintelligent.us/food/2026/ownership-transfers-restaurants-nearly-double-new-openings-accelerate)
- [Stacker — best cities for small business 2026](https://stacker.com/stories/small-business/study-crowns-best-cities-small-businesses-2026), [BenefitsPro — US cities for small business](https://www.benefitspro.com/amp/2026/06/05/the-ultimate-us-cities-for-small-business-success/)
- [TABC pending original applications (data.gov)](https://catalog.data.gov/dataset/pending-original-new-primary-and-subordinate-license-applications), [TABC licence information](https://catalog.data.gov/dataset/tabc-license-information), [Mixed beverage gross receipts](https://catalog.data.gov/dataset/mixed-beverage-gross-receipts), [TDLR TABS project example](https://www.tdlr.texas.gov/TABS/Projects/TABS2026017586)
- [Houston food service inspections](https://data.houstontx.gov/dataset/city-of-houston-health-and-human-services-food-service-facility-inspections), [Dallas restaurant food scores](https://dallascityhall.com/departments/codecompliance/consumer-health/Pages/restaurant_food_scores.aspx), [Harris County food permits](https://publichealth.harriscountytx.gov/About/Divisions/Environmental-Public-Health/Food-Safety-Program/Food-Permits)
- [Texas SB 140 — NatLawReview](https://natlawreview.com/article/texas-exempts-consent-based-text-marketing-sb-140), [Varnum — SB 140 after settlement](https://www.varnumlaw.com/insights/texas-sb-140/), [Texas Bus. & Com. Code ch. 302](https://statutes.capitol.texas.gov/docs/BC/htm/BC.302.htm)
- [Chicago business licenses](https://catalog.data.gov/dataset/business-licenses), [Chicago business owners](https://catalog.data.gov/dataset/business-owners)
- [California ABC new applications](https://www.abc.ca.gov/licensing/licensing-reports/new-applications/), [ABC licensing reports](https://www.abc.ca.gov/licensing/licensing-reports), [LA County inspections](https://catalog.data.gov/dataset/restaurant-and-market-health-inspections), [LA County records note](https://publichealth.lacounty.gov/cor/prrpolicy.htm)
- [NY SLA pending licenses](https://catalog.data.gov/dataset/current-sla-pending-licenses), [NY SLA active licenses](https://catalog.data.gov/dataset/current-liquor-authority-active-licenses)
- [Florida DBPR restaurant public records](https://www2.myfloridalicense.com/hotels-restaurants/public-records/), [DBPR FAQ](https://www2.myfloridalicense.com/hotels-restaurants/faq/)
- [Maricopa Restaurant Ratings Tool](https://envapp.maricopa.gov/Report/WeeklyReport)

Other markets
- [UK FSA hygiene rating API](https://www.food.gov.uk/uk-food-hygiene-rating-data-api), [Companies House data products](https://www.gov.uk/guidance/companies-house-data-products), [CQC data](https://cqc.org.uk/about-us/transparency/using-cqc-data)
- [ABN Lookup web services](https://abr.business.gov.au/Tools/WebServices), [Toronto DineSafe](https://www.toronto.ca/community-people/health-wellness-care/health-programs-advice/food-safety/dinesafe/about-dinesafe), [StatCan Open Database of Businesses](https://www150.statcan.gc.ca/n1/en/catalogue/21260003)
- [Dubai Pulse — DED licences](https://www.dubaipulse.gov.ae/data/ded-licenses/ded_license_master-open), [Dubai Municipality food business data](https://www.dubaipulse.gov.ae/data/dm-inspections/dm_food_business_information-open?page=2)

Payments
- [Paddle — billing for India](https://www.paddle.com/billing/india), [Razorpay — MoR alternatives for Indian SaaS](https://razorpay.com/blog/?p=28434)
