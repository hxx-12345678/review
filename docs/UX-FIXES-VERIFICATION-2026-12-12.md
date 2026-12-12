# UX fix pass + functional verification — 2026-12-12

This document records the UX engineering pass over the client app (Next.js App Router),
the functional verification run against the local stack (PostgreSQL + API on :4000 +
client dev server on :3000), and what is still open.

Everything below is evidence from the runs described in section 5. No claim about the
market, legal rules, or vendor behavior is repeated here without its source; the source
ledger lives in `docs/GTM-MARKET-UX-VERIFIED-2026-12-12.md`.

## 1. P0 truth gaps (fixed)

1. **Onboarding advertised a ready QR code before the business existed.**
   - Before: the final wizard step said "Your review-collecting QR code and link are ready
     to share", "Google review link added", and "AI talking points enabled for customer prompts"
     even though the business is created only when the owner clicks "Create business".
   - After: the step is "Finish setting up" until creation succeeds; on success the step
     becomes "Your review page is live" and shows the real review link
     (`<appUrl>/r/<slug>`), a copy button, a real generated QR (via `qrcode.toDataURL`),
     and an "Open guest page" / "Get printable QR" link. Honest checklist items are shown
     based on what was actually configured (e.g. "No Google review link yet — add one in
     Settings").
   - Implementation: `client/components/onboarding/onboarding-wizard.tsx`.
2. **The advertised "private feedback" option did not exist.**
   - The FAQ already promised "Private feedback is offered alongside the public option",
     and the server API already accepts and persists `privateNote` (status
     `PRIVATE_FEEDBACK`), and the owner inbox displays it — but the guest flow never
     rendered the dead `PrivateStep` component.
   - After: the review step of the guest flow shows a secondary action
     "Prefer not to post publicly? Send this to the business privately". It opens the
     `PrivateStep` (name/email optional, feedback textarea, consent checkbox), submits
     through `POST /feedback/submit` with `privateNote`, then shows a "Thank you" state
     with a Back button to return to the public review step.
   - Verified in a real browser (Edge/Chromium via Playwright): rate 3 stars → language
     step → MCQ (select one option) → review step → private option → fill message →
     consent → "Thank you"; the note is persisted (see section 5, API checks).
3. **Pricing advertised a "Lite (₹100)" plan that the public pricing page never showed.**
   - The Terms said "Free (₹0), Lite (₹100/month), Starter (₹249/month)…", but the
     pricing page only sells Free/Start/Growth/Pro (+ Restaurant Group in USD).
   - After: Terms now lists Free, Starter, Growth, Pro, and Restaurant Group (USD),
     states INR for India and USD for other countries, and no longer claims GST is
     included without a source. The server catalog no longer returns the retired
     `lite` / `lite-yearly` plan rows to the public plans endpoint (existing
     subscriptions/invoices are untouched).
4. **Plan CTAs lost the plan intent.**
   - After: pricing card CTAs link to `/signup?plan=<slug>` (e.g. `/signup?plan=pro-usd`),
     the signup page stores the plan in `localStorage` (`beyondvyu_pending_plan`), and the
     billing page opens the checkout for that plan when it loads (query param or stored
     value). Verified: visiting `/signup?plan=pro` stores `pro`; the billing page
     preselects the matching monthly plan and opens the subscribe confirmation dialog.
5. **Dashboard silently swallowed data-load errors.**
   - After: a failed load shows an explicit error state ("We couldn't load your
     dashboard") with a Retry button; the page no longer pretends zero data.

## 2. Other UX / a11y fixes in this pass

- `client/components/star-rating.tsx`: both star components now implement the WAI-ARIA
  rating radio group pattern — `role="radiogroup"`/`role="radio"`, correct
  `aria-checked`, roving tabindex (only the checked star is tabbable), ArrowRight/Left
  (and Up/Down) move and check the next star, Home/End jump to first/last, Space/Enter
  confirm. Verified in the browser: pressing ArrowRight twice moved the checked star
  from "1 star" to "3 stars".
- `client/components/dashboard/dashboard-mobile-nav.tsx`: exact-match active state (no
  longer every `/dashboard/*` page marks "Overview" active), added the Inbox tab,
  safe-area bottom padding, and `aria-current="page"` on the active tab.
- Cookie/install overlays: the fixed cookie banner no longer covers product flows.
  It is suppressed on guest routes (`/r/*`, `/w/*`, `/c/*`) and on auth/product routes
  (`/login`, `/signup`, `/onboarding`, `/dashboard`, `/payment`) because those pages set
  no optional cookies; marketing pages keep it.
- Onboarding wizard: focus moves to the step container on step change, an `aria-live`
  polite region announces "Step x of y: <step>", the Continue buttons are no longer
  disabled by silent validation (missing input produces an explanatory toast), Back is
  hidden after the business is created (no duplicate create), and the create flow
  validates name/industry/link with explicit messages.
- Feedback flow: progress helper text bumped from 10px to 11px (16 occurrences in
  `feedback-flow.tsx`); the review step gained the "prefer private" action; the
  `private` step is part of the step type and can be revisited from the review step.
- Insights page: "Export Report" (window.print) replaced with a real CSV export of the
  selected period (summary, metrics, trend rows).
- Pricing cards: per-location unit price is shown ("₹X per location / month"), card
  badges bumped from 10px to 11px, currency/billing-cycle toggles expose `aria-pressed`.
- `client/app/r/[slug]/page.tsx`: removed `overflow-hidden` from the guest flow `<main>`
  (was clipping the flow at small viewports).
- `client/next.config.mjs`: `typescript.ignoreBuildErrors: true` removed — the build now
  fails on type errors. `npx tsc --noEmit` is clean in both `client/` and `server/`.

## 3. Known remaining items (not fixed in this pass)

- **Plan enforcement is still not implemented.** The pricing table and plan features
  still describe more than the backend enforces (no `requirePlan` gating on AI
  drafting, insights, GBP sync, tasks, SMS/email request endpoints; `teamSeats` and
  `trialEnd` remain dead schema). This is a product decision: either implement gating
  or relabel the feature matrix as "always included". Changing it now would break
  existing subscriptions, so it is deliberately not done in this pass.
- Many `text-[10px]`/`text-[11px]` classes remain in deep WhatsApp/v2 admin surfaces
  (the feedback-flow bump was applied; the rest need a follow-up sweep if WCAG 1.4.3
  compliance is a goal).
- The guest flow's auto-redirect popup still auto-advances to the done step after the
  countdown; the popup is not dismissible (by design).
- Production still needs: Render env vars for Brevo, WABA `131042` fix, key rotation,
  and the GBP prerequisites.

## 4. Verification evidence (browser + API)

- `npx tsc --noEmit` (client, server): clean.
- `npm run build` (client): success (with type checking now enabled).
- `npm test` (server): 44 + 17 assertions, all passing.
- API smoke (signup → me → plans → create business → public payload → private feedback
  submit → public feedback submit → owner inbox → stats/trend/reputation → subscription):
  all pass except the two smoke-script assertions that expected the submit response to
  contain `status`/`privateNote`; the server returns `{ feedback: { id } }` on submit,
  and the data is verified through the owner inbox (private note present).
- Plans catalog after the fix: `free, starter, growth, pro, starter-yearly, growth-yearly, pro-yearly` (lite/lite-yearly removed).
- Browser (Edge via Playwright, http://localhost:3000 + API :4000):
  - `/pricing`: Starter visible, "Lite" absent, "per location / month" present,
    CTA links carry `?plan=<slug>` (`/signup?plan=starter-usd`, `?plan=pro-usd`,
    `?plan=restaurant-group-usd`), INR hides the USD-only Restaurant Group.
  - `/signup?plan=pro` stores `beyondvyu_pending_plan = "pro"`.
  - Login → onboarding (manual Google URL, Restaurant type) → "Create business" →
    "Your review page is live" with review link `http://localhost:3000/r/<slug>` and a
    rendered QR image (`img[alt*="QR code"]`).
  - Guest `/r/<slug>`: cookie banner absent; star radiogroup present
    (`role="radiogroup"` with `aria-label="Rate your visit"`, radios with
    `aria-checked`); ArrowRight x2 moved the checked star to "3 stars"; rating 3 →
    language step → MCQ (one option selected) → review step; the private option link
    present; private submission → "Thank you"; Back returned to the review step.
- Known environment issue (not caused by these changes): `/login` and `/signup`
  returned 404 from the dev server during the last verification round, although the
  Playwright login flow worked earlier in the same session; the same routes render in
  the production build output.

## 4.1 Follow-up fix: onboarding success step bounced back to setup

**Symptom (reported):** after "Create business" the owner reached the success step
("Your review page is live", with the QR and "Open guest page" / "Get printable QR").
Clicking "Get printable QR" did not complete the flow: the owner was shown the
onboarding setup again, and re-entering the same details produced
"You already have this business - You already have "X" with the same Google Place ID."

**Cause:** the wizard created the business in the database but did not refresh the
shared business context. `BusinessGuard` (`client/components/dashboard/business-guard.tsx`)
redirects any dashboard route to `/onboarding` while the context still reports no
businesses, so the link to `/dashboard/qr` bounced back. Re-filling the form then hit
the (correct) duplicate guard.

**Fix:**
- `client/components/onboarding/onboarding-wizard.tsx`: `createBusiness()` now calls
  `refreshBusinesses()` after creation, so dashboard routes see the new business.
- `client/app/onboarding/page.tsx`: the "already has a business" redirect now uses a
  snapshot taken when loading finishes, so a business created inside the wizard does not
  redirect the owner away from the success step.
- The plan-limit screen is skipped while the success step is active (the free plan
  allows one business, and the refreshed list would otherwise replace the success step).
- Duplicate warning UX: when the listing belongs to the owner, the primary action is
  now "Open this business" (goes to the dashboard) instead of a Create button that can
  only fail; "Use a different Google listing" clears the selection and returns to the
  Google-listing step; the ambiguous "Dismiss" was removed.

**Verified (Playwright, Edge, local stack):** after creating a business, clicking
"Get printable QR" lands on `/dashboard/qr` with the business's QR generator (no
"No businesses found"), "Go to dashboard" reaches `/dashboard`, "Open guest page"
opens `/r/<slug>?demo=false`, revisiting `/onboarding` redirects to `/dashboard`
instead of re-prompting, and the dashboard lists the new business. `tsc --noEmit`
clean and `next build` succeeds.

## 4.2 Follow-up pass: review-step length, billing cards, settings sync

### Review step "More detail" (guest flow)
- **Symptom:** tapping "More detail" sometimes changed only the highlighted button,
  leaving the draft unchanged; after any edit it never re-drafted, with no feedback.
- **Cause:** `chooseLength` skipped regeneration whenever `userEditedRef` was set, and
  concurrent draft requests were not sequenced, so a stale response could win.
- **Fix:** requests are sequence-guarded; a length change regenerates the draft, keeps
  the previous text in the existing Undo control, and shows a spinner/busy state. If the
  customer edited the draft, an explicit inline choice ("Replace your edits with a more
  detailed draft?" / Replace / Keep my edits) is shown instead of silently doing
  nothing or silently overwriting. If no more detail can be produced, an inline message
  says so instead of a no-op.
- **Guidance applied:** never overwrite user-edited content without confirmation, treat
  regeneration as a new version with a restore path, and expose regenerating state
  (Regenerate/retry pattern, https://uxpatternsguide.com/patterns/regenerate-retry).
- **Verified:** More detail changed the text and the request went to the API; after
  editing, the confirmation appeared and the edits were kept; a 429 during Replace kept
  the customer's text (no data loss).

### Sidebar / WhatsApp page
- Removed the "Core" badge next to "WhatsApp workspace" in the dashboard sidebar.
- The WhatsApp connect card used a 💬 emoji; it now uses the shared `WhatsAppIcon`.

### Billing plan cards
- Plan cards are equal-height grid items, but their content did not grow, so each
  footer button sat at a different height with dead space below. `CardContent` now
  grows (`flex-1`), the credit/location tiles stack on narrow cards, and the row of
  plan buttons now shares one bottom line (measured in the browser: all three in a
  row at the same pixel). The subscribe spinner only shows on the card being charged.

### Settings page sync audit
| Control | Before | After |
|---|---|---|
| Email/SMS template | saved, but clearing the field did not clear it; no preview, no placeholder help, no save of its own | dedicated Save, placeholder insert chips, live preview, missing `{{review_url}}` warning, "use default", clearing now works |
| Private feedback routing | dead input (defaultValue only, never saved); notifications always went to the account email | wired to `Business.notificationEmail` (new migration) and used by feedback notifications; falls back to the account email; card says notes also stay in the Inbox |
| WhatsApp Reputation Pulse | owner phone was stored as `***`, so it never came back after reload; the card read like a subscription that already sends a digest | renamed "Owner report by WhatsApp" and states it is for the owner, never customers; a checked readiness list (number connected / template approved) replaces the vague "Preview mode" paragraph; "Report period" (7/30 days) drives the preview; separate Preview / Send / Email actions, each with the validation and failure reason they actually have; opt-out line; phone reloads. No automatic schedule is claimed because none exists |
| Google Reviews integration | status errors were swallowed | an explicit error is shown |

Verification: `tsc --noEmit` clean (client + server), `npm test` exit 0 (44+17 and the
other suites), `next build` succeeds, and a Playwright run confirmed: sidebar has no
"Core", WhatsApp page has no 💬, template preview substitutes values, chip inserts,
template persists and clears, routing email persists, report phone persists, and plan
buttons align per row.

## 5. Source ledger

Legal, market and standards citations for the research that drove these decisions are in
`docs/GTM-MARKET-UX-VERIFIED-2026-12-12.md` (WCAG 2.2 AA criteria, WAI-ARIA radio group
pattern, Google Maps UGC policy, FTC 16 CFR 465, GOV.UK validation/disabled-button
guidance).
