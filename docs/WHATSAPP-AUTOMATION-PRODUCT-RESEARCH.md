# WhatsApp Automation as a Second Product Surface

_Research and product analysis, 5 December 2026. Public prices and platform rules change; re-check before quoting a customer._

_Companion document: [P2/P3 product, cost, and pricing research](./P2-P3-PRODUCT-AND-PRICING-RESEARCH.md)._

## 1. Executive decision

BEYONDVYU should be presented as **one platform with two product surfaces**:

1. **Reputation management** - collect feedback, understand the customer journey, fix recurring problems, and help customers reach Google with their own review.
2. **WhatsApp automation** - use the business's own WhatsApp Business Account (WABA) for approved template messages, campaigns, event-triggered follow-ups, and two-way customer conversations.

This is a valid product model, but the current code only implements part of the second surface. It supports template broadcasts, scheduled campaigns, feedback/opt-in automations, a two-way inbox, consent and delivery tracking. It does **not** yet support appointment/order/payment triggers, keyword chatbots, autonomous AI replies, carousel sending, or in-app image/PDF template creation.

**Recommendation:** keep one subscription and two clearly separated workspaces. Do not split into two separately billed products yet. Do not claim a full WhatsApp automation suite until the missing triggers and integrations exist. Sell the current version as **"WhatsApp messaging and follow-ups"** inside the automation workspace, and expand the claim as each capability ships.

## 2. Why WhatsApp automation is not just review requests

A review request is one utility template triggered by one event. A WhatsApp automation product has to handle several different jobs, categories, and buyer expectations.

### 2.1 Different jobs

| Job | Typical trigger | Typical template category | What the customer expects |
| --- | --- | --- | --- |
| Appointment reminder / confirmation / reschedule | Booking or appointment date | Utility | Confirm, cancel or reschedule in the chat |
| Order confirmation / shipping / delivery update | Order or fulfilment event | Utility | Accurate status without calling support |
| Payment reminder / receipt | Invoice or payment event | Utility | Amount, due date, receipt, payment link |
| Review or feedback request | Visit, purchase or service completion | Utility | A short, relevant request with an easy path |
| Support follow-up / complaint recovery | Inbound message or complaint | Service or Utility | A human response inside the service window |
| Offer / re-engagement / win-back | Segment or campaign schedule | Marketing | Relevant offer with a clear opt-out |
| Lead qualification / booking | Click-to-WhatsApp ad or form | Marketing / Utility | Fast answer and a next step |
| Authentication / OTP | Login or verification event | Authentication | A code and a clear expiry |

Source: Meta message categories and template fundamentals:
- https://whatsappbusiness.com/products/conversation-categories/utility/
- https://whatsappbusiness.com/products/conversation-categories/marketing/
- https://whatsappbusiness.com/products/conversation-categories/authentication/
- https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview

### 2.2 Different buyer

- Reputation management is usually bought by the **owner, general manager, or marketing lead**.
- WhatsApp automation is often bought by **operations, support, sales, or e-commerce**, because it replaces SMS, phone calls, and manual follow-up.
- In a small business these may be the same person, but the jobs and success metrics are different.

### 2.3 Different competitive set

Reputation buyers compare BEYONDVYU with NiceJob, Birdeye, Podium, GatherUp, and local SEO tools. WhatsApp automation buyers compare it with WATI, AiSensy, Interakt, Gallabox, Respond.io, Zoko, Twilio, and 360dialog.

That matters for pricing and sales. A review-only buyer will not pay a WhatsApp platform price for a review request. A WhatsApp buyer will not accept a review tool that cannot do order updates or support conversations.

### 2.4 Different success metrics

| Product | Primary metrics |
| --- | --- |
| Reputation | Feedback completion, review taps, review volume and recency, recurring issues, resolution rate, location differences |
| WhatsApp automation | Delivery, read and response rates, appointment confirmations, order-status deflection, support response time, opt-out rate, cost per delivered message, automation completion |

