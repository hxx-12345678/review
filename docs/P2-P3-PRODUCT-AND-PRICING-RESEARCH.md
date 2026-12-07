# P2/P3 WhatsApp Automation: Product, Cost, and Pricing Research

_Research date: 5 December 2026. Public prices, Meta rules, and AI list prices were checked on that date. This is a planning document, not a customer quote and not a claim that P2/P3 is shipped._

## 0. What this document answers

This document turns the earlier market research into an execution and pricing model for the next two stages of the WhatsApp surface:

- **P2 — integration-triggered automation.** Appointment, order, payment, feedback, complaint, win-back, lead, and support events can start a consented, template-based WhatsApp workflow, with conditions, delays, retries, delivery truth, and analytics.
- **P3 — AI and advanced operations.** Agent-assist, constrained auto-reply, intent classification, knowledge base, human handoff, omnichannel inbox, team roles, workflow branching, white-label/agency, and commerce/voice only where the buyer and platform eligibility justify them.

It answers four questions:

1. **What must P2 and P3 actually contain?** Section 8 gives the feature matrix and the explicit "do not build yet" list.
2. **What does it cost to build and run?** Sections 6 and 7 model infrastructure, payments, support, AI, and engineering effort.
3. **What should it sell for?** Section 9 gives price corridors, margin scenarios, break-even, and CAC/payback math.
4. **How do partners make money without marking up Meta?** Section 10 models agency, reseller, white-label, and referral economics.

The short answer:

- **P2 is the real product step.** It converts WhatsApp from "template campaigns plus a feedback follow-up" into a workflow layer that can compete for appointment, order, payment, and support jobs.
- **P3 should not be sold until P2 is operationally proven.** AI is cheap per token but expensive to make trustworthy; support, evaluation, consent, and escalation are the real costs.
- **Keep Meta fees pass-through.** At current rates, message fees are too small to be a meaningful margin source and too politically risky to mark up. The business owns the WABA and pays Meta.
- **A viable test corridor is $99–$149/month for P2 and $199–$299/month for P3**, with a $199–$499 integration setup fee and 20–30% recurring partner share. The current $29 entry price cannot fund normal paid acquisition and support.
- **Do not change public prices yet.** Run buyer interviews, five paid pilots, partner conversations, and a landing-page price test first.

## 1. Research method and confidence

### 1.1 Evidence grades

| Grade | What it means | Used for |
| --- | --- | --- |
| **A — official** | Meta, payment provider, cloud provider, or AI provider documentation | Meta rates, free tier, payment fees, infrastructure, token list prices |
| **B — public vendor page** | Competitor pricing/features published by the vendor | Competitor price anchors, packaging, feature expectations |
| **C — third-party report** | Analyst, blog, or directory reporting a vendor's unpublished price | Podium/Birdeye ranges, Meta Business Agent token estimates |
| **D — planning assumption** | Our model, clearly labelled, not a market fact | Build effort, support ratio, CAC, churn, FX, credit value |

### 1.2 Currency and date assumptions

- USD/INR planning rate: **₹86 = $1**. This is a model input, not a claim about the spot rate.
- Meta rates are shown in both USD and INR where the official sheet provides both.
- All competitor prices are public list prices on 5 December 2026 unless marked "third-party report".
- AI prices are list prices per 1 million tokens. Actual cost depends on prompt size, output length, retries, caching, and routing.
- Build cost uses **$3,000 per person-month** for an India-based blended team and **$8,000 per person-month** for a US/global contractor team. These are planning assumptions; validate with local hiring quotes.

### 1.3 What this research does not prove

- It does not prove willingness to pay. That requires 20–30 buyer interviews and paid pilots.
- It does not prove delivery on the current WABA. The current blocker is Meta error `131042` (business eligibility/payment), so `DELIVERED`/`READ` is not yet production-proven.
- It does not prove legal compliance. DPDP, international data transfer, and privacy claims need professional review.
- It does not prove that a given AI model will meet quality or latency requirements. That requires an evaluation set and production monitoring.

## 2. Market context: why P2 is the product step

### 2.1 The channel is mainstream; the workflow is the product

WhatsApp has more than 2 billion users, and Meta's own business platform is positioned for programmatic messaging at scale. That makes WhatsApp a credible product surface, but it does not make "send a WhatsApp message" a product. The value is completing a job:

- confirm or reschedule an appointment;
- tell a customer an order shipped or is delayed;
- collect a payment before due date;
- ask for feedback after a visit;
- recover a complaint before it becomes a public review;
- re-engage a consented customer;
- qualify a lead;
- hand a support conversation to a human.

Meta's published case studies are vendor-reported and should be treated as directional, not guaranteed: Vitaldent reported higher response and confirmation rates after moving appointment reminders from SMS to WhatsApp; Benefit Cosmetics reported more bookings and faster agent response; Banco Inter reported conversion lifts from WhatsApp OTP; MadeiraMadeira and Domino's Indonesia reported conversion/sales effects. The common pattern is workflow completion, not message volume.

### 2.2 The competitive set is already full automation

Public list prices checked on 5 December 2026:

