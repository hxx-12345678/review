import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Database,
  Languages,
  MessageSquareText,
  Minus,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/json-ld";
import { pricingFaqAnswer } from "@/lib/regional-pricing"

export const metadata: Metadata = {
  title: "Google's Free Review QR vs BeyondVyu — Customer Journey Comparison",
  description:
    "Google gives you a review destination. BeyondVyu adds the guided multilingual customer journey, feedback intelligence, complaint workflow and location comparison. See the six differences — and what the current version does and doesn't do.",
  alternates: { canonical: "https://beyondvyu.com/google-review-qr-vs-beyondvyu" },
  openGraph: {
    title: "Google's Free Review QR vs BeyondVyu",
    description:
      "A free QR is a destination. BeyondVyu builds the customer journey, feedback intelligence and improvement workflow around it — with an honest look at current limits.",
    url: "https://beyondvyu.com/google-review-qr-vs-beyondvyu",
    type: "article",
  },
};

const ROWS: {
  label: string;
  google: string;
  vyu: string;
  googleIcon: "direct" | "none";
}[] = [
  {
    label: "Customer journey",
    google: "Direct review destination",
    vyu: "Guided customer journey",
    googleIcon: "direct",
  },
  {
    label: "Feedback",
    google: "No feedback intelligence",
    vyu: "Feedback collection",
    googleIcon: "none",
  },
  {
    label: "Analytics",
    google: "No touchpoint funnel",
    vyu: "Journey analytics",
    googleIcon: "none",
  },
  {
    label: "Language",
    google: "No multilingual guided flow",
    vyu: "Multilingual experience",
    googleIcon: "none",
  },
  {
    label: "Complaints",
    google: "No operational complaint workflow",
    vyu: "Feedback-to-improvement potential",
    googleIcon: "none",
  },
  {
    label: "Insights",
    google: "No dedicated business insights",
    vyu: "Business intelligence",
    googleIcon: "none",
  },
];

const MEASURED = [
  "QR scans and visits",
  "Feedback starts and submissions",
  "Google review taps (clicks to Google)",
  "Synced Google reviews when your Google Business Profile is connected",
  "Rating trend and review velocity per location",
  "Recurring praise and complaint themes",
  "Issues created, resolved, overdue and recurring",
  "Resolution rate and differences between locations",
];

const NOT_CLAIMED = [
  "A Google review tap is not proof that a review was posted.",
  "We do not attribute a posted Google review to a specific feedback record unless it is synced back through your connected Google Business Profile.",
  "The AI visibility check reads real ChatGPT, Perplexity and Gemini API answers; the consumer apps can answer differently, so it is a direction, not a ranking guarantee.",
  "Staff access is two fixed roles per location (manager and read-only viewer); there are no custom roles or SSO.",
  "US SMS A2P 10DLC Brand + Campaign registration happens in your Twilio account, not in-app; STOP/START suppression is handled in-app.",
  "US sales tax is not calculated or collected in-app.",
  "Dynamic per-customer PDFs (for example bills or prescriptions) need an order/EHR integration.",
  "WhatsApp carousel templates need per-card media upload and are not available yet.",
];