A combined dashboard should show both, but the sales demo must lead with the metric the buyer cares about.

## 3. Market evidence

### 3.1 WhatsApp is a large, mainstream channel

Meta's own business site states that WhatsApp has **more than 2 billion users worldwide** and positions the Business Platform for medium and large businesses that need programmatic messaging at scale.

Source: https://whatsappbusiness.com/

This is not proof that a local dental clinic will buy automation. It is proof that the channel is mainstream enough to be a product surface, not a niche add-on.

### 3.2 Meta's own case studies show non-review automation outcomes

These are vendor-published and self-reported, so treat them as directional, not as guaranteed results:

- **Vitaldent** (390 dental clinics at the end of 2025) moved appointment scheduling and reminders from SMS to WhatsApp utility messages. It reported **30% higher response rate**, **90% appointment confirmation rate**, and **70% lower operational workload** than SMS. Source: https://whatsappbusiness.com/resources/success-stories/vitaldent/
- **Benefit Cosmetics** used WhatsApp for appointment confirmations, reminders and self-service rescheduling. It reported **30% more brow and lip wax bookings**, **200% year-over-year sales growth partially attributable to WhatsApp**, and **60% faster agent response** than email. Source: https://whatsappbusiness.com/resources/success-stories/benefit-cosmetics/
- **Banco Inter** moved OTP from SMS to WhatsApp and reported an **8-point increase in new-account verifications** and a **10-point increase in password-reset conversions**. Source: https://whatsappbusiness.com/resources/success-stories/banco-inter/
- **MadeiraMadeira** reported a **6% higher delivery rate** and **25% higher conversion rate** from marketing messages on WhatsApp versus its usual approach. Source: https://whatsappbusiness.com/resources/success-stories/madeiramadeira/
- **Domino's Indonesia** attributed a **72% sales increase in 2023** partly to WhatsApp marketing. Source: https://whatsappbusiness.com/resources/success-stories/dominos-pizza-indonesia/

The pattern is consistent: the value is not "sending a WhatsApp message." It is **completing a workflow** - confirming an appointment, updating an order, recovering a payment, qualifying a lead, or resolving a support issue.

### 3.3 The competitive market already sells full automation

Public list prices checked on 5 December 2026:

| Platform | Public entry price | What the price includes |
| --- | --- | --- |
| WATI Growth | **$59/month billed annually** | 3 users, 15k broadcasts/month, 1,000 free automation triggers/month, chatbots, drip campaigns, team inbox, 2,000 AI credits |
| WATI Pro | **$119/month billed annually** | 5 users, unlimited broadcasts, 2,000 free automation triggers, advanced AI, webhooks, integrations |
| AiSensy Basic | **$45/month billed monthly** | Broadcasting, campaigns, shared inbox, Shopify/WooCommerce, 1,000 free service messages |
| AiSensy Pro | **$99/month billed monthly** | Campaign scheduler, click tracking, retries, 10 audience segments, carousels, APIs |
| Interakt Growth | **$55/month** | Shared inbox, bulk campaigns, greeting/OOO automations |
| Interakt Advanced | **$69/month** | FAQ automations, linear chatbot flows, catalogs, payments, APIs |
| Chatbot add-ons | AiSensy **$80/month** for 5 chatbots; AI agent **$50/month** | Sold separately from the base plan |

Sources:
- https://www.wati.io/pricing/
- https://aisensy.com/pricing/usd
- https://www.interakt.shop/pricing-us/

**Implication:** BEYONDVYU cannot charge a WhatsApp-platform price for review requests alone, and it cannot compete feature-for-feature with horizontal WhatsApp suites today. Its defensible angle is the **combination**: customer feedback + review journey + operational follow-through + WhatsApp as the owned follow-up channel. The automation product should be sold as a workflow layer for local businesses, not as a generic "WhatsApp API."