| Platform | Public entry price | What the price generally includes | Relevance to BEYONDVYU |
| --- | --- | --- | --- |
| **WATI Growth** | **$59/mo billed annually** | 3 users, 15k broadcasts/month, 1,000 automation triggers/month, chatbots, drip campaigns, team inbox, AI credits | Strong horizontal SMB benchmark; AI and automation are already bundled at entry |
| **WATI Pro** | **$119/mo billed annually** | 5 users, unlimited broadcasts, 2,000 triggers, advanced AI, webhooks, integrations | The "real" automation tier is above $100 |
| **WATI Business** | **$279/mo billed annually** | Higher volume and advanced controls | Multi-team/agency zone |
| **AiSensy Basic** | **$45/mo billed monthly** | Broadcasting, campaigns, shared inbox, Shopify/WooCommerce, 1,000 free service messages | Aggressive low-end; message fees separate |
| **AiSensy Pro** | **$99/mo billed monthly** | Scheduler, click tracking, retries, 10 segments, carousels, APIs | P2-like features land around $99 |
| **AiSensy chatbot add-on** | **$80/mo for 5 bots** | Chatbot builder | Automation is monetised separately at the low end |
| **AiSensy AI agent add-on** | **$50/mo for 1,000 AI messages** | AI agent usage | AI is sold as a usage add-on, not unlimited |
| **Interakt Growth** | **$55/mo** | Shared inbox, bulk campaigns, greeting/OOO automations | Entry benchmark |
| **Interakt Advanced** | **$69/mo** | FAQ automations, linear chatbot flows, catalogs, payments, APIs | P2-like features under $100 in India-focused pricing |
| **Interakt AI agent add-on** | **$74.99/mo** | AI agent | AI is an add-on even at the low end |
| **Respond.io** | **$79/$159/$279 per month** | Omnichannel inbox, automation, AI, integrations by tier | Higher than WATI/AiSensy; AI is increasingly included |
| **Zoko** | **$49.99/$79.99/$139.99 per month** | Shopify WhatsApp, broadcasts, catalog, calling; **$0.015 per conversation** markup; AI add-on **$24.99 + $0.09/resolution** | Shows per-conversation markup and per-resolution AI pricing |
| **SleekFlow** | **$49/$109/$279 per month** | Omnichannel inbox, AI agents, broadcasts, automation, integrations | AI credits and advanced replies are metered |
| **Trengo** | **€119/€299/€499 per month** | Team inbox, channels, automation, reporting; conversation/year limits | Team-inbox-first pricing |
| **360dialog** | **€49/€99/€500 per number/month** | API access; Premium includes inbox/sendout/automation; Scale includes higher support/volume | BSP infrastructure benchmark; useful for white-label |
| **Twilio WhatsApp** | **$0.005 per message + Meta fees** | API access, no platform subscription | Pure pass-through/CPaaS model |
| **Gupshup** | **$0 platform fee; 1,000 AI messages free, then $0.012** | API, AI, message fees | Undercuts subscription models at the low end |

Sources are listed in Section 14. Some vendors do not publish all-in prices, and currency/billing cadence changes the comparison. Treat the table as an anchor, not an exact like-for-like quote.

### 2.3 What buyers compare

- A **reputation buyer** compares BEYONDVYU with NiceJob (**$95/$135/mo** public), Podium (third-party reports **$399/$599/mo**), Birdeye (third-party reports **~$299–$449/location/mo**), and local SEO/QR tools.
- A **WhatsApp automation buyer** compares BEYONDVYU with WATI, AiSensy, Interakt, Respond.io, Zoko, SleekFlow, Trengo, Twilio, and 360dialog.
- A **multi-location buyer** expects per-location pricing and a location comparison dashboard.
- An **agency/POS/booking partner** cares about recurring share, onboarding effort, support burden, and whether the product creates churn for them.

### 2.4 Positioning implication

BEYONDVYU should not position as:

- the cheapest QR/review tool;
- the platform with the most AI credits;
- the most languages;
- the highest review-request volume;
- a generic WhatsApp API.

It should position as:

> **A customer-experience system that collects honest feedback in the customer's language, closes the loop on complaints, and uses the business's own WhatsApp channel to complete the follow-up — with delivery truth and consent, not message volume.**

That position is defensible because it combines reputation, feedback, complaint resolution, and a workflow channel. It is also harder to copy than a template broadcaster.

## 3. Meta cost mechanics (official)

### 3.1 Billing rules

- Meta charges **per delivered message**, by category and recipient market. It does not charge for messages sent but not delivered.
- Messages from users to businesses are free.
- **Service messages:** first **1,000 delivered service messages per business phone number per month are free**; after that, the market's service/utility rate applies. Unused free messages do not roll over.
- **Utility messages inside an open 24-hour service window** became chargeable on **1 October 2026**.
- Non-template messages can only be sent inside the 24-hour customer service window. Outside it, only approved templates.
- Opt-in is required before business-initiated messaging. Marketing consent should be separate from service/utility consent.
- Template category must match content. Promotional content cannot be submitted as Utility.
- India accounts must migrate to INR billing by **31 December 2026** to avoid delivery disruption from 1 January 2027.

### 3.2 Rates

**Current rates, effective 1 October 2026 (official Meta sheet):**

| Market | Marketing | Utility | Authentication | Authentication-international | Service |
| --- | ---: | ---: | ---: | ---: | ---: |
| **India (USD)** | $0.0118 | $0.0014 | $0.0014 | $0.0304 | $0.0014 |
| **India (INR)** | ₹0.8631 | ₹0.115 | ₹0.115 | ₹2.4971 | ₹0.115 |
| **North America (USD)** | $0.025 | $0.0034 | $0.0034 | n/a | $0.0034 |

**Rates effective 1 January 2027 (official Meta sheet):**

| Market | Marketing | Utility | Authentication | Authentication-international | Service |
| --- | ---: | ---: | ---: | ---: | ---: |
| **India (USD)** | $0.009 | $0.0012 | $0.0012 | $0.026 | $0.0012 |
| **India (INR)** | ₹0.8631 | ₹0.115 | ₹0.115 | ₹2.4971 | ₹0.115 |
| **North America (USD)** | $0.025 | $0.0034 | $0.0034 | n/a | $0.0034 |

Notes:

- India's USD rates fall on 1 January 2027, but the INR rates are unchanged. The difference is an FX/rate-card effect; quote the customer in the currency they are billed in.
- North America rates are unchanged in the checked sheets.
- The official sheet also lists **Meta Business Agent at $2.00 USD per 1 million tokens**. This is a separate token-priced category, not the same as a service message. Confirm applicability in the Meta contract before using it in a quote.

### 3.3 What a normal SMB actually pays Meta

At 1,000 delivered messages/month. The utility column is charged utility traffic; service messages have a separate 1,000/month free allowance per number, so the first 1,000 service messages can be free. Utility messages sent inside an open service window are still chargeable.

| Volume | India utility | India marketing | North America utility | North America marketing |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 | ₹115 / ~$1.40 | ₹863 / ~$11.80 | $3.40 | $25.00 |
| 5,000 | ₹575 / ~$7.00 | ₹4,316 / ~$59.00 | $17.00 | $125.00 |
| 20,000 | ₹2,300 / ~$28.00 | ₹17,262 / ~$236.00 | $68.00 | $500.00 |

Implications:

- **Utility/service fees are small** relative to a $99–$299 subscription. They are not a margin engine.
- **Marketing fees are material** at volume, especially in North America. The business must see the estimate before a campaign.
- **Do not bundle or mark up Meta fees.** The business owns the WABA and pays Meta. BEYONDVYU should show an estimate and a link to Meta billing, not resell credits.
- **Do not absorb Meta fees.** Absorbing them creates a variable cost that grows with customer success and is impossible to forecast at $29/month.
- **Do not claim delivery** unless the webhook shows `DELIVERED` or `READ`.

