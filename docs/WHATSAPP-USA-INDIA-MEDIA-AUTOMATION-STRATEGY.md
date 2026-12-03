# WhatsApp in the USA and India: Media, Automation, and Product Strategy

**Status:** research + implementation notes
**Last verified:** 3 December 2026
**Scope:** WhatsApp Business Platform (Cloud API), BEYONDVYU's current app, and the media/automation gap between what the UI promised and what the code actually does.

> This document separates three things that were previously mixed together:
>
> 1. **What Meta officially supports.**
> 2. **What this app actually implements today.**
> 3. **What should be built next, in what order, and what must not be claimed until it is tested.**

---

## 1. Executive summary

- WhatsApp is a **template-first, opt-in, per-message-paid** channel. It is not a free broadcast tool and it is not a replacement for SMS or email.
- **India** is a high-WhatsApp-adoption, price-sensitive market where WhatsApp can be the primary customer channel for clinics, salons, restaurants, and local retail.
- **The USA** is a lower-WhatsApp-adoption, SMS-first market. WhatsApp should be an **optional secondary channel**, not the default. A US product that forces WhatsApp will lose most local businesses.
- **Static media automation is feasible today.** A business can attach one public HTTPS PDF or image to a scheduled follow-up. This covers menus, brochures, aftercare guides, catalogs, price lists, and offer posters.
- **Per-customer media is not feasible without an integration.** A different bill, prescription, or order PDF for every customer requires the order/EHR system to generate the file and the app to upload a fresh media ID at send time.
- **Carousels are not implemented and must stay rejected** until the app can upload one image/video per card and store the approved card structure. Meta carousel templates are marketing-only and require 2–10 cards.
- The app currently supports **text templates, text replies inside the 24-hour service window, and manual media-template sends with a per-recipient file**. It does not support catalogs, button payloads, or arbitrary photo collections.

---

## 2. Verified Meta facts (with sources)

| Fact | What the official documentation says | Source |
|---|---|---|
| Template categories | Marketing = promotional objectives. Utility = transactional/informational follow-up to a user action. Authentication = identity verification. | [Template categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization) |
| Opt-in is mandatory | Businesses must obtain opt-in before messaging. Opt-in can be general, but must clearly name the business and the communication. Separate opt-in by category is recommended. | [Get opt-in](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in) |
| 24-hour service window | Non-template messages can only be sent while the customer service window is open. Outside it, only template messages can reach the user. The window resets with each user message. | [Pricing / CSW](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) |
| Per-message pricing | Meta charges per **delivered** message, by category and recipient market. User-to-business messages are free. Utility/authentication have volume tiers. Marketing rates are fixed on Cloud API. | [Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) |
| Service-message free tier | From 1 Oct 2026, each business phone number gets **1,000 free service messages per month**, reset monthly, no rollover. After that, service messages are charged. Without a payment method, delivery stops after the free tier. | [Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) |
| Media size limits | Image: 5 MB (JPEG/PNG/static WebP). Video/audio: 16 MB. Document: 100 MB (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT). | [Media](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media) |
| Media ID lifetime | Uploaded media IDs expire after 30 days. Webhook media IDs expire after 7 days. Media URLs expire after 5 minutes. | [Media](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media) |
| Media-card carousel templates | Marketing-only. 2–10 cards. Each card has an image or video header. All cards must use the same components. Per-card media is supplied at send time. | [Media card carousel templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/media-card-carousel-templates) |
| Interactive media carousel | 2–10 cards, image/video header, card body optional, one URL button or one or more quick replies. This is a **service-window message**, not a template broadcast. | [Interactive media carousel](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-media-carousel-messages) |
| Messaging limits | Limits are portfolio-level and count **unique users outside the service window** in a moving 24-hour period. New portfolios start at 250 and scale to 2,000 / 10,000 / 100,000 / unlimited. | [Messaging limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits) |
| App Review proof | Messaging permissions require a video showing the app sending a message **and** the WhatsApp client receiving it. Management permissions require a separate video showing the management flow. | [App Review](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review) |

### What this means commercially

- The business pays Meta directly. BEYONDVYU must not bundle, mark up, or absorb Meta fees.
- Every outbound template needs an approved template and opt-in.
- Marketing consent must be separate from transactional consent.
- A "free WhatsApp blast" claim is false and will cause account quality problems.

---

## 3. What the app actually does today

