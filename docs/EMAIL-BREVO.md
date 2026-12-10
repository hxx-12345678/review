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

The script prints the resolved provider and the provider `messageId`. A `201` + `messageId` means **Brevo accepted** the message. It is not proof of inbox delivery. Confirm the real outcome in Brevo → Transactional → Logs (delivered / bounced / blocked), or check the provider-side event.

## Checking platform status

- `GET /api/health` still covers process health; email is deliberately not a readiness probe (a mail outage should not take the app down).
- In code, `getEmailProviderStatus()` returns the provider, sender, and missing env var **names** — never values.
- Failures log `context`, `provider` and `error` only; message bodies, recipients and credentials are never logged.

## Operational limits

- Brevo's daily sending quota and per-second rate limits depend on the account plan. Check the Brevo dashboard before a large campaign; the app sends one message per recipient and does not batch.
- Review requests are one-to-one and respect the existing per-customer cooldown. Bulk marketing email is not implemented.

## Legacy Gmail / other SMTP

The old `SMTP_*` block still works and is used only when no Brevo credential is present. The previous Gmail app password in this repo was a placeholder, so no mail was actually being sent. Set `EMAIL_PROVIDER=smtp` to force the legacy path for comparison.