### 3.4 Tech Provider and direct billing

Meta's Tech Provider route lets a provider onboard clients and provide WhatsApp messaging services independently, or work with a Solution Partner. The intended BEYONDVYU model is:

- the business owns its WABA and phone number;
- the business adds its own Meta payment method;
- Meta bills the business for delivered messages;
- BEYONDVYU charges for software, automation, onboarding, support, and AI usage — not for message volume.

This is a trust position and avoids BSP/reseller obligations. Confirm the exact billing arrangement in Meta's contracts and app review before launch. Do not describe BEYONDVYU as a BSP unless it actually is one.

## 4. AI cost model

### 4.1 Current list prices (per 1 million tokens)

Checked 5 December 2026. Model names and prices change; route dynamically and re-check before quoting.

| Provider / model | Input | Output | Notes |
| --- | ---: | ---: | --- |
| **Sarvam 105B** | ₹10 | ₹25 | India-first; introductory pricing; INR billing |
| **Gemma 4 (Sarvam)** | ₹35 | ₹90 | Higher-cost Indic option |
| **Gemini 3.1 Flash-Lite** | $0.25 | $1.50 | Cheap, fast; good for classification/drafts |
| **Gemini 3.5 Flash-Lite** | $0.30 | $2.50 | Slightly higher quality |
| **Gemini 3.8 Flash** | $1.50 | $7.50 | From 1 Jan 2027; promotional pricing through 31 Dec 2026 is lower |
| **GPT-6 Luna** | $0.05 | $0.25 | Cheapest OpenAI tier in the checked table |
| **GPT-6.1 Terra** | $0.50 | $2.50 | Mid-tier |
| **GPT-6.2 Sol** | $2.00 | $10.00 | Higher quality; use selectively |
| **Claude Haiku 5.5** | $0.10 | $0.50 | Cheap, fast; good for short drafts |
| **Claude Sonnet 5.5** | $2.00 | $10.00 | Higher quality; use for complex reasoning |
| **Meta Business Agent** | $2.00 / 1M tokens | — | Official rate card; separate category; third-party analyses estimate 20k–25k tokens per conversation (~$0.04–$0.05) |

### 4.2 Cost per action

Planning profiles (input/output tokens). These are estimates, not measured production averages. Add 20–30% for retries, routing, and prompt overhead.

| Action profile | Sarvam 105B | Gemini 3.1 Flash-Lite | GPT-6 Luna | Claude Haiku 5.5 | GPT-6.2 Sol / Claude Sonnet 5.5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Agent-assist draft** (2,500 in / 250 out) | ₹0.031 / ~$0.00036 | $0.0010 / ~₹0.086 | $0.00019 / ~₹0.016 | $0.00038 / ~₹0.032 | $0.0075 / ~₹0.65 |
| **Feedback insight** (6,000 / 500) | ₹0.073 / ~$0.00084 | $0.00225 / ~₹0.19 | $0.00042 / ~₹0.037 | $0.00085 / ~₹0.073 | $0.017 / ~₹1.46 |
| **Auto-reply with context** (8,000 / 400) | ₹0.090 / ~$0.00105 | $0.0026 / ~₹0.22 | $0.00050 / ~₹0.043 | $0.0010 / ~₹0.086 | $0.020 / ~₹1.72 |
| **AI visibility check** (10,000 / 800) | ₹0.120 / ~$0.0014 | $0.0037 / ~₹0.32 | $0.00070 / ~₹0.060 | $0.0014 / ~₹0.12 | $0.028 / ~₹2.41 |

Key finding: **inference is not the main cost driver at SMB volumes.** Even a relatively expensive model costs cents per action. The expensive parts are:

- support and onboarding;
- evaluation and quality assurance;
- consent, privacy, and retention work;
- payment fees and failed payments;
- sales/CAC;
- partner share;
- engineering maintenance;
- the cost of a wrong answer (refund, complaint, lost customer, policy violation).

### 4.3 Credit design

Current product credits: AI reply 1 credit, review insights 2, AI visibility 2 after the first free check. Plans include 300/1,500/5,000/15,000 credits.

Recommendation:

- Keep credits as a **fair-use and cost-allocation** mechanism, not as the main price.
- Publish the credit cost per action in the billing UI.
- Add per-account daily/monthly caps and a kill switch for auto-send.
- Route cheap classification to a low-cost model; use a higher-quality model only for customer-visible generation.
- Add a 20–30% buffer for retries/failover.
- Do not promise "unlimited AI." Do not let a $29 plan consume unlimited tokens.

### 4.4 Meta Business Agent versus own agent

- Meta Business Agent is attractive if the business wants Meta-native AI and accepts Meta's data terms and per-token pricing. It is not a substitute for BEYONDVYU's workflow, consent, feedback, and analytics layer.
- A third-party agent gives more control over prompt, knowledge base, model routing, logging, and handoff, but adds privacy/DPA, evaluation, and support work.
- Do not claim a cost advantage until actual token usage is measured. A "4–5 cents per message" estimate is a third-party analysis, not a guaranteed unit cost.

## 5. Infrastructure, payments, and support

### 5.1 Infrastructure list prices

| Service | Published price (5 Dec 2026) | Planning use |
| --- | --- | --- |
| **Render web service** | 1 CPU/2 GB **$25/mo**; 2 CPU/4 GB **$85/mo**; 4 CPU/8 GB **$175/mo** | API + dashboard; start at 1–2 CPU |
| **Render background worker** | 1 CPU/2 GB **$25/mo** | Campaign/automation queue |
| **Render cron** | $0.00058/min for 1 CPU/2 GB (~$25/mo if continuous) | Scheduled jobs, retries |
| **Render Postgres** | 1 CPU/2 GB **$40/mo**; 1 CPU/4 GB **$55/mo**; 2 CPU/4 GB **$75/mo**; storage **$0.30/GB** | Primary DB; plan for India-region production |
| **Render Redis** | 256 MB **$10/mo**; 1 GB **$20/mo** | Queue, rate limits, cache |
| **Upstash Redis** | Pay-as-you-go **$0.20/100K commands**; 250 MB fixed **$10/mo**; Prod Pack **+$200/mo/database** | Alternative; Prod Pack only when SLA/HA is required |
| **Cloudflare R2** | **$0.015/GB-month**; free 10 GB; Class A **$4.50/M**; Class B **$0.36/M**; egress free | Template media, PDFs, exports |
| **Monitoring/email** | Vendor-dependent; budget **$0–$100/mo** early | Sentry/PostHog/Resend |