## 4. What is actually implemented in BEYONDVYU

### Live today

- Own WABA connection through Meta Embedded Signup, token exchange, phone registration and webhook subscription.
- Approved template sync and template-based sends.
- Single sends and scheduled campaigns to opted-in contacts.
- Marketing consent separated from service consent; opt-out records.
- 24-hour service-window enforcement for free-form replies.
- Automation rules with triggers `FEEDBACK_RECEIVED` and `OPT_IN_RECEIVED`, optional delay, token mapping and static HTTPS image/PDF media.
- Two-way inbox with manual replies and webhook-backed delivery/read status.
- Meta fee pass-through; no markup or resale.
- Provider fallback for AI text generation elsewhere in the product; no autonomous WhatsApp AI reply.

### Deliberately blocked or missing

- Appointment, order, payment, shipping, prescription, or EHR triggers.
- Keyword auto-replies and chatbot flows.
- AI intent classification, autonomous replies, human handoff rules.
- Carousel sends with per-card media.
- In-app creation/editing of image or PDF header templates.
- Dynamic per-customer PDFs (bills, prescriptions, reports).
- Template performance analytics, A/B tests, per-automation conversion reporting.
- Multi-agent assignment, routing, SLAs, team roles.
- US SMS STOP/opt-out suppression and A2P 10DLC registration.
- A production-proven `DELIVERED`/`READ` loop on the current WABA; this is blocked by Meta error `131042` (billing/eligibility).

**Product-language rule:** do not say "AI chatbot," "automate every WhatsApp conversation," "order updates," or "appointment reminders" in sales copy until the trigger and integration exist. Say "template campaigns, feedback/opt-in follow-ups, and a two-way inbox."

## 5. Recommended product architecture

### 5.1 Shared platform core

Both products should use one customer record and one event history:

- **Contact / customer**: phone, name, business scope, consent status, marketing consent, last inbound/outbound.
- **Consent ledger**: append-only opt-in/opt-out events with source and timestamp.
- **Event bus**: feedback submitted, review tapped, opt-in received, message delivered, message read, inbound message. Later: appointment created, order placed, payment due, order shipped.
- **Template registry**: Meta template name, language, category, status, variables, media requirements.
- **Message log**: direction, status, template, cost metadata, error code.
- **Automation engine**: trigger, optional delay, audience/consent check, template, variable mapping, dedupe key, retry policy.
- **Inbox**: conversation history, service-window state, manual reply, assignment later.
- **Billing/cost**: subscription, AI credits, Meta pass-through, usage visibility.
- **Analytics**: delivery/read/response, review taps, feedback completion, resolution, location comparisons.

### 5.2 Product A: Reputation management

Keep the existing surface: feedback journeys, QR/link, GBP sync, review inbox, insights, recurring issues, tasks, resolution workflow, location comparison.

### 5.3 Product B: WhatsApp automation

A separate workspace with these first-class areas:

1. **Home / readiness**: connection, payment method, approved template, first opted-in contact, first delivered message.
2. **Templates**: approved Meta templates by use case and category; clear media limitations.
3. **Campaigns**: audience, schedule, variable mapping, cost estimate, delivery report.
4. **Automations**: trigger-based follow-ups. Start with feedback/opt-in; add integration events next.
5. **Inbox**: two-way conversations, service-window state, consent, opt-out.
6. **Audience**: contacts, consent source, marketing opt-in, import.
7. **Activity**: delivery/read/failure log and error recovery.
8. **Integrations** (next): webhook/API, booking, POS/e-commerce, payment, EHR.

### 5.4 Cross-product playbooks

These are the reason to bundle both surfaces:

- **Feedback → recovery → review**: feedback arrives, a negative experience creates a task, the owner resolves it, then a consented customer gets a review invitation.
- **Visit → review request → insight**: a completed visit triggers a review request; the resulting feedback feeds recurring-theme analysis.
- **Opt-in → welcome → first review request**: a QR or link opt-in starts a consented relationship.
- **Payment reminder → feedback request**: a payment event triggers a utility reminder, then a feedback request after confirmation. Needs payment integration.
- **Appointment → reminder → review request**: a booking system triggers a reminder, then a post-visit review request. Needs booking integration.
- **Re-engagement → offer → feedback**: a consented marketing segment receives an offer; responses feed the customer record. Needs segmentation and marketing consent.

Do not show the integration-dependent playbooks as live until they are actually wired.

## 6. Packaging and pricing recommendation

### 6.1 One subscription, two workspaces

Keep the platform subscription priced by location band plus included AI credits. Include the WhatsApp automation workspace on every plan, but do not include Meta message fees.

Why:

- The current code has no plan gating for WhatsApp, so charging separately now would require new entitlements and migration.
- Buyers already dislike another per-channel subscription; bundling the workspace increases perceived value.
- Meta fees are pass-through, so message volume does not create gross margin for BEYONDVYU.
- A separate "automation pack" can be tested later for advanced features (integrations, multi-agent inbox, chatbot flows), not for basic messaging.

### 6.2 Do not sell message credits

Do not sell WhatsApp message credits or mark up Meta fees. The business owns the WABA and pays Meta directly. This is a trust position and avoids BSP/reseller obligations.

### 6.3 Paid add-ons that are defensible later

- Integration setup for booking/POS/e-commerce/EHR.
- Multi-location onboarding and data migration.
- Advanced automation design and template copywriting.
- Extra AI capacity for reply drafting or insights.
- Priority support / security review support.

### 6.4 Price corridor

The existing public prices are far below reputation competitors and below WhatsApp platform entry prices. Validate before changing them:

- Starter: **$49** test point (current $29)
- Growth: **$99** (current $59)
- Pro: **$199** (current $99)
- Restaurant Group / multi-location: **$349-$499** (current $249)

Do not change list prices until 20-30 buyer interviews and a landing-page price test are complete. The current $29 plan cannot fund normal SMB paid acquisition; the $99-$149 zone is healthier for self-serve, and $249+ supports sales-led multi-location.

## 7. UX requirements

### 7.1 Product switcher, not feature sprawl

The sidebar should show two product groups, not a flat list of features:

- **Reputation management**: Overview, Feedback inbox, Insights, Reputation, QR & links.
- **WhatsApp automation**: WhatsApp workspace.
- **Account**: Plan & billing, Settings.

The current implementation now follows this model. Keep the workspace tabs inside WhatsApp instead of adding every tab to the global sidebar.

### 7.2 First value in under three minutes

For reputation, the first value is a working QR/link and a test feedback submission. For WhatsApp, the first value is a connected WABA and one approved template. Do not block the reputation setup on WhatsApp.

Recommended onboarding order:

1. Create business and review link.
2. Show QR/link immediately.
3. Offer optional GBP connection.
4. Offer optional WhatsApp connection after the reputation flow works.
5. Show a persistent launch checklist for each product.

### 7.3 Readiness states

The WhatsApp workspace should show real states, not generic success:

- WABA connected.
- Phone number registered.
- Meta billing/payment issue (map `131042` and `131058` to plain-language recovery).
- Template pending/approved/rejected.
- Opted-in contact exists.
- First message delivered/read (only when webhook confirms).
- Service window open/closed.
- Consent and marketing consent status.

### 7.4 Automation gallery

Show pre-built playbooks by job, not by industry label alone:

- Review request after feedback.
- Welcome after opt-in.
- Payment reminder (requires payment event).
- Appointment reminder (requires booking integration).
- Order update (requires order integration).
- Win-back offer (requires marketing consent and segment).

Each card must state the required integration and whether it is live. Do not use "one-click" language for a playbook that cannot run without data.

### 7.5 Inbox

