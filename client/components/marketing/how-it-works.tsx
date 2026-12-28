import { QrCode, MessageSquareText, Star, Sparkles, BarChart3, Wrench } from "lucide-react"
import { StepsMotion } from "@/components/marketing/motion"

const STEPS = [
  {
    icon: QrCode,
    title: "Ask every guest, the same way",
    body: "A QR code at the table, counter or check presenter, or a text after the visit. One tap opens a mobile page: no app, no login.",
  },
  {
    icon: MessageSquareText,
    title: "Guide them in their language",
    body: "English and Spanish in the US, English and French in Canada, 11 options in India. Every guest sees the same path, whatever their rating. No gating.",
  },
  {
    icon: Star,
    title: "Capture the whole story",
    body: "The rating, a few questions for your type of business, and the guest's own words, typed or spoken. A private note if they want one.",
  },
  {
    icon: Sparkles,
    title: "The guest writes and posts it",
    body: "Writing help only tidies what the guest said. They edit every word and post from their own Google account. We never post for anyone.",
  },
  {
    icon: BarChart3,
    title: "See what keeps coming up",
    body: "Scans, feedback, Google review taps and synced reviews, side by side with the praise and complaints that repeat, per location.",
  },
  {
    icon: Wrench,
    title: "Fix it, and prove it held",
    body: "A repeat complaint becomes a task with an owner and a due date. You see when it's resolved, and whether it came back.",
  },
]

export function HowItWorks() {
  return (
    <section id="how" className="relative border-t border-border/60 bg-background">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-24 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:py-32">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="font-display text-[2.4rem] font-bold leading-[1.04] tracking-[-0.03em] text-foreground sm:text-5xl">
            From one scan to a fix that holds.
          </h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
            The guest&apos;s visit, the review they choose to share, and the work you do next, in one place. No gating,
            no fake reviews, nothing posted on anyone&apos;s behalf.
          </p>
          <div className="mt-8 max-w-md rounded-2xl bg-card p-5 shadow-xs ring-1 ring-border">
            <p className="text-sm font-semibold text-foreground">What you&apos;ll see each week</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Reviews per location, Google review taps (kept apart from posted reviews, because a tap is not a review)
              and how many repeat complaints you resolved. We don&apos;t publish multipliers we can&apos;t show the data
              for.
            </p>
          </div>
        </div>

        <StepsMotion className="steps-rail relative">
          <div aria-hidden="true" className="absolute bottom-6 left-[1.375rem] top-6 w-px bg-border" />
          <div
            aria-hidden="true"
            data-step-bar
            className="absolute bottom-6 left-[1.375rem] top-6 w-px origin-top bg-primary"
          />
          <ol className="relative grid gap-3">
            {STEPS.map((step) => (
              <li
                key={step.title}
                data-step
                className="group relative flex gap-5 rounded-2xl p-4 transition-[opacity,background-color] duration-500 ease-out-expo [&.is-active]:bg-card [&.is-active]:shadow-sm [&.is-active]:ring-1 [&.is-active]:ring-border sm:p-5"
              >
                <span className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-muted-foreground ring-1 ring-border transition-colors duration-500 group-[.is-active]:bg-primary group-[.is-active]:text-primary-foreground group-[.is-active]:ring-primary">
                  <step.icon className="size-5" />
                </span>
                <div className="min-w-0 pt-1">
                  <h3 className="text-lg font-semibold tracking-[-0.015em] text-foreground sm:text-xl">{step.title}</h3>
                  <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </StepsMotion>
      </div>
    </section>
  )
}