A realistic early production stack:

- 2 web services (API + dashboard) or 1 larger service: **$50–$85/mo**
- 1 worker: **$25/mo**
- Postgres 1 CPU/4 GB: **$55/mo**
- Redis 256 MB: **$10/mo**
- R2: **$0–$20/mo**
- Monitoring/email: **$0–$100/mo**
- **Total: ~$140–$295/mo** before AI and payment fees.

This is small compared with support and sales. Do not over-optimise infrastructure at the expense of reliability.

### 5.2 Payment fees

| Provider / market | Published fee | Notes |
| --- | --- | --- |
| **Razorpay India** | **2% + GST** per successful domestic transaction | Official Razorpay page/search result; GST is on the fee, not the sale. International cards can be higher. |
| **Razorpay US** | **2.70% + $0.30** per card transaction | Official US pricing page; international/non-US cards **+1.2%** |
| **Stripe US** | **2.9% + 30¢** domestic; **+1.5%** international; **+1%** currency conversion | Official Stripe pricing; disputes **$15** |
| **Stripe ACH** | **0.8%**, $5 cap | Lower cost, slower |
| **Stripe Tax** | 0.5% per transaction (Basic) or from **$90/mo** (Complete) | U.S. sales-tax handling is not implemented today |

Planning use: **2.7% + $0.30** for US card subscriptions; **2% + GST** for India. Add 1–2% for international cards, failures, refunds, and disputes.

### 5.3 Support cost

Support is the largest under-modelled cost. Planning assumptions, not market facts:

| Segment | Assumption | Monthly cost per 100 accounts |
| --- | --- | --- |
| Self-serve SMB | 0.2–0.3 FTE per 100 accounts; $1,200–$1,800 fully loaded per FTE | **$240–$540** |
| Assisted SMB | 0.5 FTE per 100 accounts; $1,500–$2,500 per FTE | **$750–$1,250** |
| Multi-location/agency | 1 support person per 30–50 accounts; $2,000–$3,000 per FTE | **$4,000–$10,000** |

The model in Section 9 uses **$600/mo** for 100 self-serve P2 accounts, **$2,500/mo** for 100 assisted P3 accounts, and a support-heavy scenario at **$2,500/mo** for P2. Those are deliberately conservative ranges.

## 6. Build cost and effort

### 6.1 P2 scope

P2 is not "add a webhook." It requires:

- signed external-event API with HMAC, timestamp, replay window, idempotency;
- event registry and schema validation;
- rule engine with trigger, conditions, delay, quiet hours, frequency cap, consent check, template mapping, variables, media, retry/backoff, dead-letter;
- template-category validation and send-path enforcement;
- delivery/read/failure normalization and webhook processing;
- durable media storage and signed URLs;
- per-automation and per-campaign analytics;
- contact tags/segments, manual reply snippets;
- integration health page, replay, audit log;
- at least one real connector (booking, POS/e-commerce, or payment) to prove the model.

### 6.2 P3 scope

P3 adds:

- agent-assist drafts in the inbox;
- constrained auto-reply for low-risk intents, with confidence threshold and human handoff;
- knowledge base/RAG, intent classification, summarisation;
- evaluation set, quality monitoring, cost caps, kill switch;
- omnichannel inbox (Instagram/Messenger/web/email) if demand is proven;
- team roles, assignment, SLA, collision detection;
- branching workflow builder;
- white-label/agency console, consolidated billing, RBAC;
- commerce/voice only if platform eligibility and buyer demand are proven.

### 6.3 Effort estimate

| Stage | Engineering | Design/QA/PM (30%) | Total | Cost at $3k/pm | Cost at $8k/pm |
| --- | ---: | ---: | ---: | ---: | ---: |
| **P1 hardening** (delivery proof, error recovery, analytics basics) | 2–3 pm | 0.6–0.9 pm | **2.6–3.9 pm** | **$7.8k–$11.7k** | **$20.8k–$31.2k** |
| **P2 integration automation** | 4–6 pm | 1.2–1.8 pm | **5.2–7.8 pm** | **$15.6k–$23.4k** | **$41.6k–$62.4k** |
| **P3 AI + advanced ops** | 8–12 pm | 2.4–3.6 pm | **10.4–15.6 pm** | **$31.2k–$46.8k** | **$83.2k–$124.8k** |

Add 20–30% contingency for app review, Meta policy changes, integration edge cases, and security fixes. The ranges are wide because the scope can be narrowed:

- P2 can ship with **one** connector and a generic signed event API; it does not need ten integrations.
- P3 can ship as **agent-assist only**; full autonomous auto-reply is a separate, higher-risk project.
- Omnichannel, white-label, commerce, and voice are separate business cases, not prerequisites for P3.

### 6.4 Ongoing maintenance

Plan for **1–2 FTE** after P2:

- 0.5–1.0 FTE backend/platform (Meta API changes, webhooks, retries, security);
- 0.25–0.5 FTE frontend/product;
- 0.25–0.5 FTE support/ops;
- 0.25 FTE QA/evaluation for AI (P3).

At $3k/person-month, that is **$3k–$6k/mo**; at $8k/person-month, **$8k–$16k/mo**. This is why $29/month cannot fund the product.

## 7. Feature matrix: what is needed versus not needed

### 7.1 P2 — required

