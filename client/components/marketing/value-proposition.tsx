import Link from "next/link"
import { ArrowRight, MessageSquareText, BarChart3, Wrench } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SectionMotion } from "@/components/marketing/motion"

const PROBLEMS = [
  {
    title: "Most guests are never asked",
    body: "Unhappy guests post on their own. Happy ones rarely do unless someone asks, so your profile hears mostly the loudest nights.",
  },
  {
    title: "A rating hides the reason",
    body: "A 4.2 doesn't say whether the problem is the wait, the noise, the check or the food. You need the themes that repeat, not just the score.",
  },
  {
    title: "Complaints repeat when no one owns them",
    body: "Without an owner, a due date and a note on what was done, the same issue shows up again in next month's reviews.",
  },
]

const LOOP = [
  {
    icon: MessageSquareText,
    title: "Feedback from every guest",
    body: "QR or text, in the guest's own language. Every guest sees the same Google review option, whatever they rate.",
  },
  {
    icon: BarChart3,
    title: "Numbers that don't flatter you",
    body: "Scans, feedback, Google review taps and synced reviews, kept apart. A tap is not a posted review.",
  },
  {
    icon: Wrench,
    title: "Fixes you can check",
    body: "A repeat complaint becomes a task with an owner and a due date. You see if it came back.",
  },
]

// Illustrative only: clearly labelled in the UI as example numbers.
const EXAMPLE_FUNNEL = [
  { label: "QR scans and text opens", value: 412 },
  { label: "Feedback started", value: 268 },
  { label: "Feedback sent", value: 231 },
  { label: "Google review taps", value: 164 },
]

export function ValueProposition() {
  const max = EXAMPLE_FUNNEL[0].value
  return (
    <section className="relative bg-background">
      <SectionMotion className="mx-auto w-full max-w-7xl px-5 pb-10 pt-24 sm:px-6 lg:pt-32">
        <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
          <div data-rise>
            <h2 className="font-display text-[2.4rem] font-bold leading-[1.04] tracking-[-0.03em] text-foreground sm:text-5xl">
              Your happiest guests leave without saying a word.
            </h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">
              Reviews decide whether people pick you or the place next door. BeyondVyu connects the visit, the review
              the guest chooses to write, and what you fix next.
            </p>
          </div>

          <ul className="divide-y divide-border border-y border-border">
            {PROBLEMS.map((p) => (
              <li key={p.title} data-rise className="py-6 first:pt-6">
                <h3 className="text-lg font-semibold tracking-[-0.015em] text-foreground">{p.title}</h3>
                <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-relaxed text-muted-foreground">{p.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </SectionMotion>

      <SectionMotion className="mx-auto w-full max-w-7xl px-5 pb-24 pt-10 sm:px-6 lg:pb-32">
        <div
          data-rise
          className="relative overflow-hidden rounded-[1.75rem] bg-ink text-white shadow-xl ring-1 ring-white/5"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-32 -top-40 size-[34rem] rounded-full bg-[radial-gradient(closest-side,oklch(0.62_0.12_182/0.28),transparent)]"
          />
          <div className="relative grid gap-10 p-7 sm:p-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:p-14">
            <div>
              <h2 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] sm:text-4xl">
                One loop: ask, listen, fix.
              </h2>
              <p className="mt-4 max-w-md leading-relaxed text-white/65">
                Feedback, review numbers and follow-up work live in the same place, so you can see what changed after
                you fixed something.
              </p>

              <ul className="mt-9 grid gap-6">
                {LOOP.map((item) => (
                  <li key={item.title} className="flex gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-mint ring-1 ring-white/10">
                      <item.icon className="size-[1.125rem]" />
                    </span>
                    <div>
                      <h3 className="font-semibold tracking-[-0.01em]">{item.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-white/60">{item.body}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button
                  render={<Link href="/signup" />}
                  nativeButton={false}
                  size="lg"
                  className="group bg-mint text-on-mint hover:bg-mint-strong"
                >
                  Start free
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                </Button>
                <p className="text-sm text-white/50">Free plan · No credit card</p>
              </div>
            </div>

            <figure className="self-center rounded-2xl bg-white p-5 text-foreground shadow-lg sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <figcaption className="text-sm font-semibold">This week, Main St.</figcaption>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  Example numbers
                </span>
              </div>
              <ol className="mt-5 grid gap-3.5">
                {EXAMPLE_FUNNEL.map((row) => (
                  <li key={row.label}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span className="font-semibold tabular-nums" data-count={row.value}>
                        {row.value}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.round((row.value / max) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-5 rounded-xl bg-muted/70 p-3.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">Synced Google reviews</span> are counted separately once
                your Google Business Profile is connected. A tap is not proof a review was posted.
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm">
                <span className="text-muted-foreground">Repeat complaint: slow refills</span>
                <span className="rounded-full bg-[oklch(0.95_0.05_160)] px-2.5 py-0.5 text-xs font-semibold text-[oklch(0.38_0.09_160)]">
                  Resolved
                </span>
              </div>
            </figure>
          </div>
        </div>
      </SectionMotion>
    </section>
  )
}
