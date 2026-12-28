import { Plus } from "lucide-react"
import { SectionMotion } from "@/components/marketing/motion"
import { pricingFaqAnswer } from "@/lib/regional-pricing"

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
    a: pricingFaqAnswer(),
  },
  {
    q: "Which languages does the customer flow support?",
    a: "US businesses offer English and Spanish; Canadian businesses offer English and French. India offers 11 language options: English, Spanish, Hinglish, Hindi, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali and Kannada. AI drafts follow the selected language. Native-language UI and keyword analytics coverage vary by language, so test the exact language journeys you plan to use before a sales demo.",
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
    a: "Yes, within your plan limit: Growth covers up to 3 locations, Pro up to 10, and Restaurant Group up to 15 locations with 3x Pro's AI credits. Each location has its own QR, dashboard and digest, and you can switch between them. The owner can invite a location manager or a read-only viewer to a specific location. Staff see only the locations they are invited to; billing, deletion and Google or WhatsApp connections stay with the owner.",
  },
]

export function FaqSection() {
  return (
    <section id="faq" className="relative scroll-mt-20 border-t border-border bg-background">
      <SectionMotion className="mx-auto grid w-full max-w-7xl gap-10 px-5 py-24 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:py-32">
        <div data-rise className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="speakable font-display text-[2.4rem] font-bold leading-[1.04] tracking-[-0.03em] text-foreground sm:text-5xl">
            Questions owners ask us.
          </h2>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-muted-foreground">
            Plain answers. Anything missing?{" "}
            <a href="/contact" className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground">
              Ask us directly
            </a>
            .
          </p>
        </div>

        <div className="divide-y divide-border border-y border-border">
          {FAQS.map((f) => (
            <details key={f.q} data-rise className="group">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 text-left text-[1.0625rem] font-semibold tracking-[-0.01em] text-foreground transition-colors hover:text-primary [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ring-1 ring-border transition-[transform,background-color] duration-300 ease-out-expo group-open:rotate-45 group-open:bg-foreground group-open:text-background group-open:ring-foreground">
                  <Plus className="size-3.5" />
                </span>
              </summary>
              <p className="speakable -mt-1 max-w-2xl pb-6 pr-10 text-[0.9375rem] leading-relaxed text-muted-foreground">
                {f.a}
              </p>
            </details>
          ))}
        </div>
      </SectionMotion>
    </section>
  )
}