| Area | Required capability | Why it is required | Acceptance test |
| --- | --- | --- | --- |
| **Event ingestion** | `POST /events` with HMAC-SHA256, `X-Timestamp`, `Idempotency-Key`, 5-minute replay window | External systems must trigger workflows safely | Replayed request is rejected; duplicate key returns same result |
| **Event registry** | Typed events: appointment created/completed/cancelled/no-show; order created/fulfilled/delivered/cancelled; payment due/received/failed; feedback received; complaint opened/resolved; lead created; ticket created/closed | The rule engine must know what data is available | Invalid event type rejected with a useful error |
| **Rule engine** | Trigger + conditions (location, service, amount, status, tag, first-time) + delay + quiet hours + frequency cap + consent + template + variables + media + retry | This is the product, not the webhook | A rule fires only when all conditions and consent pass |
| **Consent** | Service/utility consent separate from marketing; opt-out ledger; marketing stop does not block necessary utility | Policy and trust | Marketing template is blocked without marketing opt-in |
| **Template validation** | Category must match content; only `APPROVED` templates; reject carousel/media if unsupported | Meta policy and delivery reliability | Promotional content submitted as Utility is rejected before send |
| **Delivery truth** | Normalize `QUEUED → SENT → DELIVERED → READ` and `FAILED`; never claim delivery without webhook | The product must be honest | Dashboard shows "sent" only after webhook; failure has an error code |
| **Retries** | Exponential backoff, max attempts, dead-letter, manual replay, terminal state | Transient Meta/network failures are normal | Failed event can be replayed without duplicate messages |
| **Media** | Durable object storage, signed URLs, retention, size/type limits | Order confirmations, bills, prescriptions | Media survives restart and is access-controlled |
| **Analytics** | Sent/delivered/read/replied/failed, opt-out, conversion, cost estimate, per automation/campaign | Buyers need proof and operators need recovery | Export reconciles with message log |
| **Audience** | Tags/segments, consent source, import, suppression | Targeting and compliance | A suppressed contact is excluded from all sends |
| **Inbox** | Manual reply, service-window state, snippets, contact context | Support is part of the workflow | Free-form reply is blocked outside the window |
| **Operations** | Integration health, replay, audit log, alerting | Integrations fail; someone must fix them | A failed connector shows a red state and an owner |
| **One real connector** | Booking, POS/e-commerce, or payment | Proves the model and gives a demo | End-to-end event → template → delivery → analytics on a test account |

### 7.2 P2 — not needed

| Not needed for P2 | Why |
| --- | --- |
| Autonomous AI replies | High risk, high support cost, not required for integration-triggered workflows |
| Chatbot flow builder | P2 is event-triggered, not conversation-tree-first |
| Omnichannel inbox | WhatsApp is the wedge; other channels add policy and support complexity |
| Carousel sending | Requires per-card media and approved templates; blocked today |
| In-app image/PDF template creation | Meta media template workflow is not solved; use WhatsApp Manager |
| Dynamic per-customer PDFs | Requires order/EHR integration and durable storage; do after one connector is live |
| White-label/agency console | A separate business model, not required to prove P2 |
| Commerce/catalog/payments | Platform eligibility and payment complexity; separate business case |
| Voice calling | Eligibility, recording consent, and support burden; separate |
| Team roles/permissions | Useful, but can ship after P2 with assignment fields first |
| US SMS/A2P 10DLC | Separate channel; do not bundle into WhatsApp P2 |

### 7.3 P3 — required

| Area | Required capability | Why | Acceptance test |
| --- | --- | --- | --- |
| **Agent assist** | Draft replies from business tone + last messages; human edits/sends | Safe first AI value | Draft appears in inbox; no auto-send |
| **Knowledge base** | Business FAQ, hours, address, services, policies, booking/order links | Answers must be grounded | Answer cites a knowledge item or escalates |
| **Intent classification** | Allowlisted low-risk intents; confidence score | Prevents wrong answers | Low confidence → human |
| **Constrained auto-reply** | Only allowlisted intents inside the 24-hour window; disclosure; handoff keywords; rate/cost caps; kill switch | Automation without harm | "refund/complaint/lawyer/allergic" always escalates |
| **Evaluation** | 200–500 labelled conversations; precision/recall, hallucination rate, containment, CSAT | Quality must be measured | Hallucination rate below agreed threshold before launch |
| **Privacy** | PII redaction, retention/deletion, processor agreements, no raw message bodies in logs | DPDP/international data risk | Data map and deletion test pass |
| **Human handoff** | Queue, assignment, SLA, context, collision detection | AI must not trap customers | Handoff preserves full context |
| **Observability** | Per-account cost, latency, error rate, escalation rate, quality rating | AI cost/quality must be operable | Cost cap stops send before overspend |
| **Multilingual** | Language detection and response in the customer's language, with human review for low-resource languages | Core positioning | Quality reviewed by native speaker |
| **Roles** | Owner/admin/agent/viewer, location scoping, audit log | Multi-location/agency requirement | Agent cannot access another location |
| **Workflow branching** | Conditions, wait, branch, tag, task, handoff | Advanced automation | Branch logic is testable and replayable |
| **White-label** | Agency console, sub-accounts, consolidated billing, custom domain, RBAC | Agency channel | Agency can onboard a client without seeing other clients |
| **Omnichannel** | Instagram/Messenger/web/email with per-channel policy | Only if buyer demand is proven | Channel-specific consent and window enforced |
| **Commerce** | Catalog, cart recovery, in-chat payment | Only if Meta eligibility and payment provider are ready | Payment status reconciles to order |
| **Voice** | WhatsApp calling, recording consent, call logs | Only if buyers require it | Opt-out and recording consent enforced |

### 7.4 P3 — not needed

| Not needed | Why |
| --- | --- |
| Training a custom LLM | No defensible advantage at SMB scale; inference is cheap |
| Fully autonomous agent for every intent | Medical/legal/financial/complaint risk; support cost exceeds value |
| Native mobile app | Web inbox is sufficient until field teams prove demand |
| A marketplace of 50 integrations | One connector + generic event API proves more than a shallow marketplace |
| HIPAA/BAA by default | Only if a healthcare buyer signs; adds cost and controls |
| "Unlimited AI" | Creates unbounded cost and abuse |
| On-prem/self-hosted | Not an SMB requirement; high support burden |
| Per-seat pricing | Roles are not implemented; per-location is more honest |

## 8. Unit economics and pricing

### 8.1 Pricing principles

1. **Subscription is the anchor.** Price by location band, not seats. This matches reputation buyers and avoids pretending team roles exist.
2. **AI is metered inside a generous allowance.** Do not make the entry price depend on unlimited tokens.
3. **Meta is pass-through.** No markup, no resale, no absorption.
4. **Setup is a service fee.** Integration, template copy, data migration, and onboarding take hours; charge for them separately.
5. **Annual prepay at ~2 months free.** Improves cash flow and retention.
6. **Outcome language in sales, not in the invoice.** Do not bill per review, per rating point, or per resolved complaint until attribution is real.
7. **Do not claim "unlimited."** The catalog has finite credits and locations.

### 8.2 P2 price corridor

Test, do not ship yet:

