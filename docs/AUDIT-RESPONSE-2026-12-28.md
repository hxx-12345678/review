# Response to the external product and pricing audit (28 Dec 2026)

Each audit point was checked against the code and public sources. This note records what was confirmed, what was corrected, what was changed, and what is left.

## 1. Fixed in this change

| Audit point | What we found | Change |
|---|---|---|
| Restaurant Group ($249, 5 locations) cost more than Pro ($99, 10 locations) for fewer locations | Confirmed. Nothing in the product justified paying more for fewer locations. | Restaurant Group now covers **up to 15 locations**, with 3x Pro's AI credits and custom onboarding. Prices are unchanged in every region. A test now fails if a dearer plan ever covers fewer locations than a cheaper one. Migration `20261228000000_restaurant_group_15_locations` updates the 6 USD/CAD/GBP rows. |
| Canada has no French | **Partly wrong.** The guest flow already offers English and French to Canadian businesses (`client/lib/guest-language.ts`). The website never said so. | Homepage, FAQ, how-it-works, comparison page and `llms-full.txt` now say "Canada: English and French". |
| No team roles | Confirmed, and there was a contradiction: the pricing FAQ said "Adding a team member does not change the subscription price", which implies team members exist. | The FAQ and the "Locations, not seats" card now say pricing is never per user, and that team roles are not available yet. |

## 2. Positioning (recommendation, not yet changed)

The audit's central point is right. QR codes and AI drafting are commodities. BeyondVyu's defensible value is the link between feedback and operational fixes:
- recurring issues;
- tasks with owners and deadlines;
- the resolution record;
- per-location comparison.

The hero subhead already says this ("you see what keeps coming up, so you can fix it"), but the headline still leads with "More Google reviews". Owner decision (28 Dec 2026): the hero headline is now "See why guests are unhappy. Prove what you've fixed." and the supporting copy uses the wording from the audit response. No retention or revenue numbers are claimed.

## 3. Still open (roadmap)

**1. Team roles: built (second change, 28 Dec 2026).**
- `BusinessMember` and `BusinessInvite` models; migration `20261228100000_business_team_roles`.
- Roles per location:
  - **owner**: everything.
  - **manager**: feedback, tasks, replies, review requests, review-form settings and branding.
  - **viewer**: read-only.
- Owner-only:
  - billing;
  - creating or deleting a location;
  - data export;
  - Google, WhatsApp and SMS connections;
  - the team itself;
  - the business name, Google listing, location, country, contact details and alert email.
- One helper (`server/src/utils/business-access.ts`) now scopes every business lookup, about 65 call sites. A member of location A cannot reach location B.
- Staff AI use is billed to the owner's plan, not the staff member's own account.
- Seats come from `SubscriptionPlan.teamSeats`, owner included: Free 1, Starter 2, Growth 5, Pro 15, Restaurant Group 20. They are counted per person across the owner's locations.
- Invites:
  - emailed, 7-day link with the token in the URL fragment;
  - only the invited email address can accept.
- Settings → Profile shows a Team card for owners and a "Your access" card for staff.
- Not yet: custom roles, SSO, one invite covering several locations at once, a "leave location" button for staff, and opening WhatsApp to managers.

**2. Other review platforms.** Each platform's rules decide whether we may ask:
- **Yelp: do not add.** Yelp's guidelines tell businesses not to ask anyone for reviews, and Yelp can penalize businesses that do ([Search Engine Land](https://searchengineland.com/yelp-increasingly-cracking-review-solicitation-across-internet-286290), [BrightLocal platform guidelines](https://www.brightlocal.com/learn/review-management/dos-and-donts/review-platform-guidelines/)).
- **Tripadvisor (UK/Canada hospitality): allowed** if every guest is asked and there are no incentives. Tripadvisor's own Review Express says it must not be used to contact selected guests only ([Tripadvisor Review Express](https://www.tripadvisor.ca/ReviewExpress)). This fits our "same path for everyone" model.
- **Facebook recommendations: policy not yet verified.** Check before building.
- **Suggested design:** one optional second platform per location, shown to every guest after the Google option, never instead of it.
- **Why it matters:** BrightLocal's 2026 survey reports consumers use an average of six review sites, and Google's share fell from 83% to 71% ([BrightLocal 2026](https://www.brightlocal.com/research/local-consumer-review-survey/), [PinMeTo summary](https://www.pinmeto.com/news/brightlocal-local-consumer-review-survey-2026/)).

**3. Integrations for automatic after-visit texts.** POS and booking triggers need integrations. Until they exist, sell QR plus manual or CSV sends, and say so plainly. (The site already discloses this.)

**Yelp check (P0): done.** No review request, button, template or automation points to Yelp. The word appears only where the AI-visibility check reads cited sources. The test `server/src/utils/no-solicited-yelp.test.ts` now fails the build if a Yelp mention appears anywhere else.

**4. Messaging setup.** US SMS needs the customer's own provider plus A2P 10DLC registration; WhatsApp needs their own WABA and approved templates. Add a guided checklist in onboarding. The `sms-readiness` endpoint already exists and can drive it.

**5. Quebec.** Hold Quebec outreach. The guest flow is in French, but the owner dashboard, emails and legal pages are English only. Sources disagree on what Bill 96 requires of software websites ([McCarthy Tétrault](https://www.mccarthy.ca/en/insights/blogs/consumer-markets-perspectives/french-language-requirements-bill-96-and-june-1-2025-common-misconceptions), [DLA Piper](https://www.dlapiper.com/en-us/insights/publications/2025/06/quebecs-language-laws-changed-this-week)). Get Quebec legal advice before launching there.

**6. Price position in Canada and the UK.**
- LocalClarity lists about US$10–12 per location per month ([TrustRadius](https://www.trustradius.com/products/localclarity/pricing)). At US$29 for one location, Starter is not the cheapest; it competes on the feedback-to-fix workflow.
- Pro, at about $9.90 per location for 10 locations, is at or below per-location competitors.
- The audit's StreetCred (£12.99) and Reviews Pro (£19.99) figures could not be confirmed from public sources and should be checked on those vendors' sites before being quoted.

## Checks run
- Server tests: all suites pass, including the new location-ordering check.
- Client tests: 32/32 pass.
- `tsc --noEmit`: clean on server and client.
- `next build`: passes after clearing stale `.next` output.