- Manual reply first; AI assist later.
- Show the 24-hour service window and why a free-form reply is blocked.
- Show consent and opt-out.
- Show linked feedback/review/order context when available.
- Do not auto-send AI replies without a human handoff and a kill switch.

## 8. Build order

### P0 - make the current product trustworthy

1. Fix Meta billing and prove a real `DELIVERED`/`READ` message on the approved template.
2. Keep the readiness checklist and error recovery visible.
3. Remove any copy that implies appointment/order/payment automation before those triggers exist.
4. Make the two-product navigation and pricing inclusion explicit.
5. Keep the privacy review caveat and do not claim legal compliance.

### P1 - make WhatsApp automation genuinely useful without integrations

1. Template library by use case and category.
2. Campaign cost estimate before send.
3. Delivery/read/response analytics per campaign and per automation.
4. Retry policy for failed sends with clear terminal states.
5. Contact tags/segments (for consented audiences).
6. Manual reply templates/snippets in the inbox.
7. Human-assignment fields even if roles are not enforced yet.

### P2 - add integration triggers

1. Signed inbound webhook/API for external events: `appointment.created`, `appointment.completed`, `order.created`, `order.shipped`, `payment.due`, `payment.received`.
2. Event-to-template mapping with idempotency and replay protection.
3. Booking/POS/e-commerce connectors (start with one vertical and one integration).
4. Durable media storage and per-customer PDF/image upload for order confirmations, bills, prescriptions.
5. Integration health page and failure replay.

### P3 - AI and advanced automation

1. Agent-assist reply drafts inside the inbox.
2. Constrained auto-reply for low-risk intents (hours, address, parking, booking link, order-status link) with confidence threshold and human handoff.
3. AI summarization and intent classification.
4. Chatbot flows with conditions/branching.
5. Carousel sending only after per-card media upload and approved templates exist.
6. Multi-agent routing, SLAs and team permissions.

## 9. Policy guardrails

- Outbound business-initiated messages require opt-in and an approved template.
- Marketing consent is separate from service/utility consent.
- Free-form outbound only inside the 24-hour customer service window.
- Template category must match content; promotional content cannot be submitted as Utility.
- Customers must be able to opt out; marketing stop must not block necessary utility messages.
- No review gating, no incentivised reviews, no fake urgency, no "hide negative reviews."
- No AI auto-reply without disclosure, human handoff, rate limits, cost caps and a kill switch.
- No claim of `DELIVERED` or `READ` without the Meta webhook.
- No claim of legal compliance based on website copy alone; a privacy professional must review DPDP and international data-protection claims.

Sources:
- https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/opt-in
- https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/customer-service-window
- https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
- https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing

## 10. Validation plan

Before repackaging or claiming a full automation suite:

1. Run 20-30 buyer interviews: 10 reputation-led, 10 operations/WhatsApp-led, 10 multi-location or agency.
2. Ask what they currently use for appointment/order/payment follow-up and what they pay for SMS/WhatsApp.
3. Run 5 paid concierge pilots at $99-$199/month: one review-first, one WhatsApp-first.
4. Run 10 agency/POS/booking/GBP partner conversations; test a 20-30% recurring revenue share.
5. Run a Van Westendorp/Gabor-Granger price test on the two product entry points.
6. Test two landing-page offers: "recent reviews and recovered complaints" vs "replace manual WhatsApp/SMS follow-up."
7. Do not sell the second offer until the required integration or manual concierge workflow is ready.

## 11. Final recommendation

Keep the two-product model. It is supported by the market and by the different jobs buyers need done. But be precise about the current scope:

- **Reputation management** is the mature surface.
- **WhatsApp automation** is a real second surface, currently at the "template campaigns + feedback/opt-in follow-ups + inbox" stage.
- The next defensible step is not more AI copy. It is **integration-triggered workflows** for appointments, orders, and payments, plus delivery/response analytics.
- Sell the combination as **customer experience + owned follow-up channel**, not as a generic WhatsApp API or a review-only tool.