| Package | Monthly price | Included | Setup | Overage |
| --- | ---: | --- | ---: | --- |
| **Growth / Automation** | **$99** | 1 location, 5 active automations, 2,000 automation runs/mo, 1,500 AI credits, P2 event API, analytics, inbox | **$199** | Extra runs $10/1,000; extra location $49 |
| **Pro / Automation+** | **$149–$199** | 3 locations, 15 active automations, 10,000 runs, 5,000 AI credits, priority support | **$299–$499** | Extra runs $10/1,000; extra location $49–$79 |
| **Multi-location / Group** | **$349–$499** | 5–10 locations, 30 automations, 25,000 runs, 15,000 credits, consolidated reporting | **$499–$999** | Custom |

Why this corridor:

- It is above the $29–$59 "cheap tool" zone that cannot fund support.
- It is below Podium/Birdeye per-location pricing, which keeps the wedge.
- It matches WATI Pro/AiSensy Pro/Interakt Advanced, but differentiates on feedback/review/complaint workflow.
- It leaves room for a 20–30% partner share.

### 8.3 P3 price corridor

| Package | Monthly price | Included | Notes |
| --- | ---: | --- | --- |
| **AI Agent add-on** | **$99–$149/location** | 2,000 AI actions/mo, agent-assist, constrained auto-reply, knowledge base, handoff | Best entry; keeps base subscription intact |
| **Pro + AI** | **$199–$299** | P2 Pro + 5,000 AI actions, 1 agent, priority support | Bundle for buyers who want one invoice |
| **Agency/white-label** | **$499–$999/mo platform + $49–$99/client** | Sub-accounts, consolidated billing, RBAC, custom domain | Or 20–30% recurring share instead of wholesale |
| **Enterprise** | Custom | SSO, DPA, custom retention, dedicated support, volume | Do not publish |

Why:

- Interakt AI agent is **$74.99/mo**; AiSensy AI agent is **$50/1,000 AI messages**; Zoko AI is **$24.99 + $0.09/resolution**. A $99–$149 add-on is defensible if it includes workflow, knowledge base, handoff, and support.
- Per-resolution pricing is tempting but hard to attribute for a local business. Use actions/credits as the meter; use resolution in the sales story.
- Do not charge per message. It aligns revenue with volume, not value, and conflicts with pass-through Meta pricing.

### 8.4 Margin scenarios

Illustrative monthly economics for 100 accounts. Assumptions: US card fees 2.7% + $0.30; infrastructure and support as shown; AI at $0.0026 per auto-reply/action; no partner share unless stated.

| Scenario | Revenue | Infra | AI | Payment | Support | COGS | Gross margin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **P2 $99 × 100, self-serve** | $9,900 | $500 | $150 | $297 | $600 | **$1,547** | **84%** |
| **P2 $99 × 100, support-heavy** | $9,900 | $500 | $150 | $297 | $2,500 | **$3,447** | **65%** |
| **P3 $199 × 100, assisted** | $19,900 | $900 | $800 | $597 | $2,500 | **$4,797** | **76%** |
| **P3 $199 × 100, heavy AI** | $19,900 | $900 | $2,000 | $597 | $3,000 | **$6,497** | **67%** |
| **P2 $99 × 100, 25% partner** | $9,900 | $500 | $150 | $297 | $600 | **$4,022** (incl. $2,475 partner) | **59%** after partner |

Interpretation:

- Even support-heavy P2 is above 60% gross margin at $99.
- P3 at $199 is healthy if AI usage is controlled and support is not unlimited.
- Partner share is a **sales cost**, not COGS. A 25% share still leaves ~59% after all costs in the P2 self-serve case.
- The dangerous scenario is $29 with support. At $29 × 100 = $2,900 revenue, a $1,547 COGS leaves 47% before CAC and fixed costs; a support-heavy case is unprofitable.

### 8.5 Break-even accounts

At 80% gross margin before fixed costs:

| Fixed monthly cost | $49 | $99 | $149 | $199 | $249 | $349 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **$8,000** | 204 | 101 | 67 | 50 | 40 | 29 |
| **$10,300** | 263 | 130 | 86 | 65 | 52 | 37 |
| **$14,800** | 378 | 187 | 124 | 93 | 74 | 53 |
| **$20,000** | 510 | 253 | 168 | 126 | 100 | 72 |

A small team with $10.3k/month fixed costs needs ~130 accounts at $99 or ~65 at $199 to break even before growth spend. That is achievable through founder-led local sales and partners, but not through broad paid ads at $29.

### 8.6 CAC and payback

Planning assumptions, to be replaced by pilot data:

| Channel | CAC assumption | Payback at $99, 80% GM | Payback at $199, 75% GM |
| --- | ---: | ---: | ---: |
| Founder-led local sales | $300–$800 | 4–10 months | 2–5 months |
| Agency/POS/booking partner (25% share) | $200–$600 + 25% recurring | 3–9 months | 2–4 months |
| Content/SEO | $100–$400 | 1–5 months | 1–3 months |
| Paid search | $150–$500 | 2–6 months | 1–3 months |
| Outbound SDR | $500–$1,500 | 6–19 months | 3–10 months |

At $29, even a $300 CAC with 70% margin takes ~15 months to pay back, before support. That is why $29 cannot fund normal paid acquisition.

### 8.7 What to include versus charge for

**Include in the subscription:**

- P2 event API and rule engine;
- consent, opt-out, delivery truth;
- basic analytics and inbox;
- one connector;
- template library;
- standard support.

**Charge separately:**

- integration setup and custom connectors;
- data migration;
- template copywriting and workflow design;
- multi-location onboarding;
- extra AI actions;
- priority support/SLA;
- white-label/agency platform;
- security review/DPA work;
- commerce/voice implementation.

**Never charge for:**

- Meta message fees (pass-through);
- access to a customer's own consent records;
- removing opt-out;
- "review gating" or hiding negative feedback;
- guaranteed reviews/ratings.

## 9. Partner economics

### 9.1 Tech Provider model

- BEYONDVYU builds and maintains the app, Embedded Signup, webhooks, template sync, automation, and support.
- The business owns the WABA/number and pays Meta directly.
- BEYONDVYU earns subscription, setup, AI, and services revenue.
- Meta does not pay a per-message rev share in this model. Do not assume one.
- App Review, Business Verification, and Tech Provider status are prerequisites. The current app is **not verified** and delivery is blocked by `131042`; these must be fixed before partner scale.

### 9.2 Agency/reseller share

Market practice for local SaaS/agency partners is **20–30% recurring revenue share**. Model:

