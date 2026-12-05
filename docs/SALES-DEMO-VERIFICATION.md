# Sales Demo Verification Gate

**Rule:** do not run a live sales demo, and do not record the Meta App Review video, until every journey below passes with a real business, a real phone, and production-like data. A feature existing in code is not a pass.

Status values:

- **PASS** — verified end to end in this environment.
- **PARTIAL** — the core path exists, but a required UX, claim, or edge case is missing.
- **NOT VERIFIED** — implemented but not exercised with real data in this session.
- **BLOCKED** — an external dependency prevents verification.
- **NOT IMPLEMENTED** — the product must not claim it.

_Last reviewed: 5 December 2026._

| # | Journey | What must happen | Status | Evidence / blocker |
| --- | --- | --- | --- | --- |
| 1 | Registration | New account signs up, verifies email, logs in, and cannot reuse the posted test-account password. | PARTIAL | Auth flow exists. The posted `cptjacksprw@gmail.com` password still needs rotation. |
| 2 | Business creation | Owner creates a business, location, industry, and timezone without a duplicate-place error. | PASS | Onboarding and business creation were exercised earlier. Re-check on production after deploy. |
| 3 | Google review link | Owner finds a place or adds a review URL. Copy must say "review link added," not "Google listing connected." | PARTIAL | Copy is fixed. GBP OAuth sync is separate and has no visible connect action in the sync manager. |
| 4 | QR generation and scan | QR downloads, scans on a phone, opens the correct business journey, and records a touchpoint. | PASS | QR route and scan flow exist. Re-scan on both iOS and Android before demo. |
| 5 | Language journeys | At least English, Spanish (US), Hindi, and one additional Indian language complete the full feedback and review path. | PARTIAL | Language selector and drafts exist. Native-language UI strings and keyword coverage vary; test each language shown in the demo. |
| 6 | Feedback submission | Rating, comments, voice input, and optional name submit; feedback appears in the inbox with the correct business. | PASS | Feedback flow and inbox exist. Verify voice permissions on the demo device. |
| 7 | Customer-owned review creation | Customer sees AI-assisted talking points, edits them, and owns the final text. No review is posted by BEYONDVYU. | PASS | The flow builds talking points; the customer copies/edits and posts on Google. |
| 8 | Google redirection | Every rating receives the same direct Google review path. No gating or selective routing. | PASS | Same review URL is returned for every rating. |
| 9 | Review tracking | The app records a review tap and, separately, GBP-synced posted reviews. Do not call a tap a posted review. | PARTIAL | Taps are tracked. Posted-review attribution requires GBP sync and is not a tap. |
| 10 | AI insight accuracy | Themes, complaints, and summaries match the underlying feedback without invented names, counts, or competitors. | NOT VERIFIED | Run a fixed 30-feedback test set and compare output to source records. |
| 11 | Review reply | Owner can draft/edit a reply and, when GBP is connected, publish it through the Google API. | PARTIAL | Reply drafting exists. Publishing depends on a working GBP OAuth connection and quota. |
| 12 | Complaint follow-up | Negative feedback can create a task with an owner, due date, resolution note, and recurrence link. | PASS | Task and resolution workflow exist. Verify the task is linked to the original feedback. |
| 13 | Task / SLA | Overdue tasks are visible and the claimed follow-up target is enforced or clearly labeled as a target, not an automatic alert. | PARTIAL | Due dates and targets exist. Do not claim automatic SLA escalation unless it is configured and tested. |
| 14 | Multi-location | Owner switches locations, sees location-specific feedback, and plan limits match the server. | PARTIAL | The plan field `businessLimit` gates locations. Confirm the test account is on the intended plan and that every location has data. |
| 15 | Team permissions | Invited user can access only the permitted locations/actions. | NOT IMPLEMENTED | Only `teamSeats` billing metadata exists. Do not demo roles, invitations, or restricted access. |
| 16 | Billing | Plan displays correctly, checkout succeeds in the account's currency, invoices render, and cancellation works. | PARTIAL | Razorpay flow exists. U.S. sales tax handling is not implemented; USD credit top-ups are not available in-app. |
| 17 | Cancellation and data deletion | Cancellation is confirmed, data deletion request is recorded, and the deletion status page works. | PARTIAL | Cancellation and data-deletion pages exist. Verify a real request end to end and confirm retention wording. |
| 18 | WhatsApp connection | Owner completes Meta Embedded Signup, registers the number, and sees a connected WABA. | BLOCKED | WABA `4276029909196375` returns Meta `131042` (billing/eligibility). |
| 19 | WhatsApp messaging | An approved Utility template is sent, the webhook shows `DELIVERED`/`READ`, and the inbox shows the reply. | BLOCKED | No production `DELIVERED`/`READ` proof yet. Do not claim delivery without the webhook. |

## Demo script guardrails

- Do not show appointment, order, payment, shipping, or EHR automation as live. The only wired triggers are `FEEDBACK_RECEIVED` and `OPT_IN_RECEIVED`.
- Do not show an AI chatbot or autonomous WhatsApp reply. Replies are manual in the inbox.
- Do not show carousel sending or in-app image/PDF template creation.
- Do not say "Google posts." Say "Google review taps" unless the review came from GBP sync.
- Do not claim team roles, least-privilege access, or location-scoped permissions.
- Do not claim India data residency. Production is currently in Ohio, not India.
- Do not claim DPDP/legal compliance. Privacy review is still pending.
- Do not claim Meta delivery, read receipts, or App Review readiness until items 18 and 19 pass.

## Minimum evidence to collect before sign-off

For each PASS, keep a screenshot or screen recording plus the business ID, date, browser/device, and operator. For WhatsApp, keep the Meta message ID and the webhook status transition. For AI, keep the source feedback IDs and the generated output under review.
