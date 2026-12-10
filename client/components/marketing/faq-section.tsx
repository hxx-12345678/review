const FAQS = [
  {
    q: "What does BEYONDVYU actually do?",
    a: "It connects three things in one multilingual platform: customer feedback collection (QR, link, SMS, email and WhatsApp where connected), review intelligence (journey analytics, velocity, themes and location differences), and business improvement (recurring complaints become tasks with owners, due dates and resolution notes). Customers still write and approve their own Google review — we never post for them.",
  },
  {
    q: "Does BEYONDVYU push only happy customers to Google?",
    a: "No. Every customer gets the same Google review path whatever they rate — no gating, no incentives, no staff-name prompts. Private feedback is offered alongside the public option, never as a gate that hides it. The product is designed to align with FTC 16 CFR Part 465 and Google review guidelines; that is a design commitment, not a legal certification.",
  },
  {
    q: "Why not just use Google's free review QR?",
    a: "Google gives you a direct review destination. BeyondVyu adds the guided customer journey around it: feedback collection, a multilingual guided flow, journey analytics (visits → starts → submissions → Google review taps), recurring issue tracking, complaint follow-up and location comparison. The free QR tells you nothing about where customers drop off or what keeps going wrong.",
  },
  {
    q: "Does BeyondVyu write reviews for my customers?",
    a: "Never. The customer describes their visit themselves by tapping what stood out, typing or speaking. If they want help, AI only tidies what they said into a short draft and never adds experiences, details or names they didn't give. They edit every word and decide whether to post it from their own Google account.",
  },
  {
    q: "How much does BEYONDVYU cost?",
    a: "There is a Free plan for one location with 30 AI credits/month. Paid US plans are $29/mo Starter, $59/mo Growth, $99/mo Pro and $249/mo Restaurant Group (up to 5 locations), with two months free on annual billing. India pricing is shown in INR at checkout. Plans are priced per location, not per seat. See /pricing for the current plan limits.",
  },
  {
    q: "Which languages does the customer flow support?",
    a: "US businesses offer English and Spanish. India offers 11 language options: English, Spanish, Hinglish, Hindi, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali and Kannada. AI drafts follow the selected language. Native-language UI and keyword analytics coverage vary by language, so test the exact language journeys you plan to use before a sales demo.",
  },
  {
    q: "How does the weekly review intelligence digest work?",
    a: "Weekly summaries (feedback volume, review velocity, rating changes, top praise/issues and follow-ups) are generated in the dashboard and sent to owners by email. WhatsApp is used for customer messaging when you connect your own WhatsApp Business number and approved templates — owner digests are not sent over WhatsApp.",
  },
  {
    q: "What should I track besides my star rating?",
    a: "Review velocity (reviews per location per month), the visits → starts → submissions → Google review taps journey, synced Google reviews when your profile is connected, rating change vs the prior period, unresolved low-rating follow-ups, recurring praise/complaint themes and resolution rate per location. A Google review tap is not proof that a review was posted.",
  },
  {
    q: "How long does setup take?",
    a: "About two minutes: create an account, add your business with its Google review link or Place ID, download your QR code, and place it at billing, checkout or reception. Connecting Google Business Profile, WhatsApp or a payment method is a separate step that depends on those providers.",
  },
  {
    q: "Does it work for multiple locations?",
    a: "Yes, within your plan limit: Growth covers up to 3 locations, Pro up to 10, and Restaurant Group up to 5 restaurant locations. Each location has its own QR, dashboard and digest, and you can switch between them. Team roles and per-user permissions are not available in the current version — one account manages its locations.",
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
