# Pricing and WhatsApp Automation — Research Notes

_Last researched: 5 December 2026. Figures are public list prices or third-party reports and must be re-checked before a sales quote._

_Companion document: [P2/P3 product, cost, and pricing research](./P2-P3-PRODUCT-AND-PRICING-RESEARCH.md)._

## 1. What the market charges

### Review / reputation platforms

| Platform | Public position | What the market reports | Implication for BEYONDVYU |
| --- | --- | --- | --- |
| NiceJob | Published Starter **$95/mo**, Pro **$135/mo**; Enterprise custom | Single-location SMB focus; AI review replies and competitive intel sit in Pro | BEYONDVYU's $29/$59/$99 tiers are far below this for comparable review/insight scope |
| Podium | Sales-led; plans page does not publish a number | Third-party trackers report **$399 / $599 per month**, plus per-location and add-on fees | Podium sells messaging + lead conversion, not just reviews; don't anchor against its full suite |
| Birdeye | Quote-only configurator, priced per location | Third-party reports **~$299–$449 per location/month** on annual contracts | Multi-location buyers already expect per-location pricing; BEYONDVYU can be the lower-cost, feedback-first option |
| Reputation.com / Semrush Local / GatherUp | Per-location list prices | Third-party comparisons show roughly **$60–$150 per location/month** at the low end | The "cheap QR tool" segment is crowded; compete on the journey and follow-through, not the QR |

Sources:
- https://get.nicejob.com/pricing
- https://www.podium.com/pricing
- https://birdeye.com/pricing/
- https://marketintelligencetools.com/reports/reputation-management-software-pricing
- https://reputemap.com/reputation-management-software-pricing-comparison

### WhatsApp automation platforms

| Platform | Published entry pricing (India, checked Dec 2026) | AI/automation model |
| --- | --- | --- |
| WATI | Growth **₹2,699/mo** billed quarterly (3 users); Pro **₹5,799/mo** (5 users); Business **₹16,799/mo** | Platform fee + AI credits + automation-trigger packs; Meta message fees separate |
| AiSensy | Chatbot builder **$80/mo** for 5 bots; AI Agent **$50/mo** for 1,000 AI messages | Prepaid platform + separate WhatsApp conversation credits + AI message credits |
| Interakt / others | Roughly **₹1,999–₹4,399/mo** entry tiers, often with Meta-fee pass-through or markup | Platform fee + message fees; AI add-ons vary |

Sources:
- https://www.wati.io/pricing/
- https://aisensy.com/pricing/usd
- https://ominiflow.com/wati-vs-interakt-vs-aisensy

### Meta WhatsApp pricing (effective 1 October 2026)

