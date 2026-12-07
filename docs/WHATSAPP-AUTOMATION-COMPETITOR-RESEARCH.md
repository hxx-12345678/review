# WhatsApp Automation: Competitor Feature Audit and Gap Fixes

_Research date: 6 December 2026. Competitor prices and feature lists were read from the vendors' public pages on that date. Prices change; verify before quoting. This document is an internal product decision record, not a customer promise._

## 0. Why this audit exists

The goal is not to copy the biggest WhatsApp suite. The goal is to make the
small set of jobs an SMB owner actually needs work reliably, and to stop
building features that add support cost, policy risk, or UI complexity without
proven demand.

This audit answers three questions:

1. What do the top WhatsApp automation vendors actually sell?
2. Which of those features are table stakes for our reputation + WhatsApp use
   case, and which are unnecessary now?
3. What did we fix in our own product after comparing the two?

The companion documents are:

- [`WHATSAPP-AUTOMATION.md`](./WHATSAPP-AUTOMATION.md) — architecture, policy,
  and setup.
- [`WHATSAPP-P0-P1-VERIFICATION.md`](./WHATSAPP-P0-P1-VERIFICATION.md) —
  delivery-proof checks and current blockers.
- [`P2-P3-PRODUCT-AND-PRICING-RESEARCH.md`](./P2-P3-PRODUCT-AND-PRICING-RESEARCH.md)
  — integration-triggered automation and AI pricing research.

## 1. What the market sells

The five vendors below are not identical. They are useful because they show the
same pattern: the mature products are broad suites with per-seat, per-AI-credit,
or per-message commercial layers. Our differentiator is the opposite — a small,
task-oriented workflow on the business's own WABA, with Meta fees passed through
and no AI-credit meter.

| Vendor | Publicly visible core | Observed commercial signal | What it means for us |
| --- | --- | --- | --- |
| **Wati** | Team inbox, broadcasts, no-code chatbot, catalog, flows, calling, groups, integrations, AI | Growth / Pro / Business tiers; message and AI usage charged separately | Broad suite and metered automation. Do not chase feature parity. |
| **AiSensy** | WhatsApp API, broadcasts, chatbot builder, AI suite, payments, forms, ads, blue tick | Chatbot builder and AI agent sold as separate add-ons | Add-on sprawl. Our included, simple automation is easier to buy. |
| **Gallabox** | WhatsApp + Instagram + web inbox, AI agents, chatbot flows, broadcasts, sequences, forms, catalog, payments | Basic / Essential / Advanced tiers with AI credits and per-user add-ons | AI credits and multi-channel breadth are expensive to support. Avoid for now. |
| **DoubleTick** | Team inbox, broadcasts, bulk import, segments, tags, quick replies, template analytics, Excel import/export, bot studio, AI agents | Starter and Pro + AI tiers; seats and AI credits bundled | The core table stakes are visible here: import, segments, tags, quick replies, delivery/read analytics. |
| **Respond.io** | Shared WhatsApp inbox, workflows, assignments, CRM sync, messaging-limit visibility, no Meta markup | Per-seat SaaS | Messaging-limit visibility and honest delivery data are table stakes, not nice-to-have. |

### 1.1 The table stakes we should keep

- One business-owned WhatsApp number and WABA.
- Explicit opt-in, separate marketing consent, and a working STOP/START path.
- Approved templates, category-aware sending, and variable/media validation.
- Broadcasts to consented segments, with tags and a pre-send cost estimate.
- A shared inbox with quick replies for human replies inside the 24-hour window.
- Delivery, read, failure, and unique-reply analytics.
- Retry only transient failures; stop on consent, template, recipient, or
  payment failures.
- Visible Meta messaging limit and honest queue counts.

### 1.2 The breadth we should not build yet

| Feature | Why not now |
| --- | --- |
| AI agents and general chatbots | High support and evaluation cost; Meta's AI-provider terms need legal review; buyers have not asked for it in our segment. |
| Omnichannel inbox (Instagram, web chat, voice) | Each channel adds policy, media, and support surface. Our job is reputation + WhatsApp. |
| Catalog, WhatsApp Payments, Forms, Flows | Commerce and form builders are separate products. We have no order/payment triggers yet. |
| Calling and groups | Different operational model and permissions. No validated demand. |
| Multi-agent routing and custom roles | We do not have a permission model. Selling roles without enforcement would be misleading. |
| Complex visual workflow builders | Our two real triggers (`FEEDBACK_RECEIVED`, `OPT_IN_RECEIVED`) do not justify a canvas. |
| Carousel sending | Marketing-only, 2–10 cards, and every card needs its own media ID. Per-card media UI is not built. |
| Dynamic per-customer PDFs | Needs durable storage, order/EHR integration, and media-ID lifecycle handling. |
| CTWA ads, CAPI, lead ads | Acquisition tooling, not retention/reputation automation. |
| White-label / agency console | No permission or tenancy model for it yet. |