| Customer price | 20% partner | 25% partner | 30% partner | BEYONDVYU retains at 25% |
| ---: | ---: | ---: | ---: | ---: |
| $99 | $19.80 | $24.75 | $29.70 | $74.25 |
| $149 | $29.80 | $37.25 | $44.70 | $111.75 |
| $199 | $39.80 | $49.75 | $59.70 | $149.25 |
| $249 | $49.80 | $62.25 | $74.70 | $186.75 |
| $349 | $69.80 | $87.25 | $104.70 | $261.75 |
| $499 | $99.80 | $124.75 | $149.70 | $374.25 |

Rules:

- Pay only on collected subscription revenue, not on Meta fees.
- Exclude taxes, refunds, chargebacks, and pass-through items.
- Set a minimum customer price to prevent channel conflict.
- Require partner onboarding certification and a demo gate.
- Give the partner a branded sub-account or referral link; do not give them database access.
- Cap partner share on enterprise/custom deals; use a flat referral fee instead.

### 9.3 White-label economics

360dialog's public partner/API pricing (checked 5 Dec 2026):

- **€250/month** platform + **€49/channel/month**
- **€500/month** + **€25/channel/month**
- **€1,000/month** + **€15/channel/month**
- Premium includes inbox/sendout/automation; Scale includes higher support/volume.

Illustrative 100-client white-label:

| Item | Monthly cost |
| --- | ---: |
| 360dialog platform (Scale tier) | €1,000 |
| 100 channels × €15 | €1,500 |
| **360dialog subtotal** | **€2,500 (~$2,700)** |
| Support (0.5–1 FTE) | $1,500–$3,000 |
| Infra/AI/monitoring | $500–$1,000 |
| **Total** | **~$4,700–$6,700** |

If the agency charges **$99/client**, revenue is **$9,900**; margin before sales/partner is **~32–52%**. If it charges **$149**, revenue is **$14,900**; margin is **~55–68%**. This is viable only if the agency handles first-line support and onboarding. Do not white-label at $49/client.

### 9.4 Referral and integration partners

| Partner type | Typical economics | What they provide | Guardrail |
| --- | --- | --- | --- |
| **Booking/POS/e-commerce** | 10–20% recurring or $50–$150 referral | Distribution and integration | Do not let them set Meta fees; keep consent ownership clear |
| **GBP/local SEO agency** | 20–30% recurring | Local SMB relationships | Require demo certification; no review-gating promises |
| **Payment provider** | Referral/rev share (varies) | Payment links/checkout | Do not bundle Meta fees into payment fees |
| **Reseller** | 25–35% wholesale discount | Sales and support | Set minimum price and support SLA |
| **Affiliate** | 20% first year or 10–20% recurring | Content/community | Disclose affiliate relationship; no fake reviews |

### 9.5 Partner scorecard

Before signing 10 partners, measure:

- number of qualified introductions;
- demo-to-paid conversion;
- activation rate (WABA connected + template approved + first delivered message);
- 90-day retention;
- support tickets per account;
- partner-sourced churn;
- payout as % of collected revenue;
- conflict with direct sales.

Do not scale partners until one partner produces **five paying accounts with 90-day retention** and acceptable support load.

## 10. Recommended packaging (test, do not ship yet)

| Plan | Monthly price | Included | WhatsApp/P2/P3 | Setup |
| --- | ---: | --- | --- | ---: |
| **Free** | $0 | 1 location, limited feedback, QR/link | No WhatsApp automation | $0 |
| **Starter** | **$49** | 1 location, feedback inbox, review link, 300 credits | WhatsApp templates/campaigns, P1 only | $0 |
| **Growth** | **$99** | 1 location, 1,500 credits, insights | P2 event API, 5 automations, 2,000 runs | $199 |
| **Pro** | **$199** | 3 locations, 5,000 credits, priority support | P2 + P3 agent-assist, 10 automations, 5,000 AI actions | $299–$499 |
| **Multi-location** | **$349–$499** | 5–10 locations, 15,000 credits | P2 + P3, consolidated reporting, 25,000 runs | $499–$999 |
| **Enterprise** | Custom | Custom locations/credits/SSO/DPA | Custom | Custom |

Notes:

- The current public prices are **$29/$59/$99/$249**. Do not change them until the validation plan is complete.
- The current code has no plan gating for WhatsApp. Adding a separate WhatsApp SKU now would require entitlements and migration. Keep the workspace included; monetise P2/P3 through higher tiers and add-ons.
- Annual prepay: **2 months free** (roughly 17% discount). Do not call it "unlimited."
- USD credit top-ups are not implemented; fix that before selling AI overage.
- Restaurant Group is USD-only, 5 locations/15,000 credits; no INR Restaurant Group.

## 11. Implementation plan and acceptance criteria

### 11.1 P2 build order

1. **Event contract and security**
   - Define event schema and versioning.
   - HMAC signature, timestamp, idempotency key, replay window.
   - Test: replayed/duplicate/invalid requests are rejected safely.
2. **Rule engine**
   - Trigger, conditions, delay, quiet hours, frequency cap, consent, template mapping, variables, media, retry.
   - Test: no send without consent; no marketing template without marketing opt-in; no Utility template with promotional content.
3. **Delivery truth**
   - Normalize statuses; persist raw webhook payload metadata (not sensitive bodies); expose failure codes.
   - Test: `DELIVERED`/`READ` only from webhook; no optimistic "delivered."
4. **Analytics and operations**
   - Per-automation/campaign funnel; cost estimate; integration health; replay; audit log.
   - Test: export reconciles with message log.
5. **One connector**
   - Pick one vertical (dental/restaurant/retail) and one system (booking/POS/payment).
   - Test: end-to-end event → template → delivery → analytics on a test account.
6. **Media**
   - R2/S3, signed URLs, retention, size/type limits.
   - Test: media survives restart; unauthorized URL fails.
7. **Inbox**
   - Manual reply, snippets, service-window state, contact context.
   - Test: free-form reply blocked outside the window.

### 11.2 P3 build order

1. Agent-assist drafts only (human sends).
2. Knowledge base and intent allowlist.
3. Constrained auto-reply for hours/address/parking/menu/booking/order-status link.
4. Evaluation set and quality dashboard.
5. Human handoff and SLA.
6. Cost caps, kill switch, PII redaction, retention.
7. Roles and assignment.
8. White-label/agency only after direct P3 retention is proven.
9. Omnichannel/commerce/voice only after separate business cases.

### 11.3 Launch gates

Do not sell P2 until:

- a real `DELIVERED`/`READ` webhook is proven on the production WABA;
- consent and opt-out are enforced server-side;
- template category validation is enforced on every send path;
- one connector works end-to-end;
- replay/retry/dead-letter are tested;
- analytics reconcile;
- support runbook and escalation exist;
- pricing/packaging is validated with at least five paid pilots.

Do not sell P3 until:

- P2 is stable for 60–90 days;
- evaluation set meets the agreed hallucination/escalation threshold;
- privacy review is complete for AI data flows;
- cost caps and kill switch are tested;
- human handoff is staffed;
- at least three customers use agent-assist weekly and report value.

## 12. Risks and open questions

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Meta `131042` / business eligibility | Cannot prove delivery or App Review | Top up Meta billing, verify business, retry one Utility template, wait for webhook |
| Meta policy/category changes | Templates rejected; automation breaks | Category validation, policy monitoring, human review |
| App Review/Embedded Signup v4 | Onboarding blocked | v4 `extras` is implemented and `sessionInfoVersion` is removed; verify with a real Embedded Signup run and prepare reviewer instructions |
| Data localization/DPDP | Legal/commercial risk | Move production DB to India or implement compliant regional split; professional privacy review |
| AI hallucination | Customer harm, refunds, complaints | Allowlist, confidence threshold, grounding, human handoff, evals |
| AI cost overrun | Margin loss | Credits, caps, routing, kill switch, usage alerts |
| Support load | Margin loss/churn | Self-serve onboarding, templates, runbooks, partner first-line support |
| Partner conflict | Channel pricing chaos | Minimum price, territory/segment rules, certification |
| US SMS/A2P 10DLC | Compliance risk | Do not bundle; separate project with STOP/opt-out |
| U.S. sales tax | Compliance risk | Stripe Tax or equivalent before scaling US |
| Price test without evidence | Repackaging churn | 20–30 interviews, 5 paid pilots, landing-page test |

Open questions:

- Which vertical first: dental, restaurants, salons, clinics, home services, retail?
- Which connector first: booking, POS/e-commerce, or payment?
- Will buyers pay $99–$149 for P2, or does the market anchor at $49–$69?
- Is AI agent-assist a retention feature or a separate add-on?
- Can partners deliver first-line support without eroding quality?
- Does the India market accept per-location pricing, or does it expect flat INR plans?
- What is the real Meta delivery rate and failure mix on the target WABA?

## 13. Validation plan

1. **20–30 buyer interviews**: 10 reputation-led, 10 operations/WhatsApp-led, 10 multi-location/agency.
2. **Five paid concierge pilots** at $99–$199/month: two review-first, two WhatsApp-first, one multi-location.
3. **Ten partner conversations**: booking, POS, e-commerce, GBP/local SEO, agency.
4. **Price test**: two landing pages, one at $99 P2 and one at $149 P2; measure qualified demo requests, not clicks.
5. **One connector pilot**: measure event volume, delivery, response, support tickets, and time-to-value.
6. **AI eval**: 200–500 labelled conversations before any auto-send.
7. **Retention check**: 90-day retention and support cost per account before scaling partners.

Success criteria for changing public prices:

- at least 5 paying pilots;
- at least 3 customers using P2 weekly;
- gross margin ≥65% including support;
- CAC payback ≤9 months;
- 90-day logo retention ≥85%;
- no unresolved policy/compliance blocker;
- support load ≤0.3 FTE per 100 accounts.

## 14. Sources

### Meta / WhatsApp

- Meta, WhatsApp Business Platform pricing (updated 2 Dec 2026): https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- Meta, WhatsApp pricing rate sheets (USD/INR, effective 1 Oct 2026 and 1 Jan 2027): linked from the pricing page above.
- Meta, Become a Tech Provider: https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers
- Meta, opt-in: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/opt-in
- Meta, customer service window: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/customer-service-window
- Meta, templates overview: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
- WhatsApp Business, conversation categories: https://whatsappbusiness.com/products/conversation-categories/utility/
- WhatsApp Business, success stories: https://whatsappbusiness.com/resources/success-stories/

### Competitors

- WATI pricing: https://www.wati.io/pricing/
- AiSensy pricing (USD): https://aisensy.com/pricing/usd
- Interakt pricing (US): https://www.interakt.shop/pricing-us/
- Gallabox pricing: https://gallabox.com/pricing
- Respond.io pricing: https://respond.io/pricing
- Zoko pricing: https://www.zoko.io/pricing
- SleekFlow pricing: https://sleekflow.io/en-us/pricing
- Trengo pricing: https://trengo.com/prices
- 360dialog pricing: https://360dialog.com/pricing
- Twilio WhatsApp pricing: https://www.twilio.com/en-us/whatsapp/pricing
- Gupshup pricing: https://www.gupshup.ai/pricing
- NiceJob pricing: https://get.nicejob.com/pricing
- Podium pricing: https://www.podium.com/pricing
- Birdeye pricing: https://birdeye.com/pricing/

### AI providers

- OpenAI API pricing: https://developers.openai.com/api/docs/pricing
- Anthropic pricing: https://claude.com/pricing
- Google Vertex AI / Gemini pricing: https://cloud.google.com/vertex-ai/generative-ai/pricing
- Sarvam API pricing: https://www.sarvam.ai/api-pricing
- Groq pricing (third-party summary, checked 5 Dec 2026): https://plugsky.com/articles/groq-pricing
- WATI, WhatsApp AI token pricing (third-party analysis of Meta Business Agent token volume): https://www.wati.io/en/blog/meta-whatsapp-ai-token-pricing/
- CM.com, Meta Business Agent pricing analysis: https://www.cm.com/blog/meta-business-agent/

### Infrastructure and payments

- Render pricing: https://render.com/pricing
- Upstash Redis pricing: https://upstash.com/pricing/redis
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Razorpay US pricing: https://razorpay.com/us/pricing/
- Razorpay India pricing (2% + GST; official page redirects by region, confirmed via Razorpay blog/search): https://razorpay.com/pricing/ and https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/
- Stripe pricing: https://stripe.com/pricing

### Retention / market

- SaaS Capital, 2025 B2B SaaS Retention Benchmarks: https://www.saas-capital.com/wp-content/uploads/2025/09/RB32WS1-2025-B2B-SaaS-Retention-Benchmarks.pdf
- Vitally, B2B SaaS churn benchmarks: https://www.vitally.io/post/saas-churn-benchmarks

---

_This document is a planning input. Re-check every public price, Meta rule, and AI rate before a customer quote. Do not use it to claim delivery, compliance, or feature availability that the product has not proven._