- Meta charges **per delivered message**, by category and recipient market. It does not charge for messages from users to businesses.
- **Service messages:** first **1,000 delivered service messages per business phone number per month are free**, then charged at the market's utility rate. Unused free messages do not roll over.
- **Utility messages inside an open 24-hour service window** became chargeable on 1 October 2026.
- **Non-template messages** can only be sent inside the 24-hour customer service window. Outside it, only approved templates.
- **Opt-in is required** before messaging a person. Opt-in must clearly name the business and can be general, but separate marketing opt-in is recommended and is safer for quality.
- **Meta Business Agent** (Meta's own AI agent) is priced at **$2.00 per 1M tokens**, roughly **4–5 US cents per message**; Meta estimates third-party AI agents at roughly **9–10 cents per message** including delivery in its Brazil example.
- Billing localisation: India accounts must migrate to INR by **31 December 2026** to avoid delivery disruption from 1 January 2027.

Sources:
- https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages
- https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in
- https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview

## 2. Pricing model recommendation

### Recommendation: hybrid subscription, not pure outcome-based

Use **three meters**:

1. **Platform subscription per location band** — predictable revenue, matches how multi-location buyers already budget (Birdeye/Podium), and funds support, onboarding and the dashboard.
2. **Included AI credit allowance** — gives a simple entry price and protects gross margin. Meter optional AI actions above the allowance with top-ups/overage.
3. **Pass-through messaging** — the business owns its WABA and pays Meta directly. Never bundle or mark up Meta fees. Same for SMS/carrier fees.

This is a **hybrid SaaS + usage** model. It is closer to how WATI/AiSensy price AI and messaging, while keeping the per-location logic that reputation buyers understand.

### Why not pure outcome-based pricing now

Outcome-based pricing works when the outcome is:
- singular,
- measurable inside the product,
- attributable to the vendor,
- and not influenced by factors outside the vendor's control.

For BEYONDVYU, the tempting outcomes fail those tests:

- **"Reviews posted"** cannot be attributed reliably. A customer may post later, post on another platform, or never post. It also creates a policy risk: paying or charging per positive review can look like review gating or incentivisation, which Google prohibits.
- **"Rating improvement"** is affected by seasonality, staff, competitor activity and Google's ranking changes.
- **"Resolved complaints"** is closer to measurable, but depends on the business actually closing the task.
- **"Revenue recovered"** is the most valuable outcome but needs POS/CRM integration that does not exist yet.

Pure outcome pricing would also make revenue unpredictable while AI and messaging costs are variable. The market evidence is consistent: outcome pricing is compelling as a **story**, but most AI companies still meter a controllable proxy (conversation, resolution, credit) and use the outcome in the sales narrative. Decagon, for example, offers per-conversation pricing alongside per-resolution pricing; Intercom's Fin can price per resolution because a resolution is a single, logged event.

Sources:
- https://www.chargebee.com/resources/pricing-labs/ai-saas-pricing-outcome-value-models/
- https://dev.to/unfairhq/how-to-build-a-usage-based-pricing-model-for-ai-saas-calculating-token-cogs-and-designing-53g0
- https://openmeter.io/blog/what-should-a-credit-cost

### What to do instead

1. **Keep the subscription as the anchor.** Price by location band, not seats. Team permissions are not implemented, so per-seat pricing would be indefensible today.
2. **Make the AI allowance visible and generous enough to avoid bill shock.** 300/1,500/5,000/15,000 credits is workable, but show the exact credit cost of each action in the billing UI.
3. **Sell annual prepay at ~2 months free.** It improves cash flow and reduces churn; the catalog already supports yearly rows.
4. **Use outcome language in sales, not in the invoice.** Say "we help you fix recurring problems and grow trust"; do not bill per review or per rating point.
5. **Test a price corridor before repackaging.** Current US prices ($29/$59/$99/$249) are dramatically below Podium/Birdeye. Run 20–30 buyer interviews and a landing-page price test. A reasonable test corridor is:
   - Starter: **$29–$49**
   - Growth: **$79–$99**
   - Pro: **$149–$199**
   - Multi-location/group: **$299–$399**
   Do not change list prices until willingness-to-pay and support cost are measured.
6. **Add a one-time onboarding fee for multi-location/WhatsApp setups** (for example $199–$499) if onboarding genuinely takes hours. This is a service fee, not a Meta pass-through.
7. **Fix the USD top-up gap before selling AI overage.** Credit top-ups and auto-recharge currently create INR Razorpay links only. USD accounts must either get a USD top-up path or an explicit "contact support" route.
8. **Do not claim "unlimited" anywhere.** The current catalog has finite credits and finite locations. Enterprise can be custom, not unlimited by default.

### Packaging hypothesis (validate, don't ship yet)

The four-layer story is stronger than a feature list:

| Layer | Buyer question | What BEYONDVYU answers |
| --- | --- | --- |
| **Collect** | "How do we get more honest feedback?" | Multilingual QR/link journey, same Google path for everyone, WhatsApp/SMS/email requests |
| **Understand** | "What are customers actually telling us?" | Feedback inbox, journey analytics, recurring themes, AI review insights |
| **Improve** | "What do we do about it?" | Tasks, resolution workflow, follow-up targets, complaint ownership |
| **Scale** | "Which location is the problem?" | Multi-location dashboards, touchpoint/location comparisons, benchmark gaps |

Use these four words on the pricing page and in sales decks, but keep the existing checkout SKUs until the pilot validates willingness to pay. Repackaging billing before validation would create migration work with no evidence.

## 3. WhatsApp automation — what the code actually does

### Implemented today

- **Own WABA onboarding:** Embedded Signup, token exchange, phone-number registration, webhook subscription, template sync.
- **Consent model:** `WhatsAppContact.consentStatus` (`OPTED_IN` / `OPTED_OUT`), separate `marketingOptIn` / `marketingOptOut`, opt-out route, public opt-in endpoint.
- **Template-first outbound:** only `APPROVED` templates can be sent/scheduled; marketing templates require marketing opt-in; carousel templates are rejected.
- **24-hour service window:** manual free-form replies are allowed only while the window is open; template sends work outside it.
- **Automations:** event triggers `FEEDBACK_RECEIVED` and `OPT_IN_RECEIVED`, delay in minutes, token mapping (`CUSTOMER_NAME`, `BUSINESS_NAME`, `REVIEW_URL`, `RATING`, `DATE`), static HTTPS image/PDF media, dedupe key.
- **Campaigns:** opted-in audience only, marketing opt-in audience for marketing templates, max 200 contacts per batch, 30-second spacing.
- **Inbox:** conversation list, service-window flag, manual reply, message history.
- **Delivery truth:** webhook status ranking `QUEUED → SENT → DELIVERED → READ`, plus `FAILED`; no "sent" claim without a webhook status.
- **Pricing helper:** India per-message constants and the 1,000 free service-message allowance are recorded in `whatsapp.service.ts`.

### Not implemented / deliberately blocked

- **AI auto-reply on WhatsApp.** There is AI reply drafting for feedback and Google reviews, but no inbound WhatsApp intent classification, knowledge base, auto-response, confidence threshold or human handoff.
- **Carousel sends** (per-card media upload is missing).
- **In-app creation/editing of IMAGE/DOCUMENT header templates** (Resumable Upload handle is missing; use WhatsApp Manager).
- **Dynamic per-customer PDFs** (bills, prescriptions, reports) without an order/appointment/EHR integration and durable storage.
- **Order/appointment/prescription triggers** — only feedback and opt-in events exist.
- **WhatsApp Flows, in-chat payments, multi-agent routing, template performance analytics.**
- **US SMS STOP/opt-out suppression and A2P 10DLC registration.**
- **A production-proven `DELIVERED`/`READ` loop** — blocked by Meta error `131042` on the current WABA.

### AI reply design recommendation

Do not jump straight to a fully autonomous chatbot. Phase it:

**Phase 1 — agent assist (safe, useful now)**
- Draft a suggested reply inside the inbox using the business's own tone and the last few messages.
- Human edits/sends. No automatic send.
- Redact phone numbers, emails and payment details before sending text to an AI provider.
- Log provider/model/usage but never log raw message bodies in server logs.

**Phase 2 — constrained auto-reply inside the 24-hour window**
- Only for an allowlist of low-risk intents: opening hours, address, parking, menu link, appointment link, order-status link.
- Confidence threshold + fallback to human.
- Clear AI disclosure on first contact.
- No medical, legal, financial or complaint-resolution advice.
- Hard handoff on keywords such as "refund", "complaint", "allergic", "lawyer", "cancel".
- Per-conversation and per-day cost caps; stop on low quality rating.

**Phase 3 — assisted resolution**
- Connect to order/appointment data before answering account-specific questions.
- Track resolution and escalation; measure deflection and CSAT.
- Consider Meta Business Agent or a third-party agent only after comparing per-message cost, data-processing terms and quality.

### Guardrails that must exist before any auto-send

1. Opt-in recorded with business name and message categories.
2. Marketing opt-in separate from service opt-in.
3. 24-hour window enforced server-side, not just in UI.
4. Template approval and category enforced on every send path.
5. AI disclosure and "talk to a human" path.
6. PII redaction and a data-processing agreement with each AI provider.
7. Retention/deletion policy for transcripts.
8. Rate limits, cost caps and a kill switch.
9. Quality-rating monitoring and automatic pause on low quality.
10. No review gating, no incentivised reviews, no fake urgency or claims.

## 4. Unit-economics sanity check

Illustrative only; replace with real provider invoices.

- India utility template: **₹0.115** per delivered message (Meta list rate, Oct 2026).
- India marketing template: **₹0.8631** per delivered message.
- 1,000 service messages/month free per number; after that, utility rate.
- AI reply draft: 1 credit. If a credit is priced at ~₹1, a 1-credit action has a large margin over typical small-model token cost; a 2-credit insight is still healthy. Verify against actual token usage before assuming.
- AI gross margins in 2026 are commonly targeted at **50–60%**, not the traditional 80% SaaS margin. Do not pass token cost through 1:1; include a buffer for retries, failover and free-tier rate limits.

## 5. Immediate decisions

1. Keep the hybrid model; do not move to pure outcome billing.
2. Ship the clearer pricing/billing UI and the honest exclusions.
3. Fix USD credit top-ups or route USD accounts to support.
4. Keep Meta fees pass-through and state it on the pricing page.
5. Validate the four-layer packaging with buyers before changing SKUs.
6. Build AI reply as agent-assist first; only then consider constrained auto-reply.
7. Do not claim WhatsApp delivery until a webhook shows `DELIVERED` or `READ`.