| Capability | Current state | Evidence / guard |
|---|---|---|
| Send approved text template | **Yes** | `sendTemplateToContact` + per-business connection |
| Reply inside the 24-hour window | **Yes** | Text replies on an open service window |
| Create text templates in-app | **Yes** | Template manager submit flow |
| Create IMAGE/DOCUMENT templates in-app | **No, deliberately blocked** | `MEDIA_TEMPLATE_MANAGER_ONLY` |
| Send a synced IMAGE/DOCUMENT template manually | **Yes, if the template is approved and a file is attached** | `buildSendComponents` media header path |
| Automate a static PDF/image follow-up | **Yes (new)** | `WhatsAppAutomationRule.mediaUrl` + static form |
| Automate a different PDF per customer | **No** | Requires order/EHR integration and per-send upload |
| Carousel templates | **No, rejected** | `CAROUSEL_NOT_SUPPORTED`, `CAROUSEL_AUTOMATION_NOT_SUPPORTED`, `CAROUSEL_CAMPAIGN_NOT_SUPPORTED` |
| Catalogs / product messages | **No** | Not implemented |
| Button payloads / quick replies | **No** | Not implemented |
| Arbitrary photo collection | **No** | Not implemented |
| Broadcast to a segment | **Text templates only** | Media and carousel broadcasts rejected |
| Automation triggers | **2 real triggers only** | `FEEDBACK_RECEIVED`, `OPT_IN_RECEIVED` |
| Appointment/order/prescription/festival triggers | **Not emitted** | Removed from UI and route enum |

### Important distinction

The app can send **one** media template to **one** recipient manually. That is not the same as media automation, and it is not a photo collection.

---

## 4. USA vs India

### 4.1 Channel reality

| Dimension | India | USA |
|---|---|---|
| WhatsApp role | Primary or co-primary channel for local businesses | Optional secondary channel |
| Default fallback | SMS / phone / in-person | SMS / email / phone |
| Customer expectation | Quick replies, order updates, offers on WhatsApp | Appointment reminders and transactional SMS; WhatsApp only if the customer already uses it |
| Price sensitivity | High; Meta per-message fees matter at small ticket sizes | Moderate; convenience and compliance matter more |
| Consent culture | Opt-in at counter/QR is common | Written/electronic opt-in and TCPA discipline are essential |
| Language | English + Hindi + regional languages | English + Spanish; locale-aware dates and currency |
| Payment | UPI/Razorpay common | Cards, ACH, Apple/Google Pay; sales tax |
| Data | DPDP Act 2023; RBI payment-data localization | State privacy laws; FTC Act; TCPA; no single federal privacy law |

### 4.2 Product implications

**India**
- WhatsApp-first onboarding is reasonable.
- QR-code opt-in at the counter is a strong acquisition loop.
- Static PDFs (menu, price list, aftercare) are high-value and cheap.
- Per-message Meta fees must be visible and passed through.
- INR pricing and India-region payment data storage are required.

**USA**
- SMS must remain the default reminder channel.
- WhatsApp should be offered as an opt-in "preferred channel" only.
- The product must support STOP/HELP and consent records for SMS.
- A2P 10DLC brand/campaign registration is required for US SMS; it is not implemented today.
- US sales tax and a US merchant-of-record strategy are unresolved.
- Do not market "free WhatsApp" or "unlimited broadcasts."

### 4.3 US adoption context

Pew Research Center's 2026 social-media fact sheet reports that **33% of US adults use WhatsApp**. That is large enough to justify an optional channel, but not large enough to make WhatsApp the default for US local businesses. SMS remains the universal fallback.

