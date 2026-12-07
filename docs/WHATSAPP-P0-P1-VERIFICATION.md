# WhatsApp P0 / P1 Verification

**Date:** 2026-12-07
**Scope:** WhatsApp automation workspace, consent, delivery proof, and P1 analytics.
**Rule:** A capability is listed as verified only when the code path exists and the
checks below passed. Delivery is not claimed until Meta's webhook reports
`DELIVERED` or `READ`.

## Verification run

| Check | Command | Result |
| --- | --- | --- |
| Client typecheck | `cd client && npx tsc --noEmit` | Passed |
| Client production build | `cd client && npm run build` | Passed, 48 routes generated |
| Server typecheck | `cd server && npx tsc --noEmit` | Passed |
| Server test suite | `cd server && npm test` | Passed |
| WhatsApp unit tests | `cd server && npx tsx src/features/whatsapp/whatsapp.test.ts` | Passed, including keyword, consent-control, messaging-limit, and template-status mapping tests |
| Local migrations | `cd server && npx prisma migrate deploy` | Applied 3 pending additive migrations |
| Diff hygiene | `git diff --check` | Passed (line-ending warnings only) |

The local database now includes:

- `20261118000000_meta_data_deletion`
- `20261203000000_whatsapp_automation_media`
- `20261205000000_whatsapp_p1_analytics_and_retries`

The production health check passed on 7 December 2026. The repository's
`render:start` script is `npx prisma migrate deploy && node dist/index.js`.
Confirm the Render service is configured to use that start command; if it runs
`npm start` directly, apply the migrations manually before relying on the new
endpoints. An authenticated smoke test of the new WhatsApp endpoints has **not**
been run yet; do that before a sales demo.

## P0 status

| Requirement | Status | Evidence / limitation |
| --- | --- | --- |
| Readiness checklist visible | Implemented | Header renders seven readiness items from real connection, template, contact, billing, and webhook state. Collapses when all are true. |
| Error recovery visible | Implemented | `131042` payment failures set `connection.lastError`; the header and next-step banner explain how to fix billing and where to verify delivery. |
| Do not promise appointment/order/payment automation | Implemented | Template library and automations manager state that only `FEEDBACK_RECEIVED` and `OPT_IN_RECEIVED` start rules. Appointment/order/payment templates must be sent manually or through a future integration. |
| One approved Utility template reaches `DELIVERED` / `READ` | **Blocked externally** | WABA `4276029909196375` returns Meta error `131042` (payment/eligibility). No `DELIVERED` or `READ` proof exists yet. This cannot be fixed in code. |

### What must happen outside the codebase

1. In Meta Billing for the business's own WABA, add or top up the payment method.
2. Confirm the WABA is eligible to send.
3. Send one approved Utility template (for example `feedback_invite_simple`) to a
   consented test number.
4. Wait for the status webhook to store `DELIVERED` or `READ`.
5. Record the message ID, timestamp, and webhook status in this document.

Until step 5 is complete, the UI must continue to say "No Meta-confirmed delivery
yet". Do not change that copy to "delivered" based on an accepted API request.

## P1 status

| P1 requirement | Status | Where |
| --- | --- | --- |
| Template library by use case and category | Implemented | `whatsapp-template-library.tsx` use-case filter, category filter, and trigger disclosure. |
| Campaign cost estimate before send | Implemented | `/campaigns/estimate`, send composer estimate panel, per-delivered-message rates by business country. |
| Delivery/read/response analytics per campaign and automation | Implemented | `/analytics/:businessId`, `whatsapp-analytics.tsx`, attribution by `campaignBatchId` and `automationRuleId`. |
| Retry policy with terminal failure states | Implemented | `classifyWhatsAppSendError`, `retryDelayMs`, `processDueWhatsAppAutomations`, `/automations/:id/retry`, queue UI. |
| Contact tags and consented segments | Implemented | `WhatsAppContact.tags`, tag editor, tag filter, campaign tag filter, estimate by tag. |
| Manual reply snippets in inbox | Implemented | `WhatsAppReplySnippet`, CRUD routes, inbox snippet picker and "save current reply". |

### December 6–7 correctness pass

A competitor and Meta-rule audit found ten gaps that could make a
working-looking automation fail or mislead the owner. They are committed
through `a6eeed2`; the full analysis is in
[`WHATSAPP-AUTOMATION-COMPETITOR-RESEARCH.md`](./WHATSAPP-AUTOMATION-COMPETITOR-RESEARCH.md).