export default function Page() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <MarketingHeader />
      <main className="flex-1 min-w-0 pt-16">
        <section className="mx-auto w-full max-w-5xl px-4 py-16 sm:px-6 sm:py-24">
          <p className="text-xs font-bold text-primary">
            The question every owner asks
          </p>
          <h1 className="speakable mt-4 text-balance text-3xl font-bold tracking-tight sm:text-5xl">
            Google gives you a review link.{" "}
            <span className="text-gradient">BeyondVyu gives you the full customer journey.</span>
          </h1>
          <p className="speakable mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            A free QR is a destination. It does not guide a multilingual customer, capture what went
            wrong, or turn a recurring complaint into an owned task. This page shows the difference —
            and where the free QR is genuinely enough.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button render={<Link href="/signup" />} nativeButton={false} size="lg">
              Start free — 2-minute setup
              <ArrowRight className="size-4" />
            </Button>
            <Button render={<Link href="/health-check" />} nativeButton={false} size="lg" variant="outline">
              Run a free review health check
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            No credit card · Free plan · Current-version limits disclosed below
          </p>

          <div className="mt-14 rounded-2xl border border-border/60 bg-muted/20 p-6">
            <h2 className="text-xl font-bold tracking-tight">Where the free QR is enough</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Google&apos;s free review link is a good product. If you only need a direct destination and
              nothing else, use it. It is free, familiar and opens the Google review box without a
              middle layer.
            </p>
            <ul className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              {[
                "You only need a direct link to Google reviews.",
                "You do not need feedback themes or journey analytics.",
                "You are not trying to compare locations or track resolution.",
                "A single static QR at the counter is all you want.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <h2 className="mt-16 text-2xl font-bold tracking-tight">The six differences that matter</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            These are the differences buyers actually ask about. The free QR wins on simplicity;
            BeyondVyu wins on the journey around the review.
          </p>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-border/60">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/40">
                  <th className="px-4 py-3 font-semibold">Dimension</th>
                  <th className="px-4 py-3 font-semibold">Google&apos;s free QR</th>
                  <th className="px-4 py-3 font-semibold">BeyondVyu</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.label} className="border-b border-border/40 last:border-0">
                    <td className="px-4 py-3 font-medium">{r.label}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <span className="flex items-start gap-2">
                        {r.googleIcon === "direct" ? (
                          <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                        ) : (
                          <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground/50" />
                        )}
                        {r.google}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-start gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                        {r.vyu}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="mt-16 text-2xl font-bold tracking-tight">The journey is the product</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Don&apos;t buy &ldquo;more reviews.&rdquo; Buy a measurable operating loop: customer
            visits become feedback starts, submissions and Google review taps. When your Google
            Business Profile is connected, synced reviews show what was actually posted. The same
            data shows what customers praise, what they complain about, and which location needs
            attention.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-5">
            {["Customer visits", "Feedback starts", "Submissions", "Google review taps", "Synced Google reviews"].map((s, i) => (
              <div key={s} className="rounded-xl border border-border/60 bg-card p-4 text-center">
                <div className="text-xs font-bold text-primary">Step {i + 1}</div>
                <div className="mt-1 text-sm font-semibold">{s}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Taps and synced reviews are separate metrics. A tap means the customer opened Google; a
            synced review means Google returned a review through your connected profile. We do not
            claim the first is proof of the second.
          </p>

          <h2 className="mt-16 text-2xl font-bold tracking-tight">What we measure — and what we don&apos;t claim</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-5">
              <h3 className="flex items-center gap-2 font-semibold">
                <Check className="size-4 text-emerald-500" />
                Measured today
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {MEASURED.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-5">
              <h3 className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="size-4 text-amber-500" />
                Not claimed yet
              </h3>
              <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                {NOT_CLAIMED.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Minus className="mt-0.5 size-4 shrink-0 text-amber-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <h2 className="mt-16 text-2xl font-bold tracking-tight">How BeyondVyu compares to traditional enterprise suites</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Traditional reputation suites often require quote-based sales, annual contracts and
            complex training. BeyondVyu is built for independent local businesses: transparent
            monthly self-serve plans from $29 to $249/month in the US (billed in CAD in Canada and GBP in the UK), QR and link collection, multilingual
            guidance, and no review gating.
          </p>

          <div className="mt-6 overflow-x-auto rounded-2xl border border-border/60">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/40">
                  <th className="px-4 py-3 font-semibold">Feature</th>
                  <th className="px-4 py-3 font-semibold">BeyondVyu</th>
                  <th className="px-4 py-3 font-semibold">Traditional Enterprise Platforms</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3 font-medium">Pricing</td>
                  <td className="px-4 py-3 text-primary font-semibold">Free to $249/mo, no contract</td>
                  <td className="px-4 py-3 text-muted-foreground">Quote-based / custom contracts, often annual lock-in</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3 font-medium">Customer guidance</td>
                  <td className="px-4 py-3 text-primary">US English &amp; Spanish; India 11 language options; browser voice input</td>
                  <td className="px-4 py-3 text-muted-foreground">Often a generic English SMS review link</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3 font-medium">Industry specificity</td>
                  <td className="px-4 py-3 text-primary">Dental, auto, salon, restaurant, retail, clinics</td>
                  <td className="px-4 py-3 text-muted-foreground">Generic rating and feedback form</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="px-4 py-3 font-medium">Review-integrity guardrails</td>
                  <td className="px-4 py-3 text-primary">Same path, no gating, customer owns final text</td>
                  <td className="px-4 py-3 text-muted-foreground">May rely on multi-step filtering or gating</td>
                </tr>
                <tr className="border-b border-border/40 last:border-0">
                  <td className="px-4 py-3 font-medium">Setup time</td>
                  <td className="px-4 py-3 text-primary">Self-serve in minutes</td>
                  <td className="px-4 py-3 text-muted-foreground">Days to weeks with a sales demo</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            &ldquo;Designed to align&rdquo; is a product-design statement, not a legal certification. Review
            platforms can change their policies; you remain responsible for your own review practices.
          </p>

          <div className="mt-16 rounded-2xl border border-primary/20 bg-primary/[0.03] p-6">
            <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <ShieldCheck className="size-5 text-primary" />
              AI, data and trust
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              AI is used to draft reminder talking points, reply suggestions, themes and the AI
              visibility check. The customer still owns the review. We do not send card data to AI
              providers, and we redact email addresses and phone numbers before AI requests by default.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border/60 bg-background p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <MessageSquareText className="size-4 text-primary" />
                  What AI processes
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Feedback text, review drafts, reply drafts, themes and the business profile fields
                  needed for the estimate. No card numbers, CVV, bank details or WhatsApp access tokens.
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-background p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Database className="size-4 text-primary" />
                  Who processes it
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Depending on configuration and language: Google Gemini, OpenRouter-routed DeepSeek,
                  Groq, Sarvam AI and Anthropic. Provider retention and training terms vary by plan.
                  We do not claim that every provider is zero-retention.
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-background p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Trash2 className="size-4 text-primary" />
                  Storage and deletion
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Feedback, drafts, replies and insights are stored in our database. You can delete a
                  business from the dashboard; account deletion is available by email. Meta deletion
                  callbacks are recorded with a status page. Tax records may be retained as required
                  by law.
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-background p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Users className="size-4 text-primary" />
                  Consent
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Account creation requires data-processing and privacy/terms consent. Marketing
                  consent is separate. Customer feedback consent and WhatsApp opt-in are separate from
                  marketing consent.
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
              We are reviewing our DPDP and cross-border disclosures with a privacy professional.
              This page describes current practices; it is not a legal compliance certification.
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <Link href="/trust" className="font-medium text-primary underline underline-offset-2">
                Read the AI &amp; data trust page
              </Link>
              <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">
                Privacy policy
              </Link>
              <Link href="/data-deletion" className="font-medium text-primary underline underline-offset-2">
                Data deletion
              </Link>
            </div>
          </div>

          <div className="mt-12 rounded-2xl border border-border/60 bg-card p-6">
            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <Languages className="size-5 text-primary" />
              Language coverage, precisely
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              US businesses currently offer English and Spanish; Canadian businesses offer English and French. India offers 11 options: English,
              Spanish, Hinglish, Hindi, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali and Kannada.
              The language selector and AI drafts are implemented; native-language UI strings and
              keyword analytics coverage vary. Test the exact journeys you plan to sell before a demo.
            </p>
          </div>

          <h2 className="mt-16 text-2xl font-bold tracking-tight">Ready to see the full journey?</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Start with a free QR, collect your first feedback, and use the dashboard to see what
            customers praise, what recurs, and whether the fix held.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button render={<Link href="/signup" />} nativeButton={false} size="lg">
              Start free — 2-minute setup
              <ArrowRight className="size-4" />
            </Button>
            <Button render={<Link href="/contact" />} nativeButton={false} size="lg" variant="outline">
              Talk to us
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            No credit card · Free plan forever · See{" "}
            <Link href="/pricing" className="underline underline-offset-2">pricing</Link>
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
            { "@type": "ListItem", position: 2, name: "Google Review QR vs BeyondVyu", item: "https://beyondvyu.com/google-review-qr-vs-beyondvyu" },
          ],
        }}
      />

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "Why not just use Google's free review QR?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Google's free QR is a direct review destination. BeyondVyu adds the guided customer journey around it: feedback collection, a multilingual guided flow, journey analytics, recurring issue tracking, complaint follow-up and location comparison. Use the free QR if you only need the destination.",
              },
            },
            {
              "@type": "Question",
              name: "Does BeyondVyu gate reviews or push only happy customers to Google?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "No. Every customer gets the same Google review path regardless of rating. Private feedback is offered alongside the public option, never as a gate that hides it. There are no incentives and no staff-name prompts.",
              },
            },
            {
              "@type": "Question",
              name: "What does journey analytics mean?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "It means tracking visits and QR scans, feedback starts, submissions, Google review taps, and — when your Google Business Profile is connected — synced Google reviews. A Google review tap is not proof that a review was posted; taps and synced reviews are reported separately.",
              },
            },
            {
              "@type": "Question",
              name: "Does the AI visibility check ask ChatGPT, Perplexity and Gemini for real?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Yes. We ask ChatGPT (OpenAI), Perplexity and Gemini the questions your customers ask, through their APIs with web search on, and read the real answers: whether you are named, who is named instead, and which sites the answers use. Each question is asked more than once because AI answers vary. The consumer apps can answer differently from the APIs, so treat the result as a direction and re-check monthly.",
              },
            },
            {
              "@type": "Question",
              name: "Does BeyondVyu support team roles and permissions?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Yes, per location. The owner can invite a location manager or a read-only viewer to a specific location. Staff see only the locations they are invited to; billing, deletion and Google or WhatsApp connections stay with the owner. Team seats, owner included: Free 1, Starter 2, Growth 5, Pro 15 and Restaurant Group 20. There are no custom roles or SSO.",
              },
            },
            {
              "@type": "Question",
              name: "How much does BeyondVyu cost?",
              acceptedAnswer: {
                "@type": "Answer",
                text: pricingFaqAnswer(),
              },
            },
          ],
        }}
      />
    </div>
  );
}