Source: [Pew Research Center — Social Media Fact Sheet](https://www.pewresearch.org/internet/fact-sheet/social-media/).

---

## 5. Industry use cases

### Dentists / clinics
- **Feasible now:** appointment reminder text template, post-visit feedback request, static aftercare PDF, clinic brochure, map/location link.
- **Needs integration:** per-patient prescription PDF, treatment plan, invoice.
- **Compliance:** clinical content is sensitive; keep it generic, obtain consent, and never put diagnosis details in a template variable without a lawful basis.

### Restaurants
- **Feasible now:** menu PDF, offer poster, feedback request, reservation reminder, location link.
- **Needs integration:** per-order bill PDF, live order status.
- **Compliance:** marketing templates require marketing opt-in; do not message people who only opted in for order updates.

### Salons / spas
- **Feasible now:** aftercare guide PDF, price list, booking reminder, feedback request, before/after image (with consent).
- **Needs integration:** per-customer package balance or invoice.
- **Compliance:** before/after photos need explicit image consent.

### Retail
- **Feasible now:** catalog PDF, offer poster, order-ready text, feedback request, store location.
- **Needs integration:** per-order invoice, delivery tracking, product carousel.
- **Compliance:** no fake urgency, no invented discounts, no review gating.

### Services (home services, auto, education)
- **Feasible now:** quote PDF, service checklist, appointment reminder, feedback request.
- **Needs integration:** per-job invoice, job status, technician assignment.
- **Compliance:** TCPA for US SMS; consent for WhatsApp.

### Cross-industry rule

If the media is **the same for every customer**, static automation works.
If the media is **different for every customer**, it needs an integration and durable storage.

---

## 6. Media architecture: what to build, in order

### Phase 1 — Static media automation (implemented)

**Use case:** menu, brochure, aftercare guide, catalog, price list, offer poster.

**Data model:**
- `WhatsAppAutomationRule.mediaUrl`, `mediaType`, `mediaFilename`
- `WhatsAppAutomation.mediaUrl`, `mediaType`, `mediaFilename`

**Rules:**
- Only public `https://` URLs.
- Template must have an IMAGE or DOCUMENT header.
- Body variables are fixed text values shared by every recipient.
- The same file is sent to everyone.

**What it does not do:** personalize the file or the body per customer.

### Phase 2 — Per-card carousel uploader (not implemented)

**Prerequisites:**
1. A synced, approved Meta carousel template (created in WhatsApp Manager).
2. Upload one image/video per card via `POST /PHONE_NUMBER_ID/media`.
3. Store card media IDs and send a `carousel` component with `card_index` and per-card parameters.
4. Handle the fact that media IDs expire after 30 days.

**Do not enable this until a real carousel is delivered to a WhatsApp client.**

### Phase 3 — Dynamic per-customer documents (not implemented)

**Prerequisites:**
1. An order/appointment/EHR integration contract.
2. A PDF generator (invoice, prescription, receipt).
3. Durable object storage with signed URLs.
4. Upload to Meta at send time (or a controlled cache with expiry).
5. Idempotency and audit logs.

**Until then:** per-customer bills and prescriptions must be sent manually, or through the business's existing system.

### Photo collections: what is actually possible

There is no "photo collection template" primitive on the WhatsApp Business Platform. The realistic options are:

| Option | What it is | Constraints |
|---|---|---|
| Carousel template | One message with 2–10 image/video cards | Marketing-only; approved template; one media per card at send time |
| Interactive carousel | One service-window message with 2–10 cards | Only inside the 24-hour window; not a template |
| Multiple image messages | Several separate image messages | Only inside the 24-hour window; not one message; no template |
| Catalog PDF | One document with many photos | Static; no per-photo buttons |
| Catalog / product messages | Meta catalog integration | Not implemented; requires product catalog sync |

**Recommendation:** ship static PDF catalogs now, then the carousel uploader. Do not promise "send a photo collection" until one of these paths is actually delivered and tested.

---

## 7. Pricing and unit economics

Meta charges **per delivered message**, by category and market. The business owns the WABA and pays Meta directly. BEYONDVYU should charge for software, not for messages.

### Recommended packaging

| Plan | Who it is for | What it includes |
|---|---|---|
| Starter | Single-location clinic/salon/restaurant | 1 WhatsApp number, text templates, static media automation, feedback flow |
| Growth | Multi-location or higher volume | More contacts, campaign scheduling, static media library, role controls |
| Pro | Retail/services with integrations | API/webhooks, dynamic document integration, carousel (when shipped), priority support |

### Pricing rules

- Show Meta fees separately and link to Meta's rate card.
- Never say "free WhatsApp messages."
- Never absorb Meta fees silently.
- In India, bill in INR and keep payment data in India.
- In the USA, resolve sales tax and merchant-of-record before charging.

Source for rates: [Meta WhatsApp pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing).

---

## 8. Compliance

### Meta / WhatsApp
- Opt-in before messaging.
- Separate marketing opt-in.
- Honor opt-out keywords.
- Approved templates for outbound.
- No fake or misleading content.
- No review gating.

### US — FTC fake-review rule
The FTC's 2024 rule bans creating, buying, selling, or using fake reviews; it also targets review suppression and incentives conditioned on positive reviews. Do not:
- offer a discount only for a 5-star review,
- hide or delay negative reviews,
- write reviews on behalf of customers,
- pay for reviews.

Source: [FTC final rule on fake reviews](https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials).

### US — Google Maps
Google prohibits fake engagement, incentivized reviews, and review gating. A business may ask for a review, but must not filter by rating or reward positivity.

Source: [Google Maps prohibited and restricted content](https://support.google.com/contributionpolicy/answer/7400114).

### US — TCPA / SMS
US application-to-person SMS requires consent, STOP/HELP handling, and A2P 10DLC brand/campaign registration through a carrier-approved provider. A2P 10DLC is a **carrier standard**, while TCPA is the legal consent regime. The current app does not implement 10DLC registration or SMS STOP suppression, so **do not sell US SMS as ready**.

Source: [Twilio — A2P 10DLC](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc).

### India — DPDP Act 2023
Collect only what is needed, state the purpose, honor withdrawal, and protect personal data. Health information needs extra care.

### India — RBI data localization
Payment data must be stored in India. Production currently runs on an Ohio Postgres host. This is a real compliance gap, not a cosmetic one.

---

## 9. Prioritized build tickets

### P0 — truth and safety
1. Remove fabricated delivery/activity rows and scratch scripts.
2. Rotate exposed production DB credentials and `TOKEN_ENCRYPTION_KEY`.
3. Change the posted test-account password.
4. Make the India-region guard fail closed only after the DB is migrated.
5. Add US SMS STOP/HELP suppression and an explicit consent gate.

### P1 — make media genuinely useful
6. Ship the static media automation UI and migration (done in this change set).
7. Add a media library with HTTPS URL validation and file-size guidance.
8. Add a "test send to my number" flow that records real `DELIVERED`/`READ` webhooks.
9. Create and sync one real PDF template and one real image template in WhatsApp Manager.
10. Prove a manual PDF send to a real WhatsApp client.

### P2 — carousel and catalogs
11. Build the per-card media uploader.
12. Send a real carousel template with per-card media IDs.
13. Add catalog/product-card support only after carousel is proven.

### P3 — dynamic documents
14. Define the order/appointment/EHR integration contract.
15. Add PDF generation and durable storage.
16. Add idempotent, audited per-customer document sends.

### P4 — USA market readiness
17. Implement A2P 10DLC registration status and STOP/HELP.
18. Add US sales-tax handling.
19. Resolve the US merchant-of-record/payment processor.
20. Add Spanish locale and US date/currency formatting.

---

## 10. What not to claim

Until each item is proven with a real send to a real WhatsApp client:

- "Fully automated WhatsApp."
- "Send unlimited messages."
- "Free WhatsApp messages."
- "AI writes and sends offers for you."
- "Carousel/photo collection support."
- "Automatic bills/prescriptions per customer."
- "Guaranteed 5-star reviews."
- "Stop negative reviews."
- "Works in the USA out of the box."

The app should say what it does: **approved templates, consented contacts, and a real delivery status from Meta.**

---

## 11. Sources

### Meta / WhatsApp
- [Template categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization)
- [Get opt-in](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in)
- [Pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Messaging limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits)
- [Media](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media)
- [Media card carousel templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/media-card-carousel-templates)
- [Interactive media carousel messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/interactive-media-carousel-messages)
- [App Review](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/app-review)

### US regulation and platform policy
- [FTC fake reviews rule](https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials)
- [Google Maps prohibited content](https://support.google.com/contributionpolicy/answer/7400114)
- [Pew Research — Social Media Fact Sheet](https://www.pewresearch.org/internet/fact-sheet/social-media/)
- [Twilio — A2P 10DLC registration](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc)

### India
- [Digital Personal Data Protection Act, 2023 (India Code)](https://indiacode.gov.in/handle/123456789/496508)
- [RBI — Storage of Payment System Data (6 April 2018)](https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=11244)

---

## 12. Open questions that block the next milestone

1. **Meta billing:** WABA `4276029909196375` must have a working payment method and a confirmed currency before any real delivery test. The app's `paymentMethodConfirmedAt` is not proof.
2. **Real number:** `+1 555-822-4635` is a 555 test number, not the business's production number. A real business number is needed for a credible App Review video.
3. **Business verification:** the portfolio is `not_verified`. Advanced access and Tech Provider status may remain blocked.
4. **US SMS:** no STOP/HELP, no 10DLC, no consent gate.
5. **India DB:** production Postgres is in Ohio, not India.

Until #1 and #2 are resolved, no App Review video can honestly show a delivered client message.