| Fix | Evidence |
| --- | --- |
| Campaign queue count matches the estimate | `createWhatsAppCampaign` and `estimateWhatsAppCampaign` return `requestedRecipients`, `queued`, `capped`, `capReason`, and a warning; the composer shows the queued count and the toast no longer claims every eligible contact was queued. |
| Meta messaging limit is visible and respected | Connect/sync read `whatsapp_business_manager_messaging_limit`; `getCampaignQueueCapacity` subtracts unique recipients already sent or already queued for the next 24 hours; the header shows the limit. |
| Capped campaigns rotate fairly | Selection orders by `lastOutboundAt` ascending with never-messaged contacts first, so a capped batch does not keep re-messaging the same oldest contacts. |
| Tag filters match the audience shown | The composer required every selected tag while the server matched any tag. Both now use `hasEvery`, and the composer says every selected tag is required. |
| Stale `PROCESSING` rows recover | `recoverStaleProcessingAutomations` marks accepted sends `SENT`, uncertain sends `FAILED` with `SEND_STATE_UNKNOWN`, and unsent rows `RETRYING`. |
| Template status webhooks map to sendable statuses | `canonicalTemplateStatus` maps `REINSTATED`/`UNARCHIVED`/`FLAGGED`/`LOCKED` to `APPROVED`, and `PAUSED`/`DISABLED`/`IN_APPEAL`/`ARCHIVED`/`DELETED` to non-sendable statuses. |
| `STOP.` and `opt-out` work | Keywords are normalized for punctuation, spacing, and hyphens; marketing-only stops are separate. |
| `START` runs the opt-in automation | The inbound webhook triggers `OPT_IN_RECEIVED` once per contact and does not clear a marketing opt-out. |
| Consent controls do not inflate responses | STOP/START/marketing-stop messages are excluded from the response metric. |
| Embedded Signup uses v4 | The client sends `extras: { setup: {}, featureType }`, no `sessionInfoVersion`; coexistence uses the configured feature type. |

### Honest definitions

- **Delivered** means Meta's webhook reported `DELIVERED` or `READ`. `SENT` is not
  delivered.
- **Read** means Meta's webhook reported `READ`.
- **Response** means a unique recipient sent an inbound WhatsApp message within
  7 days of the first attributed send. It is not a Google review, order,
  appointment, or revenue.
- **Campaign results** group messages by campaign batch ID. **Automation results**
  group by automation rule ID. Manual one-off sends are not included in those
  groups.
- **Estimated Meta charge** is a planning estimate using the published rate for
  the business's country. Meta charges by recipient country, so international
  recipients, taxes, volume tiers, free entry points, and settlement can differ;
  Meta Billing Hub is the source of truth, not BEYONDVYU.

## Consent and compliance checks

- WhatsApp consent and marketing consent are separate checkboxes.
- Marketing consent defaults to off.
- Bulk import requires an explicit consent confirmation and warns against
  purchased or marketplace lists.
- Manual marketing sends require a separate marketing-consent checkbox.
- Tags only narrow an already-consented audience; they never grant consent.
- BEYONDVYU does not sell WhatsApp credits, bundle Meta fees, or mark up Meta fees.

## Known blockers that are not P1 code defects

- Meta `131042` payment/eligibility on WABA `4276029909196375`.
- Business Verification is `not_verified`.
- Exposed production DB password and `TOKEN_ENCRYPTION_KEY` still need rotation.
- The posted test-account password still needs to be changed.
- Production database region is Ohio, not India; the region guard is not
  fail-closed.
- Production deployment of this work has not been verified.
- Privacy professional review has not been obtained.
- Team roles/permissions, direct booking/POS/e-commerce connectors, carousel
  sending, and auto-send AI replies are not implemented.

## Safe next actions

1. Rotate the exposed database password and `TOKEN_ENCRYPTION_KEY`.
2. Change the test-account password.
3. Top up Meta Billing and prove one `DELIVERED` / `READ` message.
4. Apply the three migrations to production, deploy, and run a post-deploy smoke
   test of overview, contacts, estimate, analytics, retry, and reply snippets.
5. Confirm the header shows the Meta messaging limit after Sync Status.
6. Build a campaign larger than the remaining 24-hour capacity and confirm the
   estimate and toast show the capped count and the reason.
7. Send `STOP.` and `START.` from a test handset; confirm the contact status,
   consent event, and opt-in automation behaviour.
8. Run the 19 journeys in `docs/SALES-DEMO-VERIFICATION.md` before any sales demo.
