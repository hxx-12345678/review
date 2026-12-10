# Transactional email (Brevo)

All app email — welcome, password reset, feedback alerts, review requests, owner digests, top-up links — goes through one delivery layer: `server/src/services/email-provider.ts`.

## Credentials

Brevo issues two different credential types. They are **not interchangeable**:

| Credential | Used for | Header / login |
| --- | --- | --- |
| API key (`xkeysib-…`) | HTTPS `POST https://api.brevo.com/v3/smtp/email` | `api-key` header |
| SMTP key (`xsmtpsib-…`) | SMTP relay on `smtp-relay.brevo.com` | SMTP password (username is the relay login shown in Brevo) |

The API path is preferred when `BREVO_API_KEY` is set because it returns a `messageId`. The SMTP path keeps working with the existing `nodemailer` dependency.

We deliberately do **not** retry a failed API call over SMTP: if Brevo accepted the message but the response was lost, a retry would send a duplicate.

## Environment

Add these to `server/.env` (never commit real values):

```bash
EMAIL_PROVIDER="auto"          # auto | brevo-api | brevo-smtp | smtp
BREVO_API_KEY=""               # API key, preferred
BREVO_SMTP_HOST="smtp-relay.brevo.com"
BREVO_SMTP_PORT=587
BREVO_SMTP_USER=""             # relay login from Brevo → SMTP & API → SMTP
BREVO_SMTP_PASS=""             # SMTP key, NOT the API key
BREVO_SENDER_EMAIL=""          # a sender or domain verified in Brevo
BREVO_SENDER_NAME="BEYONDVYU"
```

`EMAIL_PROVIDER=auto` resolves in this order:

1. `BREVO_API_KEY`
2. `BREVO_SMTP_USER` + `BREVO_SMTP_PASS`
3. legacy `SMTP_HOST` + `SMTP_USER` + `SMTP_PASS` (Gmail etc.)

Setting `EMAIL_PROVIDER` explicitly disables the silent fallback, which is useful when you want to prove Brevo is the path in use.

`BREVO_SENDER_EMAIL` must be verified in Brevo (Settings → Senders, domains & IPs). Brevo rejects unverified senders with a 400; we do not silently swap in a different address. When it is unset, the sender falls back to `SMTP_FROM`.

Placeholder values (`NEED_…`, `CHANGE_ME_…`, `your-…`) are treated as unset, so a template `.env` cannot accidentally attempt a send.

## Send a test

```bash
cd server
npm run email:test -- hempatel777@yahoo.com --dry-run   # prints provider + sender, sends nothing
npm run email:test -- hempatel777@yahoo.com             # sends one real message
```

The script prints the resolved provider and the provider `messageId`. A `201` + `messageId` means **Brevo accepted** the message. Acceptance is not inbox delivery. To confirm delivery, query Brevo's event log:

```bash
curl -sS -H "api-key: $BREVO_API_KEY" -H "accept: application/json" \
  "https://api.brevo.com/v3/smtp/statistics/events?email=hempatel777%40yahoo.com&days=2&sort=desc"
```

An `event` of `delivered` is the proof; `requests` only means the relay received it. Bounces appear as `hard_bounce` / `soft_bounce` / `blocked` with a `reason`.

## Permanently working setup (production)

The two things that break Brevo in real deployments are **IP allowlisting** and **blocked SMTP ports**. Both are fixed at the account/infra level, not in code.

1. **Send over the HTTPS API.** Keep `EMAIL_PROVIDER="auto"` (or `brevo-api`) and a valid `BREVO_API_KEY`. The API uses port 443.
2. **Do not block the API by IP.** Brevo → Security → Authorised IPs. If the list is non-empty, only those IPs can send: the API answers `401 unauthorized` and SMTP answers `525 5.7.1 Unauthorized IP address`. An empty list means no restriction. Hosted platforms like Render use dynamic egress IPs, so an allowlist there will break intermittently — leave it empty unless you have static egress.
3. **Authenticate the sending domain.** Use a sender on an authenticated domain (`beyondvyu.com` is authenticated in Brevo with DNS/DKIM). An unauthenticated sender is accepted sometimes and spam-filed later. Check with `GET /v3/senders/domains`; both `authenticated` and `verified` must be true.
4. **Render free web services cannot use SMTP at all.** Render blocks outbound ports `25`, `465` and `587` on Free instances ([changelog](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports)). Use the API, or a paid instance if you must use SMTP. The server logs a warning at boot when it is in production and not using `brevo-api`.
5. **Verify the production env vars** in the Render dashboard: `EMAIL_PROVIDER`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`. `BREVO_API_KEY` is enough; the SMTP credentials are only needed for a non-Render/local fallback.

The server prints the resolved provider and sender at boot, and prints the **names** of missing variables when email is disabled. It never logs the values.

## Checking platform status


- `GET /api/health` still covers process health and now includes `email.configured` and `email.provider` (never the sender or keys). Email is deliberately not a readiness probe, so a mail outage cannot take the app down.
- In code, `getEmailProviderStatus()` returns the provider, sender, and missing env var **names** — never values.
- Failures log `context`, `provider` and `error` only; message bodies, recipients and credentials are never logged.

## Operational limits

- Brevo's daily sending quota and per-second rate limits depend on the account plan. Check the Brevo dashboard before a large campaign; the app sends one message per recipient and does not batch.
- Review requests are one-to-one and respect the existing per-customer cooldown. Bulk marketing email is not implemented.

## Legacy Gmail / other SMTP

The old `SMTP_*` block still works and is used only when no Brevo credential is present. The previous Gmail app password in this repo was a placeholder, so no mail was actually being sent. Set `EMAIL_PROVIDER=smtp` to force the legacy path for comparison.
