import { Check, X } from "lucide-react"
import { COMPLIANCE_RULES } from "@/lib/compliance"
import { SectionMotion } from "@/components/marketing/motion"

const NEVER = [
  "Write or pre-fill a review for a guest",
  "Show the Google button only to happy guests",
  "Offer a discount, freebie or prize for a review",
  "Ask guests to name staff or mention specific things",
]

const ALWAYS = [
  "The same Google option for every rating",
  "Open questions; the guest writes every word",
  "The guest posts from their own Google account",
  "Private feedback offered next to it, never instead",
]

export function ComplianceSection() {
  return (
    <section id="compliance" className="relative scroll-mt-20 border-t border-border bg-muted/40">
      <SectionMotion className="mx-auto w-full max-w-7xl px-5 py-24 sm:px-6 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
          <div data-rise>
            <h2 className="font-display text-[2.4rem] font-bold leading-[1.04] tracking-[-0.03em] text-foreground sm:text-5xl">
              More reviews, without risking your profile.
            </h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">
              Google lets you ask guests for reviews with a link or QR code. It doesn&apos;t let you filter who gets
              asked, pay for reviews, or pressure people. BeyondVyu is built around those rules.
            </p>

            <blockquote className="mt-9 max-w-lg border-l-2 border-primary pl-5">
              <p className="text-[1.0625rem] leading-relaxed text-foreground">
                &ldquo;Merchants should not require or pressure users to leave ratings or write reviews while on the
                premises, nor should they request that specific content be included.&rdquo;
              </p>
              <footer className="mt-3 text-sm text-muted-foreground">
                Google Maps,{" "}
                <a
                  href="https://support.google.com/contributionpolicy/answer/7400114"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground"
                >
                  prohibited and restricted content policy
                </a>
              </footer>
            </blockquote>
            <p className="mt-6 max-w-lg text-sm leading-relaxed text-muted-foreground">
              The same policy prohibits discouraging negative reviews or asking only happy customers. In the US, the
              FTC rule on fake reviews (16 CFR Part 465) also applies. We design for both; that&apos;s a product
              commitment, not legal advice.
            </p>
          </div>

          <div data-rise className="grid content-start gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-card p-6 shadow-xs ring-1 ring-border">
              <h3 className="font-semibold tracking-[-0.01em] text-foreground">We never</h3>
              <ul className="mt-4 grid gap-3">
                {NEVER.map((t) => (
                  <li key={t} className="flex gap-2.5 text-sm leading-relaxed text-muted-foreground">
                    <X className="mt-0.5 size-4 shrink-0 text-destructive" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-card p-6 shadow-xs ring-1 ring-border">
              <h3 className="font-semibold tracking-[-0.01em] text-foreground">Every guest gets</h3>
              <ul className="mt-4 grid gap-3">
                {ALWAYS.map((t) => (
                  <li key={t} className="flex gap-2.5 text-sm leading-relaxed text-muted-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <details className="group rounded-2xl bg-card shadow-xs ring-1 ring-border sm:col-span-2">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-6 font-semibold tracking-[-0.01em] text-foreground [&::-webkit-details-marker]:hidden">
                How the product enforces this
                <span className="text-sm font-medium text-muted-foreground transition-colors group-open:text-foreground">
                  <span className="group-open:hidden">Show all {COMPLIANCE_RULES.length}</span>
                  <span className="hidden group-open:inline">Hide</span>
                </span>
              </summary>
              <ul className="grid gap-5 border-t border-border p-6">
                {COMPLIANCE_RULES.map((rule) => (
                  <li key={rule.id}>
                    <h4 className="text-sm font-semibold text-foreground">{rule.title}</h4>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{rule.body}</p>
                  </li>
                ))}
              </ul>
            </details>

            <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
              Data, AI and messaging details are in our{" "}
              <a href="/privacy" className="underline underline-offset-2 hover:text-foreground">
                Privacy policy
              </a>
              ,{" "}
              <a href="/trust" className="underline underline-offset-2 hover:text-foreground">
                AI and data trust page
              </a>{" "}
              and{" "}
              <a href="/terms" className="underline underline-offset-2 hover:text-foreground">
                Terms
              </a>
              .
            </p>
          </div>
        </div>
      </SectionMotion>
    </section>
  )
}
