# WhatsApp P2/P3 — Achievable Features, Deferred Features, and Verification

Date: 2026-12-07 (updated 2026-12-08)
Scope: the seven P2/P3 WhatsApp candidates proposed for this build.

This note separates what is implemented in code from what is deferred and what
still requires a live Meta delivery proof. It is a verification note, not a
claim that every path has been exercised against production Meta.

## What is implemented

### 1. Agent-assist reply drafts

- `POST /api/v2/whatsapp/drafts`
- Input: `{ businessId, contactId, intent? }`
- Uses the existing AI router, the business name/industry, and the last 12
  messages in the thread. Phone numbers, emails, and the customer's name are
  withheld/redacted before the prompt is sent to an external provider.
- The draft is returned to the inbox and fills the reply box. It is **never
  queued or sent automatically**.
- Consumes one existing AI credit. If no AI provider is configured, the route
  returns `503 AI_NOT_CONFIGURED` instead of inventing a draft.
- UI: “Draft with AI (1 credit)” in the Replies tab.

### 2. Constrained auto-replies

- `GET /api/v2/whatsapp/auto-reply/:businessId`
- `PUT /api/v2/whatsapp/auto-reply`
- Off by default. The owner writes every reply; the server only does
  deterministic keyword matching. There is no AI-generated auto-reply.
- Runs only inside the 24-hour customer service window and only if the contact
  has not opted out.
- Ignores `STOP`, `START`, marketing-stop messages, and messages containing
  human/complaint/refund/payment/order/medical/legal/emergency language.
- Caps auto-replies per contact per 24 hours (`maxPerDay`, default 3).
- Appends a “Reply HUMAN” handoff line (or the owner’s escalation phone/email)
  when enabled, because Meta requires a clear escalation path for automated
  business messages.
- UI: Auto-replies tab with per-intent keywords, owner-written reply, handoff
  line, daily cap, and escalation contact.

### 3. Carousel sending (image cards)

- Per-card media is supported in the single-recipient send path.
- The UI shows one upload control per card, requires a JPG/PNG up to 5 MB, and
  uploads each card to Meta at send time.
- Server payload:
  `components: [{ type: "body", ... }, { type: "carousel", cards: [{ card_index, components: [{ type: "header", parameters: [{ type: "image", image: { id } }] }, ...] }] }]`
- Explicitly rejected with clear errors:
  - video cards (`CAROUSEL_VIDEO_NOT_SUPPORTED`),
  - card bodies with variables (`CAROUSEL_CARD_VARIABLES_NOT_SUPPORTED`),
  - URL buttons with variables (`CAROUSEL_URL_VARIABLE_NOT_SUPPORTED`),
  - a missing/extra card image (`CAROUSEL_MEDIA_COUNT_MISMATCH`).
- Carousel template **creation** is still not in-app because Meta requires
  resumable-upload asset handles. Only sending an already-approved carousel is
  supported.
- Campaigns, automation rules, and event mappings can carry carousel media,
  but the send composer currently uses individual sends for carousels.

### 4. Durable media storage

- New `WhatsAppMediaAsset` table and `whatsapp.media.ts`.
- Stores JPG/PNG (5 MB max) and PDF (100 MB max) under
  `WHATSAPP_MEDIA_DIR`, or `server/uploads/whatsapp` when unset.
- Meta media IDs expire after 30 days, so the stored bytes are re-uploaded for a
  fresh media ID at every send. We never rely on a cached Meta ID.
- `GET/POST/DELETE /api/v2/whatsapp/media-assets...`
- UI: Media library inside the Integrations tab. An upload can be linked to a
  customer, the asset ID is shown and copyable, and a warning appears when the
  storage directory is not configured. Linking a file to a customer is a
  convenience for finding per-customer PDFs; the external integration still
  references the asset by ID in `data.mediaAssetId`.

**Production durability requires a mounted persistent disk.** A container-local
directory is not durable across a Render redeploy. Set `WHATSAPP_MEDIA_DIR` to
the mount path and attach a persistent disk. The code and UI say this openly.

### 5. Signed event-to-template mapping with idempotency

- `POST /api/v2/whatsapp/events` (raw body, registered before
  `express.json()`).
- Headers:
  - `x-beyondvyu-source`: event source ID
  - `x-beyondvyu-event-id`: caller idempotency key
  - `x-beyondvyu-timestamp`: Unix seconds
  - `x-beyondvyu-signature`: HMAC-SHA256 of `${timestamp}.${rawBody}`,
    hex, with optional `sha256=` prefix
- Rejects timestamps outside a 5-minute window and invalid signatures.
- `(businessId, eventId)` is a unique idempotency ledger. A retried event with
  the same key does not send twice. Reusing the same key with a different
  payload is rejected with `EVENT_ID_PAYLOAD_MISMATCH`.
- A `PROCESSING` claim prevents two concurrent deliveries from creating two
  automation rows. A claim older than 15 minutes is treated as a crashed worker
  and can be reclaimed by a retry with the same idempotency key.
