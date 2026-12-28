import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Database,
  FileText,
  Globe2,
  Lock,
  MessageSquareText,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { JsonLd } from "@/components/json-ld";

export const metadata: Metadata = {
  title: "AI & Data Trust",
  description:
    "How BEYONDVYU uses AI, what customer information is processed, which third parties process it, what is stored, how deletion works, and how consent is obtained.",
  alternates: { canonical: "https://beyondvyu.com/trust" },
  openGraph: {
    title: "AI & Data Trust — BEYONDVYU",
    description:
      "A plain-language description of our AI data practices, subprocessors, retention, deletion and consent — with current limitations disclosed.",
    url: "https://beyondvyu.com/trust",
    type: "article",
  },
};

const DATA_ROWS = [
  {
    category: "Account data",
    examples: "Name, email, phone, hashed password",
    purpose: "Create and secure your account, send service email",
    recipients: "Render (hosting/database), our email delivery provider",
    retention: "While the account is active; delete or anonymise within 30 days of a verified request",
  },
  {
    category: "Business data",
    examples: "Business name, address, phone, website, Google Place ID, review URL",
    purpose: "Run the feedback flow, QR codes, review handoff and location dashboard",
    recipients: "Render, Google (only when you connect Google Business Profile or use Places)",
    retention: "While the business is active; deleted with the business",
  },
  {
    category: "Customer feedback",
    examples: "Rating, comments, review drafts, touchpoint, customer name if provided",
    purpose: "Collect feedback, generate drafts/themes, let the customer choose what to post",
    recipients: "Render; AI providers for AI features (PII redacted by default); Google only when the customer chooses to open Google",
    retention: "Until the business is deleted or a verified deletion request is completed; drafts may be deleted with the business",
  },
  {
    category: "WhatsApp data",
    examples: "Phone number, opt-in status, message content, template status",
    purpose: "Send consent-based WhatsApp messages when you connect your own WABA",
    recipients: "Meta / WhatsApp Business Platform, Render",
    retention: "Until opt-out, business deletion or a verified deletion request; Meta retains data under its own terms",
  },
  {
    category: "Payment data",
    examples: "Razorpay subscription/payment IDs, invoice amount, currency, status",
    purpose: "Billing, invoices, refunds and tax records",
    recipients: "Razorpay (payment processing), Render",
    retention: "As required by applicable tax and accounting law; no card numbers, CVV or bank details are stored by us",
  },
  {
    category: "AI request data",
    examples: "Feedback text, prompt, generated draft/reply/theme",
    purpose: "Generate talking points, replies and insights; ask AI search engines the AI visibility check questions",
    recipients: "The configured AI provider(s): Google Gemini, OpenRouter-routed DeepSeek, Groq, Sarvam AI or Anthropic",
    retention: "Provider retention depends on the provider plan; generated outputs are stored in your drafts/insights until deleted",
  },
  {
    category: "Consent records",
    examples: "Consent type, granted/withdrawn, context, IP address, user agent",
    purpose: "Demonstrate that consent was obtained and honoured",
    recipients: "Render",
    retention: "While the account is active and as needed to demonstrate compliance",
  },
  {
    category: "Deletion requests",
    examples: "Confirmation code, status, timestamps",
    purpose: "Respond to Meta and user deletion requests and expose a status page",
    recipients: "Render",
    retention: "As needed to demonstrate that the request was handled",
  },
];

const AI_PROVIDERS = [
  {
    name: "Google Gemini",
    use: "Talking points, drafts, replies, insights",
    note: "Free and paid API terms differ. Paid-tier data-use terms are not the same as free-tier terms. We are reviewing production routing.",
  },
  {
    name: "OpenRouter (DeepSeek, free models; OpenAI, Perplexity and Gemini for the visibility check)",
    use: "Failover for AI text generation; AI visibility check questions (question text only, no business or customer data)",
    note: "Retention and training terms vary by model and provider. Free models may log or use prompts under their own terms.",
  },
  {
    name: "Groq",
    use: "Failover for fast text generation",
    note: "Terms depend on the Groq plan and model used. We do not assume zero retention.",
  },
  {
    name: "Sarvam AI",
    use: "Indic-language AI tasks",
    note: "Terms depend on the Sarvam plan. We are reviewing retention and training terms.",
  },
  {
    name: "Anthropic",
    use: "Failover for AI text generation",
    note: "Terms depend on the Anthropic plan. We do not claim a zero-retention configuration unless the plan supports it.",
  },
];