## 2. Meta rules that decide whether automation is correct

These are the rules the code must respect. They are not marketing preferences.

- **Opt-in.** The business must have permission to message the number. Marketing
  consent is separate from service/utility consent. Opt-out must be honoured.
- **24-hour customer service window.** Free-form replies are allowed only while
  the window is open. Outside it, only approved templates can be sent.
- **Template categories.** Marketing, Utility, Authentication, and Service have
  different rules and prices. Only approved templates can be sent.
- **Per-delivered-message pricing.** Meta charges delivered messages, not
  queued sends. The first 1,000 service messages per month per number are free;
  utility messages inside the 24-hour window became chargeable on 1 October
  2026.
- **Messaging limits.** The limit is the number of unique recipients a business
  portfolio can receive messages outside the customer service window in a
  moving 24-hour period. It starts at 250 and scales. The old
  `messaging_limit_tier` field is deprecated; use
  `whatsapp_business_manager_messaging_limit` (`TIER_250`, `TIER_1K`, etc.).
- **Delivery truth.** A message is `SENT` when Meta accepts it, `DELIVERED` when
  it reaches the device, and `READ` only after delivery. `DELIVERED` can be
  skipped when both events arrive together. Never call a queued message
  delivered.
- **Template status.** `APPROVED` is sendable. `REJECTED`, `PAUSED`, `DISABLED`,
  `IN_APPEAL`, `ARCHIVED`, `DELETED`, and `PENDING_DELETION` are not.
  `FLAGGED` and `LOCKED` remain sendable but need attention. `REINSTATED` and
  `UNARCHIVED` restore sendability.
- **Media lifetime.** Uploaded media IDs expire after 30 days; inbound webhook
  media IDs after 7 days; media URLs after 5 minutes.
- **Embedded Signup.** v2 and v3 were deprecated on 15 October 2026. v4 uses the
  `extras` object and sends session information for every flow. Coexistence uses
  `featureType: "whatsapp_business_app_onboarding"`.

## 3. Gap analysis: what was wrong, and what changed

The audit found eight correctness gaps that could make a working-looking
automation fail, mislead the owner, or send to the wrong person. They are fixed
in the current working tree.

| Gap | Risk before the fix | Fix |
| --- | --- | --- |
| Campaign estimate counted every eligible contact, but creation queued at most 200 | Owner saw "500 recipients" and believed 500 were queued | Estimate and create now return `requestedRecipients`, `queued`, `capped`, `capReason`, and a warning. The UI shows the exact queue count and the Meta limit. |
| Meta messaging limit was stored but never synced | Owner could not see why sends were failing, and campaigns could exceed the limit | Connect/sync now read `whatsapp_business_manager_messaging_limit`; the header shows the limit; campaign capacity subtracts unique recipients already sent or already queued for the next 24 hours. |
| A capped campaign always picked the same oldest contacts | A large audience would keep receiving repeats while later contacts never received anything | Campaign selection orders by `lastOutboundAt` ascending with never-messaged contacts first, then by `createdAt`. |
| Multi-tag filtering disagreed between UI and server | The composer showed customers with all selected tags, but the server queued customers with any tag, so a broadcast could reach a wider audience than shown | Both sides now use `hasEvery`; the composer states that every selected tag is required. |
| A worker crash could leave an automation `PROCESSING` forever | Message never sent, never retried, and never shown as failed | Stale rows are recovered: accepted sends become `SENT`; uncertain sends become `FAILED` with `SEND_STATE_UNKNOWN` so a human can check before retrying; unsent rows become `RETRYING`. |
| Template status webhooks stored raw events such as `REINSTATED` | A sendable template stayed blocked because the code only accepted `APPROVED` | Events are mapped to canonical sendable/non-sendable statuses. |
| `STOP.` and `opt-out` did not match the keyword list | A customer could fail to opt out, creating a compliance risk | Keywords are normalized for punctuation, spacing, and hyphens. Marketing-only stops are handled separately. |
| A customer who sent `START` did not trigger the opt-in automation | The welcome/utility automation silently never ran | `START` now triggers `OPT_IN_RECEIVED` once per contact. It does not clear an earlier marketing opt-out. |
| STOP/START messages counted as campaign "responses" | Response rates were inflated by consent controls | Consent-control messages are excluded from the response metric. |
| Embedded Signup still sent `sessionInfoVersion: "3"` | The deprecated v2/v3 path could break new connections | The client uses v4 `extras`, sends no `sessionInfoVersion`, and enables coexistence with `featureType`. |

