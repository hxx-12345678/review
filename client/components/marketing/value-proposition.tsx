import { BarChart3, MessageSquareText, Timer, Wrench, ArrowRight } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

const PAIN_POINTS = [
  {
    icon: Timer,
    title: "Most customers never get asked",
    body: "Happy customers walk out silent. Unhappy ones post publicly. Without a point-of-experience system, you only hear the loudest moments — not the full picture.",
    stat: "Every visit",
    statLabel: "is a chance to learn something",
    statColor: "text-amber-400",
    gradient: "from-amber-500/10 via-amber-500/[0.02] to-transparent",
    borderColor: "border-l-amber-500",
  },
  {
    icon: BarChart3,
    title: "A star rating hides the reason",
    body: "A 4.2 does not tell you whether the problem is wait time, cleanliness, staff or stock. You need recurring themes, not just a score.",
    stat: "Themes",
    statLabel: "not just stars",
    statColor: "text-emerald-400",
    gradient: "from-emerald-500/10 via-emerald-500/[0.02] to-transparent",
    borderColor: "border-l-emerald-500",
  },
  {
    icon: Wrench,
    title: "Complaints repeat when no one owns them",
    body: "Without an owner, due date and resolution note, the same issue shows up in next month's reviews — and the next month's.",
    stat: "Closed loop",
    statLabel: "from complaint to resolution",
    statColor: "text-blue-400",
    gradient: "from-blue-500/10 via-blue-500/[0.02] to-transparent",
    borderColor: "border-l-blue-500",
  },
]

const SOLUTIONS = [
  {
    icon: MessageSquareText,
    title: "Customer feedback: a guided journey, not a blank box",
    body: "QR, link and WhatsApp journeys in the customer's language. Every customer gets the same Google review path — no gating, no incentives, no staff-name prompts. The customer writes and approves every word.",
    gradient: "from-primary/10 via-primary/[0.02] to-transparent",
  },
  {
    icon: BarChart3,
    title: "Review intelligence: see the whole journey",
    body: "Track visits, feedback starts, submissions, Google review taps, synced Google reviews when your profile is connected, recurring themes and differences between locations. A tap is not a posted review — we keep those numbers separate.",
    gradient: "from-violet-500/10 via-violet-500/[0.02] to-transparent",
  },
  {
    icon: Wrench,
    title: "Business improvement: turn feedback into owned work",
    body: "Recurring complaints become tasks with priority, due date, escalation and resolution notes. See resolution rate, overdue items and whether the same issue came back after it was marked resolved.",
    gradient: "from-sky-500/10 via-sky-500/[0.02] to-transparent",
  },
]

export function ValueProposition() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-background via-muted/10 to-background">
      {/* Section header */}
      <div className="mx-auto w-full max-w-7xl px-4 pt-28 sm:px-6">
        <div className="mx-auto max-w-3xl text-center reveal">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">From feedback to a stronger business</p>
          <div className="mx-auto mt-3 h-px w-16 bg-primary/40" />
          <h2 className="mt-6 text-balance text-4xl font-bold tracking-[-0.025em] text-foreground sm:text-5xl">
            Every experience is a signal.{" "}
            <span className="text-gradient">Most businesses never capture it.</span>
          </h2>
          <p className="mt-4 text-pretty text-lg leading-relaxed text-muted-foreground max-w-2xl mx-auto">
            Reviews decide whether customers choose you or someone else. BEYONDVYU connects the customer&apos;s
            experience to the review they share — and to the work you do next.
          </p>
        </div>

        {/* Pain points grid (bento style) */}
        <div className="mt-16 grid gap-6 md:grid-cols-3">
          {PAIN_POINTS.map((item) => (
            <div
              key={item.title}
              className={`group relative rounded-2xl border border-border/60 bg-card p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg border-l-[3px] ${item.borderColor} overflow-hidden`}
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${item.gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500`} aria-hidden="true" />
              <div className="relative z-10">
                <div className="flex size-11 items-center justify-center rounded-xl bg-muted/50 text-foreground/70 mb-4">
                  <item.icon className="size-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                <div className="mt-4 flex items-baseline gap-1.5 border-t border-border/40 pt-4">
                  <span className={`text-2xl font-bold ${item.statColor}`}>{item.stat}</span>
                  <span className="text-xs text-muted-foreground">{item.statLabel}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Solutions grid */}
      <div className="mx-auto w-full max-w-7xl px-4 pt-20 pb-28 sm:px-6">
        <div className="mx-auto max-w-3xl text-center reveal">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">The platform</p>
          <div className="mx-auto mt-3 h-px w-16 bg-primary/40" />
          <h2 className="mt-6 text-balance text-3xl font-bold tracking-[-0.025em] text-foreground sm:text-4xl">
            One multilingual platform for the full loop:{" "}
            <span className="text-gradient">feedback, review intelligence and improvement.</span>
          </h2>
        </div>

        {/* 3-card bento row */}
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {SOLUTIONS.map((item) => (
            <div
              key={item.title}
              className="group relative rounded-2xl border border-border/60 bg-card p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg overflow-hidden"
            >
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${item.gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500`} aria-hidden="true" />
              <div className="relative z-10">
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary mb-4">
                  <item.icon className="size-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="mt-14 text-center reveal">
          <div className="magnetic-wrap inline-block">
            <Button
              render={<Link href="/signup" />}
              nativeButton={false}
              size="lg"
              className="btn-3d magnetic-child group rounded-xl bg-primary px-10 py-4 text-sm font-bold text-primary-foreground squishy"
            >
              Start free — 2-minute setup
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Start free · Set up in 2 minutes · No credit card
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-[11px] leading-relaxed text-muted-foreground/70">
            Product performance varies by location, volume and execution. Your dashboard reports your own visits,
            feedback starts, submissions, Google review taps and resolution trend per location. A Google review tap
            is not proof of a posted review; synced Google reviews require a connected Google Business Profile.
          </p>
        </div>
      </div>
    </section>
  )
}