export default function TrustPage() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-28 sm:px-6">
        <p className="text-xs font-bold text-primary">AI &amp; data trust</p>
        <h1 className="speakable mt-4 text-balance text-4xl font-bold tracking-tight sm:text-5xl">
          How we use AI, what we store, and how deletion works.
        </h1>
        <p className="speakable mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground">
          This page is for business owners evaluating BEYONDVYU and for anyone who wants to know what
          happens to customer feedback. It describes current practice in plain language — including
          the parts that are still being reviewed.
        </p>

        <div className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Current status: under independent privacy review</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                We are reviewing our DPDP Act and international data-protection disclosures with a
                privacy professional. The DPDP Rules, 2025 were notified on 13 November 2025 and commence
                in phases, so our notice, consent and retention review is running against that timeline.
                This page describes our current practices. It is not a legal compliance certification,
                and it does not replace advice for your own business.
              </p>
            </div>
          </div>
        </div>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ShieldCheck className="size-5 text-primary" />
            Our commitments
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              "The customer writes and approves their own review. We do not post on their behalf.",
              "Every customer gets the same Google review path. No gating, no incentives, no staff-name prompts.",
              "We do not sell personal data.",
              "We do not send card numbers, CVV, bank details, passwords or WhatsApp access tokens to AI providers.",
              "We redact email addresses and phone numbers before AI requests by default.",
              "Marketing consent is separate from account, feedback and WhatsApp consent.",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 rounded-xl border border-border/60 bg-card p-4 text-sm text-muted-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <MessageSquareText className="size-5 text-primary" />
            What AI does — and does not do
          </h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/40">
                  <th className="px-4 py-3 font-semibold">AI does</th>
                  <th className="px-4 py-3 font-semibold">AI does not</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3">Turn what the customer shared into reminder points or a short draft they edit</td>
                  <td className="px-4 py-3 text-muted-foreground">Invent experiences, names or facts the customer did not provide</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3">Draft a reply the owner can edit</td>
                  <td className="px-4 py-3 text-muted-foreground">Post a review or reply on anyone&apos;s behalf</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3">Summarise themes and recurring issues</td>
                  <td className="px-4 py-3 text-muted-foreground">Guarantee accuracy; AI output must be verified</td>
                </tr>
                <tr className="border-b border-border/40 last:border-0">
                  <td className="px-4 py-3">Estimate how AI assistants might describe the business</td>
                  <td className="px-4 py-3 text-muted-foreground">Live-poll ChatGPT, Perplexity or Google AI, or guarantee a ranking</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            AI-generated content is a suggestion. The owner or customer must review it before
            publishing. The AI visibility check reads real API answers, which can differ from the consumer apps and vary between runs.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Database className="size-5 text-primary" />
            What we process, who receives it, and how long we keep it
          </h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border/60">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 bg-muted/40">
                  <th className="px-3 py-3 font-semibold">Category</th>
                  <th className="px-3 py-3 font-semibold">Examples</th>
                  <th className="px-3 py-3 font-semibold">Purpose</th>
                  <th className="px-3 py-3 font-semibold">Recipients</th>
                  <th className="px-3 py-3 font-semibold">Retention</th>
                </tr>
              </thead>
              <tbody>
                {DATA_ROWS.map((row) => (
                  <tr key={row.category} className="border-b border-border/40 align-top last:border-0">
                    <td className="px-3 py-3 font-semibold">{row.category}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.examples}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.purpose}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.recipients}</td>
                    <td className="px-3 py-3 text-muted-foreground">{row.retention}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <FileText className="size-5 text-primary" />
            AI subprocessors
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The actual provider depends on configuration, language and failover. This table lists the
            providers the product can use. Provider terms vary by plan; we do not claim that every
            provider is zero-retention or never trains on data.
          </p>
          <div className="mt-4 space-y-3">
            {AI_PROVIDERS.map((p) => (
              <div key={p.name} className="rounded-xl border border-border/60 bg-card p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{p.name}</h3>
                  <span className="text-xs text-muted-foreground">{p.use}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{p.note}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4 text-xs leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Sensitive-data note:</strong> do not enter payment
            card data, government IDs, health records or other sensitive personal data into AI text
            fields. If you need a zero-retention AI configuration, contact us before using AI
            features with sensitive material.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Globe2 className="size-5 text-primary" />
            Hosting and cross-border processing
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Our application and primary database are hosted by Render in the United States (Ohio
            region). Payment processing is handled by Razorpay, which stores payment data in India as
            required of payment system operators. AI providers and email delivery may process data in
            other countries.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The DPDP Act does not impose a blanket rule that all personal data must stay in India; it
            permits transfers except to countries the Central Government restricts. We are reviewing
            our cross-border disclosures and contractual safeguards with a privacy professional. If
            your business requires India-only hosting, contact us before signing up — the current
            production database is not in India.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Trash2 className="size-5 text-primary" />
            Deletion and retention
          </h2>
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">Business deletion:</strong> the dashboard can delete
              a business and its related feedback, QR codes, review clicks, drafts, replies, synced
              Google reviews, tasks and settings. The last business on an account cannot be deleted
              from the dashboard.
            </p>
            <p>
              <strong className="text-foreground">Account deletion:</strong> email{" "}
              <a href="mailto:privacy@beyondvyu.com" className="font-medium text-primary underline underline-offset-2">
                privacy@beyondvyu.com
              </a>{" "}
              or{" "}
              <a href="mailto:support@beyondvyu.com" className="font-medium text-primary underline underline-offset-2">
                support@beyondvyu.com
              </a>
              . After verifying the request, we delete or anonymise applicable data within 30 days,
              except records we must keep for tax, fraud prevention or legal obligations.
            </p>
            <p>
              <strong className="text-foreground">Meta deletion callback:</strong> Meta&apos;s
              data-deletion callback is recorded and exposes a status page with a confirmation code.
              Because we do not store a Facebook profile, the callback may return a
              &ldquo;no matching profile data&rdquo; status. Business and WhatsApp assets belong to
              the business that connected them.
            </p>
            <p>
              <strong className="text-foreground">AI provider deletion:</strong> deletion requests
              are propagated according to each provider&apos;s terms. We cannot guarantee immediate
              deletion from a third-party provider beyond what its terms allow.
            </p>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Users className="size-5 text-primary" />
            How consent is obtained
          </h2>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted-foreground">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
              <span><strong className="text-foreground">Account:</strong> data-processing and privacy/terms consent are required at signup; marketing email consent is optional and separate.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
              <span><strong className="text-foreground">Customer feedback:</strong> the customer must check a consent box before submitting feedback.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
              <span><strong className="text-foreground">WhatsApp:</strong> the customer opts in separately; marketing messages require a second, separate opt-in. A phone number typed without WhatsApp consent is not stored for WhatsApp.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
              <span><strong className="text-foreground">Cookies:</strong> necessary cookies are always on for authentication and sessions. The preferences panel records analytics/marketing choices; we currently do not load advertising trackers.</span>
            </li>
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Lock className="size-5 text-primary" />
            What we do not claim
          </h2>
          <ul className="mt-4 space-y-2 text-sm leading-relaxed text-muted-foreground">
            {[
              "We do not claim that this page or our website establishes legal compliance with the DPDP Act, GDPR or any other law.",
              "We do not claim that every AI provider is zero-retention or never trains on data.",
              "We do not claim that a Google review tap proves a review was posted.",
              "We do not claim that AI visibility results match what every person sees in the ChatGPT, Perplexity or Gemini apps, or that any action guarantees a recommendation.",
              "We do not claim India-only hosting; the current production database is in the United States.",
              "We do not claim custom roles, SSO or user-level audit exports: staff access is two fixed roles (manager and read-only viewer) per location, and billing, deletion, data export and connections stay with the owner.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-12 rounded-2xl border border-border/60 bg-card p-6">
          <h2 className="text-xl font-bold tracking-tight">Questions or a deletion request?</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Email{" "}
            <a href="mailto:privacy@beyondvyu.com" className="font-medium text-primary underline underline-offset-2">
              privacy@beyondvyu.com
            </a>
            . We aim to acknowledge privacy requests within 24 hours and resolve them within 30 days.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">
              Privacy policy
            </Link>
            <Link href="/data-deletion" className="font-medium text-primary underline underline-offset-2">
              Data deletion instructions
            </Link>
            <Link href="/google-review-qr-vs-beyondvyu" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2">
              Compare the free QR
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </main>
      <MarketingFooter />

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://beyondvyu.com" },
            { "@type": "ListItem", position: 2, name: "AI & Data Trust", item: "https://beyondvyu.com/trust" },
          ],
        }}
      />
    </div>
  );
}