### 3.1 What the owner sees now

- The WhatsApp header shows the Meta 24-hour unique-customer limit when Meta
  returns it.
- The send composer shows "X of Y eligible customers will be queued" when a
  batch is capped, plus the estimated cost for the messages that will actually
  be queued.
- Capped campaigns prefer customers who have never been messaged, then the
  least-recently-messaged, so repeated batches reach the whole audience.
- The success toast reports the queued count, not the eligible count.
- A capped campaign says why: Meta's 24-hour limit or the per-batch cap.
- A stale worker failure says the send state is unknown and asks the owner to
  check Message Activity before retrying.
- `STOP.`, `STOP!`, `opt-out`, `START.`, and `opt-in` behave like their plain
  forms.

## 4. What remains deliberately gated

These are not hidden bugs. They are product boundaries:

- **No appointment, order, or payment triggers.** The only automation triggers
  are `FEEDBACK_RECEIVED` and `OPT_IN_RECEIVED`. Do not demo or sell the others
  until the events exist.
- **No team roles or multi-agent routing.** The `teamSeats` billing field is not
  a permission system.
- **No Google review posts.** We can show review taps and GBP-synced reviews,
  not claim that a review was posted.
- **No delivery claim without a Meta `DELIVERED` or `READ` webhook.** `SENT` is
  not delivery.
- **No Meta fee markup or message-credit resale.** The business pays Meta
  directly.
- **No carousel campaigns or dynamic per-customer PDFs.** Both need media work
  that is not built.
- **No AI auto-reply.** Agent-assist drafts with human approval are the next
  safe step, and only after policy review.

## 5. Verification performed

All of the following passed on 6 December 2026:

```bash
cd server && npx tsc --noEmit
cd client && npx tsc --noEmit
cd client && npm run build          # 48 routes
cd server && npm test
```

The WhatsApp unit suite now covers:

- keyword normalization and STOP/START/marketing-stop separation;
- consent-control messages being excluded from responses;
- `TIER_250`, `TIER_1K`, `TIER_10K`, `TIER_100K`, and `TIER_UNLIMITED` parsing;
- template status mapping for `REINSTATED`, `UNARCHIVED`, `FLAGGED`, `LOCKED`,
  `PAUSED`, `DISABLED`, `ARCHIVED`, `DELETED`, and `IN_APPEAL`;
- the existing retry/terminal classification and template-policy checks.

Manual smoke checks still needed before a sales demo:

1. Connect or sync a number and confirm the header shows the Meta limit.
2. Build a campaign larger than the remaining 24-hour capacity and confirm the
   estimate and toast show the capped count.
3. Send `STOP.` and `START.` from a test handset and confirm the contact status,
   consent event, and opt-in automation behaviour.
4. Force a template status webhook to `REINSTATED` and confirm it is sendable.
5. Send one approved Utility template and wait for `DELIVERED` or `READ` before
   claiming delivery.

## 6. Sources

Official Meta documentation:

- Pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/
- Messaging limits: https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits
- Template fundamentals: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
- Template categorization: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization
- Message status webhooks: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status
- Template status webhooks: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/message_template_status_update
- Media: https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media
- Carousel templates: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/media-card-carousel-templates
- Embedded Signup v4: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/version-4
- Embedded Signup implementation: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation
- Coexistence: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users

Competitor pages (public, observed 6 December 2026):

- Wati: https://www.wati.io/pricing/
- AiSensy: https://aisensy.com/pricing
- Gallabox: https://www.gallabox.com/pricing
- DoubleTick: https://www.doubletick.io/pricing
- Respond.io: https://respond.io/whatsapp