- Requires an existing contact with `consentStatus = OPTED_IN`. It never grants
  consent on behalf of a third-party integration. Marketing templates also
  require separate marketing consent.
- `contact.phone` must be an Indian or US number in international form (for
  example `+919876543210` or `+15125550199`). The current normalizer only
  supports those two countries; other countries are rejected rather than
  guessed.
- Maps body/header variables from `EVENT` payload paths (`data.orderId`,
  `contact.name`), `TEXT` literals, or `TOKEN`s (`CUSTOMER_NAME`,
  `BUSINESS_NAME`, `REVIEW_URL`, `DATE`).
- A mapping can attach a stored image/PDF asset. When the mapping has no asset,
  an event may supply `data.mediaAssetId` for a per-customer document, as long
  as the asset belongs to the business and has the right type. An event cannot
  override a mapping's default asset.
- Skipped reasons are explicit: `NO_MAPPING`, `CONTACT_NOT_FOUND`,
  `CONSENT_REQUIRED`, `MARKETING_OPT_OUT`, `TEMPLATE_NOT_APPROVED`,
  `VARIABLE_VALUE_MISSING`, `MEDIA_REQUIRED`, `MEDIA_TYPE_MISMATCH`.
- UI: Integrations tab with source creation/rotation, mappings, media library,
  event log, and a signed test-event form. The secret is shown once.

### 6. CSV / Excel event import

- `POST /api/v2/whatsapp/events/import` (authenticated, multipart `file` +
  `businessId`). Add `?dryRun=true` to validate and preview without importing.
- Accepts `.csv`, `.tsv`, and `.xlsx` up to 5 MB. Old binary `.xls` files are
  rejected with a message to save as `.xlsx` or CSV. The server uses
  `read-excel-file` for `.xlsx`; CSV/TSV is parsed by a quoting-aware parser
  (quoted commas, escaped quotes, CRLF, BOM, comma/tab/semicolon detection).
- Up to 200 non-empty data rows and 30 extra data columns per file. The current
  normalizer still accepts only Indian and US numbers.
- Required columns: `event_type` and `phone`. Optional `event_id`. Every other
  column becomes `data.<column>` (for example, `order_id` becomes
  `data.order_id`). Header aliases such as `phone_number` and `event` are
  accepted; spaces and punctuation in other headers are normalized to
  underscores so the mapping path is predictable.
- The import creates a dedicated **“CSV / Excel import”** event source
  automatically. No signing secret is needed by the owner for this path; the
  import signs each row internally and calls the same `handleExternalEvent`
  pipeline.
- Consent, contact existence, mapping selection, marketing consent, template
  approval, media requirements, idempotency, and the 24-hour service window are
  unchanged. The import never grants consent.
- A blank `event_id` becomes a deterministic `csv_<hash>` key based on the
  business, event type, normalized phone, and sorted data. Re-importing the same
  row does not send twice. To send a repeated reminder, include an explicit
  `event_id` with a new value.
- Import attempts are capped at 10 per 10 minutes per IP. Actual sends are paced
  by the automation worker and still require a delivery webhook before they count
  as delivered.
- UI: the first card in the Integrations tab. Download a CSV template, choose a
  file, see a dry-run preview (event type, phone, saved contact/consent status,
  mapping status, data keys, and row errors), then confirm the import. The result
  shows queued, duplicate, skipped, failed, and invalid-row counts.

## Explicitly deferred

### Full chatbot flows with conditions and branching

Not implemented. This needs a flow builder, a durable state machine, interactive
list/button reply handling, and a way to resume a conversation after a restart.
WhatsApp Flows are native JSON forms, not a general branching engine, and the
existing `whatsapp-flows.tsx` is the platform page, not a flow builder. Adding a
half-built branching engine would overstate what the product does.

### Multi-agent routing and team permissions

Not implemented. Only the `teamSeats` billing field exists. Real routing needs
cross-cutting RBAC, business-scoped membership, assignment state, presence, and
audit rules. Meta Conversation Routing is not a substitute for in-app roles.
Do not claim team roles or agent assignment until this is built.

### Direct booking/POS/e-commerce connectors

Not implemented. The signed event API plus CSV/Excel import is the approved
substitute. The event API does not imply live connectors.

### Appointment/order/payment automation triggers

Still not implemented as native triggers. `AUTOMATION_TRIGGERS` contains only
`FEEDBACK_RECEIVED` and `OPT_IN_RECEIVED`. An external system can send an event
for an appointment/order, but the product must not claim those triggers are
built in.

## Migration and production steps

1. The migration is
   `server/prisma/migrations/20261207000000_whatsapp_p2_events_media_autoreply/`.
   It was generated from migration history with a shadow database because the
   local `ActivityLog` schema drift blocked `migrate dev`. The drift was fixed in
   the Prisma schema (`onDelete: SetNull`, matching the existing migration), so
   the generated SQL contains only the P2 changes.
2. Locally applied with `npx prisma migrate deploy` and `npx prisma generate`.
3. Production: confirm the Render service start command runs
   `prisma migrate deploy` (the repo’s `render:start` does), then deploy. If the
   start command does not run migrations, apply the migration manually before
   starting the new code.
