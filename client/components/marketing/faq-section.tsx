const FAQS = [
  {
    q: "How does BEYONDVYU help collect Google reviews?",
    a: "Customers scan a QR code or open a link, rate their visit, and describe it in their own words or speak via voice — in English, Spanish (Español), Hinglish, Hindi, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali, or Kannada. They get reminder talking points drawn only from what they shared, then edit and own their review before choosing what to post to Google. We never post on anyone's behalf.",
  },
  {
    q: "Does BEYONDVYU push only happy customers to Google?",
    a: "No. Every customer gets the same Google review path whatever they rate — no gating, no incentives, no staff-name prompts. Private feedback is offered alongside the public option, never as a gate that hides it. Designed to align with FTC 16 CFR Part 465 and Google review guidelines.",
  },
  {
    q: "Why not just use Google's free review QR?",
    a: "Google gives you the destination — a link that opens the review box. BeyondVyu builds the system around it: a guided bilingual and multilingual flow customers actually finish, visits → review-starts → Google-posts analytics per touchpoint (billing, reception, table, SMS), review velocity tracking, praise/complaint themes, and reply workflow. Free QR tells you nothing about where customers drop off.",
  },
  {
    q: "Does BeyondVyu write reviews for my customers?",
    a: "Never. The customer describes their visit in their own words and edits and owns the final review before choosing what to post. AI only turns what they already shared into short reminder talking points — it never invents experiences, names, or wording they can paste.",
  },
  {
    q: "How much does BEYONDVYU cost?",
    a: "BEYONDVYU offers a Free plan ($0/mo) for 1 location with 30 AI credits/month. Transparent paid plans start at $29/mo (Starter), $59/mo (Growth), and $99/mo (Pro), with 2 months free on annual billing. Regional localized pricing (such as INR in India) is automatically provided at checkout for eligible domestic businesses. Transparent per-location pricing with no per-seat charges. Full comparison on /pricing.",
  },
  {
    q: "Which languages does the customer flow support?",
    a: "English, Spanish (Español), Hinglish, Hindi, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali, and Kannada. For US businesses, English and Spanish (es-US) are primary across customer screens and voice capture. Drafts follow the selected language seamlessly.",
  },
  {
    q: "How does the weekly review intelligence digest work?",
    a: "Weekly review intelligence summaries (feedback volume, review velocity, rating changes, top praise/issues, and follow-ups) are generated directly in your dashboard and emailed to management. For WhatsApp delivery, once you connect your official Meta WhatsApp Business number and approve your utility template, on-demand and trigger-based digests can be sent directly to your phone.",
  },
  {
    q: "What should I track besides my star rating?",
    a: "Review velocity (reviews per location per month) and the visits → review-starts → Google-posts funnel, plus rating change vs the prior period, unresolved 1–2★ follow-ups, and repeat praise/complaint themes per location.",
  },
  {
    q: "How long does setup take?",
    a: "About 2 minutes: create an account, add your business with its Google review link or Place ID, download your QR code, and place it at billing, checkout, or reception.",
  },
  {
    q: "Does it work for multiple locations?",
    a: "Yes — Growth covers up to 3 locations and Pro up to 10, each with its own QR, dashboard and digest, plus team roles. Velocity and funnel are reported per location.",
  },
]

export function FaqSection() {
  return (
    <section id="faq" className="relative bg-gradient-to-b from-background via-muted/10 to-background">
      <div className="mx-auto w-full max-w-4xl px-4 py-24 sm:px-6">
        <div className="reveal mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">FAQ</p>
          <h2 className="speakable mt-4 text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Answers, in plain words
          </h2>
          <p className="mt-3 text-muted-foreground">
            The same answers our structured data gives to search and AI assistants — visible here for everyone.
          </p>
        </div>
        <div className="mt-10 space-y-3">
          {FAQS.map((f) => (
            <details
              key={f.q}
              className="reveal group rounded-2xl border border-border/60 bg-card px-5 py-4 shadow-sm transition-all hover:shadow-md"
            >
              <summary className="cursor-pointer list-none text-[15px] font-bold text-foreground [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-4">
                  {f.q}
                  <span className="text-primary transition-transform group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="speakable mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
