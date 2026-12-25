import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { JsonLd } from "@/components/json-ld";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "BEYONDVYU Privacy Policy — what personal data we collect, how we use it, which providers process it, where it is hosted, how long we keep it, and how deletion and consent work. Current practices, with review status disclosed.",
  alternates: { canonical: "https://beyondvyu.com/privacy" },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 min-w-0 overflow-hidden px-4 py-10 sm:px-6 sm:py-16">
        <h1 className="mb-2 text-3xl font-bold">Privacy Policy</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Last updated: December 4, 2026
        </p>

        <div className="mb-8 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm leading-relaxed text-muted-foreground">
          <strong className="text-foreground">Review status:</strong> this policy describes our current
          practices. The Digital Personal Data Protection Rules, 2025 were notified on 13 November 2025
          and come into force in phases, with most obligations on data fiduciaries applying by 13 May
          2027. We are completing our notice, consent and retention review against those rules with a
          privacy professional. This page is not a legal compliance certification, and it does not
          replace advice for your own business.
        </div>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">1. Overview</h2>
          <p>
            BEYONDVYU (&ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;) provides customer
            feedback, review intelligence and business-improvement software. This policy explains what
            personal data we collect, why we collect it, who processes it, where it is hosted, how long
            we keep it, and how you can exercise your rights.
          </p>
          <p>
            We aim to follow the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>{" "}
            of India and other laws that apply to our users. Because our practices and provider terms
            are still being reviewed, we describe them as they are today rather than claiming a
            certification.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">2. Roles and contact</h2>
          <p>
            For account and business data, BEYONDVYU generally acts as the{" "}
            <strong>Data Fiduciary</strong> (the entity deciding why and how the data is processed). For
            customer feedback that a business collects through BEYONDVYU, the business generally
            decides the purpose and BEYONDVYU acts as a <strong>processor</strong> on the
            business&apos;s behalf. The exact role can depend on the feature and the law that applies.
          </p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>
              <strong>Privacy contact:</strong>{" "}
              <a href="mailto:privacy@beyondvyu.com" className="text-primary underline-offset-2 hover:underline">
                privacy@beyondvyu.com
              </a>
            </li>
            <li>
              <strong>Grievance Officer:</strong> contact us at privacy@beyondvyu.com. We aim to
              acknowledge complaints within 24 hours and resolve them within 30 days.
            </li>
          </ul>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">3. Personal data we collect</h2>
          <p>We collect only the data needed to provide the service:</p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>
              <strong>Account data:</strong> name, email address, phone number, and password. Passwords
              are hashed with bcrypt (cost factor 12) and are never stored in plain text.
            </li>
            <li>
              <strong>Business data:</strong> business name, address, phone number, website, industry,
              Google Place ID, Google review URL, branding settings and template text.
            </li>
            <li>
              <strong>Customer feedback data:</strong> star rating, selected answers, free-text
              comments, review drafts, touchpoint, optional customer name and optional private note.
            </li>
            <li>
              <strong>WhatsApp data:</strong> phone number, opt-in/opt-out status, message content,
              template status and delivery events when you connect your own WhatsApp Business account.
            </li>
            <li>
              <strong>Usage data:</strong> QR scans, page visits, feature interactions, review clicks,
              task activity and platform logs.
            </li>
            <li>
              <strong>AI request data:</strong> the text needed for an AI feature (for example feedback
              text, a prompt and the generated output). We redact email addresses and phone numbers
              before AI requests by default. We do not send card numbers, CVV, bank details, passwords
              or WhatsApp access tokens to AI providers.
            </li>
            <li>
              <strong>Payment data:</strong> Razorpay subscription and payment identifiers, invoice
              amount, currency, status and tax details. We never store card numbers, CVV, expiry dates
              or bank account details.
            </li>
            <li>
              <strong>Consent and deletion records:</strong> consent type, granted/withdrawn status,
              context, IP address, user agent, and deletion-request status.
            </li>
          </ul>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">4. Consent</h2>
          <p>
            We use separate consent steps rather than one blanket checkbox:
          </p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>
              <strong>Account:</strong> data-processing consent and privacy/terms acceptance are
              required at signup. Marketing email consent is optional and separate.
            </li>
            <li>
              <strong>Customer feedback:</strong> the customer must check a consent box before
              submitting feedback. The feedback is shared with the business whose flow they used.
            </li>
            <li>
              <strong>WhatsApp:</strong> the customer opts in separately. Marketing messages require a
              second, separate opt-in. A phone number typed without WhatsApp consent is not stored for
              WhatsApp.
            </li>
            <li>
              <strong>Cookies:</strong> necessary cookies are always on for authentication and
              sessions. The cookie preferences panel records optional analytics/marketing choices.
            </li>
          </ul>
          <p className="mt-3">
            You can withdraw consent at any time with the same ease as you gave it. Withdrawal does
            not affect processing carried out before withdrawal. To withdraw, use the relevant
            preference or email privacy@beyondvyu.com.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">5. Why we process data</h2>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>To create, secure and manage your account.</li>
            <li>To provide feedback collection, QR/link flows, review handoff, reply drafting and dashboards.</li>
            <li>To generate AI-assisted talking points, drafts, replies, themes, and to run the AI visibility check.</li>
            <li>To send service messages (new feedback, task reminders, owner digests) and, with separate consent, marketing messages.</li>
            <li>To produce aggregated analytics and business reports.</li>
            <li>To detect abuse, prevent fraud and maintain platform security.</li>
            <li>To comply with legal, tax and accounting obligations.</li>
          </ul>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">6. Who processes data</h2>
          <p>
            We do not sell personal data. We share only what is needed for a feature, with:
          </p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>
              <strong>Render</strong> — application hosting and PostgreSQL database, currently in the
              United States (Ohio region).
            </li>
            <li>
              <strong>Razorpay</strong> — payment processing, subscriptions and invoices. Razorpay, as
              a payment system operator, stores payment data in India per RBI requirements. We store
              only Razorpay identifiers and invoice metadata.
            </li>
            <li>
              <strong>Google</strong> — Google Business Profile / Places when you connect them, and
              Google Gemini for some AI features. Google&apos;s own terms and privacy policy apply.
            </li>
            <li>
              <strong>AI providers</strong> — depending on configuration, language and failover:
              Google Gemini, OpenRouter-routed DeepSeek, Groq, Sarvam AI and Anthropic; for the AI
              visibility check, OpenRouter-routed OpenAI, Perplexity and Google models. They receive
              the text needed for the requested output. Provider retention and training terms vary by
              plan; we do not claim that every provider is zero-retention or never trains on data.
            </li>
            <li>
              <strong>Meta / WhatsApp Business Platform</strong> — only when you connect your own
              WhatsApp Business account and a customer/owner has opted in. Message content follows
              Meta&apos;s template and data policies; per-message rates apply.
            </li>
            <li>
              <strong>SMS providers</strong> — Twilio for US numbers and our Indian DLT gateway for
              India. Phone numbers and message text are shared to deliver messages you explicitly
              send. US A2P 10DLC registration and Indian DLT registration are handled with the carrier;
              STOP/START replies are suppressed in-app.
            </li>
            <li>
              <strong>Email provider</strong> — our configured SMTP provider processes email addresses
              and message content for service and owner-digest email.
            </li>
            <li>
              <strong>Law enforcement</strong> — only when required by applicable law or valid legal
              process.
            </li>
          </ul>
          <p className="mt-3">
            We are reviewing our subprocessor contracts and will update this policy as those reviews
            are completed.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">7. Hosting and cross-border processing</h2>
          <p>
            Our application and primary database are hosted by <strong>Render in the United States
            (Ohio region)</strong>. Payment processing is handled by Razorpay, which stores payment
            data in India as required of payment system operators. AI providers, email delivery and
            some support tools may process data in other countries.
          </p>
          <p>
            The DPDP Act does not impose a blanket rule that all personal data must stay in India; it
            permits transfers except to countries the Central Government restricts. We are reviewing
            our cross-border disclosures and contractual safeguards with a privacy professional. If
            your business requires India-only hosting, contact us before signing up — the current
            production database is not in India.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">8. Security</h2>
          <p>We use practical safeguards, including:</p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>TLS for data in transit.</li>
            <li>Encryption at rest provided by our cloud database/hosting provider.</li>
            <li>Passwords hashed with bcrypt at cost factor 12.</li>
            <li>Token-based authentication with session expiry.</li>
            <li>No raw PAN, CVV or expiry stored anywhere.</li>
            <li>Content Security Policy headers configured in report-only mode.</li>
            <li>Access controls and audit logs for sensitive actions.</li>
          </ul>
          <p className="mt-3">
            No method of transmission or storage is completely secure. We do not claim that these
            measures eliminate all risk.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">9. Retention and deletion</h2>
          <p>
            We retain account and business data while the account or business is active. After a
            verified deletion request, we delete or anonymise applicable data within 30 days, except
            records we must keep for tax, fraud prevention or legal obligations. Tax and invoice
            records may be retained for the period required by applicable law; we do not state a fixed
            number of years in this policy because the requirement depends on the jurisdiction and
            record type.
          </p>
          <p>
            You can delete a business from the dashboard. The last business on an account cannot be
            deleted there; use the email request below. Account deletion is available by emailing{" "}
            <a href="mailto:privacy@beyondvyu.com" className="font-medium text-primary underline underline-offset-2">
              privacy@beyondvyu.com
            </a>
            .
          </p>
          <p>
            Meta data-deletion callbacks are recorded and expose a human-readable status page with a
            confirmation code at{" "}
            <Link href="/data-deletion" className="font-medium text-primary underline underline-offset-2">
              beyondvyu.com/data-deletion
            </Link>
            . Because we do not store a Facebook profile, a callback may return a &ldquo;no matching
            profile data&rdquo; status. WhatsApp business assets belong to the business that connected
            them.
          </p>
          <p>
            AI provider retention depends on the provider and plan. Deletion requests are propagated
            according to each provider&apos;s terms; we cannot guarantee immediate deletion from a
            third party beyond what its terms allow.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">10. Your rights</h2>
          <p>Under the DPDP Act, you have the right to:</p>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            <li>Know what personal data is collected and why.</li>
            <li>Access a summary of your personal data and processing activities.</li>
            <li>Correct inaccurate or incomplete personal data.</li>
            <li>Request erasure, subject to legal retention requirements.</li>
            <li>Lodge a grievance with our Grievance Officer.</li>
            <li>Nominate a person to manage your data in case of death or incapacity.</li>
            <li>Withdraw consent at any time, with the same ease as you gave it.</li>
          </ul>
          <p className="mt-3">
            Depending on where you live, you may also have rights under other laws. To exercise a
            right, email privacy@beyondvyu.com. We may need to verify your identity before acting. We
            aim to respond within 30 days.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">11. Cookies and tracking</h2>
          <p>
            We use necessary cookies for authentication and session management. The cookie preferences
            panel lets you record choices for optional analytics and marketing cookies. We currently do
            not load advertising trackers. If we enable optional categories, we will honour the
            preferences you saved.
          </p>
          <p>
            You can change your preferences at any time by clicking &ldquo;Cookie preferences&rdquo;
            in the footer. Necessary cookies cannot be disabled because the service cannot function
            without them.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">12. AI features and the AI visibility check</h2>
          <p>
            AI features generate reminder talking points, review drafts, owner replies, themes, and runs the
            AI visibility check. The customer or owner reviews and approves any content
            before it is posted. AI never posts to Google or another platform on anyone&apos;s behalf.
          </p>
          <p>
            We send only the text needed for the requested output. Email addresses and phone numbers
            are redacted by default. We do not send payment card data, CVV, bank details, passwords or
            WhatsApp access tokens. Provider retention and training terms vary by provider and plan;
            we do not claim that every provider is zero-retention or never trains on data.
          </p>
          <p>
            The AI visibility check sends only the customer-style questions (for example &ldquo;best
            plumber in Austin&rdquo;) through OpenRouter to OpenAI, Perplexity and Google. It does not
            send the business name, customer data or feedback. Answers vary between runs and apps;
            AI output can be wrong, so verify it before acting.
          </p>
          <p>
            Read the{" "}
            <Link href="/trust" className="font-medium text-primary underline underline-offset-2">
              AI &amp; data trust page
            </Link>{" "}
            for the provider list and current limitations.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">13. Children&apos;s data</h2>
          <p>
            Our services are not directed at children under 18. We do not knowingly collect personal
            data from children. If we become aware that a child has provided us with personal data, we
            will delete it.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">14. Changes to this policy</h2>
          <p>
            We may update this policy. Material changes will be notified by email or a platform
            notice. The &ldquo;last updated&rdquo; date at the top shows the current version.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">15. Data breach notification</h2>
          <p>
            If we become aware of a personal data breach, we will notify affected users without undue
            delay in clear language, describing what happened, its likely impact, what we are doing,
            and how to protect yourself. We will also notify the Data Protection Board of India and
            other regulators where required, within the timelines required by applicable law.
          </p>
        </section>

        <section className="mb-8 space-y-4">
          <h2 className="text-xl font-semibold">16. Grievance redressal</h2>
          <p>
            If you have a complaint about your personal data, contact our Grievance Officer at{" "}
            <a href="mailto:privacy@beyondvyu.com" className="text-primary underline-offset-2 hover:underline">
              privacy@beyondvyu.com
            </a>
            . We aim to acknowledge within 24 hours and resolve within 30 days. If you are not
            satisfied, you may complain to the Data Protection Board of India or another regulator
            that applies to you.
          </p>
        </section>
      </main>
      <MarketingFooter />

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://beyondvyu.com" },
            { "@type": "ListItem", position: 2, name: "Privacy Policy", item: "https://beyondvyu.com/privacy" },
          ],
        }}
      />
    </div>
  );
}