4. Attach a persistent disk for `WHATSAPP_MEDIA_DIR` before promising durable
   per-customer PDFs in production.
5. Existing approved templates, WABA connection, and webhook subscription are
   unchanged.

## Verification performed

- Server `npx tsc --noEmit`: passed.
- Client `npx tsc --noEmit`: passed.
- Server full `npm test`: passed, including WhatsApp unit tests.
- Client `npm run build`: passed, 48 routes.
- Local Prisma migration applied successfully; `prisma migrate status` is clean.
- New unit coverage: carousel payloads, video-card rejection, HMAC signature
  format, event variable validation, auto-reply normalization, escalation
  keyword detection, intent preference, default-off owner-written auto-reply
  rules, media path/filename safety, CSV quoted-field/CRLF/BOM parsing,
  deterministic import event IDs, header aliases, and invalid-phone row errors.
- A generated `.xlsx` was read through `read-excel-file` and parsed correctly.
- The local preview/import pipeline was exercised against the local database:
  the import source was created, the HMAC path ran, an unmapped event was
  skipped with `NO_MAPPING`, and the test event/source were cleaned up.
- The WhatsApp page summary was corrected: carousel sending, stored media, AI
  drafts, constrained auto-replies, and CSV/Excel import are listed as live;
  autonomous chat, in-app carousel/template creation, and direct connectors
  remain explicitly out of scope.

### Production deployment check (2026-12-07)

- `main` was pushed through `3335bc7b88d26ba1f0e7280ca7ee1f2c8ac66730`.
- Render served that commit at `https://review-ewye.onrender.com`; `/api/health`
  returned `200` with `"commit":"3335bc7b88d26ba1f0e7280ca7ee1f2c8ac66730"`.
- An unauthenticated signed-event probe with an unknown source returned
  `401 UNKNOWN_EVENT_SOURCE` (not a 500), and the response carried
  `ratelimit-limit: 300`. That confirms the new event route, the event rate
  limiter, and the `WhatsAppEventSource` table exist in production. Because the
  migration is one SQL file and the service started successfully, the other P2
  tables were created by the same migration.
- The Render dashboard start command was not directly visible from this
  environment. The observed behavior is consistent with `render:start`
  (`npx prisma migrate deploy && node dist/index.js`), but the dashboard setting
  itself still needs a human confirmation.
- No authenticated production smoke test or real WhatsApp send has been run.
  This is deployment evidence, not delivery proof.

### Production deployment check (2026-12-08)

- `main` was pushed through
  `a2b08621389f7d72a6cb06e19a678bea1b708b23`.
- Render served that commit at `https://review-ewye.onrender.com`; `/api/health`
  returned `200` with `"commit":"a2b08621389f7d72a6cb06e19a678bea1b708b23"`.
- An unauthenticated multipart `POST /api/v2/whatsapp/events/import` returned
  `401 {"error":"Authentication required"}` (not `404`). That proves the new
  import route is deployed and auth-gated. The response carried the general API
  limiter headers (`ratelimit-limit: 100`); the import-specific limiter runs
  after `authRequired`, so it was not observable without a session.
- A headerless `POST /api/v2/whatsapp/events` still returned
  `401 INVALID_EVENT_SIGNATURE` with `ratelimit-limit: 300`, so the raw-body
  public event route and its limiter were not regressed by the new route.
- No authenticated production import or real WhatsApp send was run. This is
  route/deployment evidence, not import or delivery proof.

## Still blocked / not proven

- Real WhatsApp delivery is still blocked by Meta `131042`
  payment/eligibility on WABA `4276029909196375`. Until a message reaches
  `DELIVERED` or `READ` in the webhook, do not claim delivery proof.
- The authenticated production smoke test for media upload, drafts, auto-reply,
  mappings, CSV/Excel import, and real sends has not been run. The
  unauthenticated event-source probe only proves the route and table exist.
- The CSV/Excel import source stores a signing secret encrypted with
  `TOKEN_ENCRYPTION_KEY`, even though the owner never sees it. Rotating that key
  affects the import source as well as webhook sources.
- `WHATSAPP_MEDIA_DIR` is not configured in production yet, so durable media is
  not production-proven.
- The exposed production database password and `TOKEN_ENCRYPTION_KEY` still need
  rotation. Event source signing secrets are encrypted with
  `TOKEN_ENCRYPTION_KEY`, so rotate it before treating those secrets as safe.
- The compulsory test account `cptjacksprw@gmail.com` must have its posted
  password changed and never reused.
- Business Verification is `not_verified`; `whatsapp_business_management` API
  test calls are incomplete.
- Sales demo remains blocked until all 19 journeys in
  `docs/SALES-DEMO-VERIFICATION.md` pass.
- Google review-post attribution is still not implemented; only review taps and
  GBP-synced reviews exist.
- US SMS opt-out suppression, A2P 10DLC, and U.S. sales-tax handling remain
  out of scope.
