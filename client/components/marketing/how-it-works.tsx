import { QrCode, MessageSquareText, Sparkles, Star, ShieldCheck, TrendingUp, BarChart3, Wrench } from "lucide-react"

const STEPS = [
  {
    icon: QrCode,
    title: "Invite at the moment of experience",
    body: "Place a QR at billing, reception, the table or packaging — or share a link, SMS or WhatsApp request. One tap opens a mobile-first flow with no app and no login.",
    color: "border-l-primary",
    iconBg: "bg-primary/10",
    iconColor: "text-primary",
    cardBgGrad: "from-primary/12 via-primary/[0.03] to-transparent",
    index: 0,
  },
  {
    icon: MessageSquareText,
    title: "Guide the customer in their language",
    body: "US businesses offer English and Spanish. India offers 11 language options including Hindi, Hinglish, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali and Kannada. Every customer gets the same path — no gating.",
    color: "border-l-blue-500",
    iconBg: "bg-blue-500/10",
    iconColor: "text-blue-600",
    cardBgGrad: "from-blue-500/12 via-blue-500/[0.03] to-transparent",
    index: 1,
  },
  {
    icon: Star,
    title: "Capture the full story, not just a score",
    body: "Rating, industry-specific questions, the customer's own words or browser voice input, and an optional private note. The star rating is the start of the conversation, not the end.",
    color: "border-l-amber-500",
    iconBg: "bg-amber-500/10",
    iconColor: "text-amber-600",
    cardBgGrad: "from-amber-500/12 via-amber-500/[0.03] to-transparent",
    index: 2,
  },
  {
    icon: Sparkles,
    title: "Let the customer own the review",
    body: "Writing help uses only what the customer shared: their taps, words or voice. They edit and approve every word, then choose what to post to Google. BEYONDVYU never posts on their behalf and never invents experiences.",
    color: "border-l-violet-500",
    iconBg: "bg-violet-500/10",
    iconColor: "text-violet-600",
    cardBgGrad: "from-violet-500/12 via-violet-500/[0.03] to-transparent",
    index: 3,
  },
  {
    icon: BarChart3,
    title: "See the journey and recurring problems",
    body: "Track visits, feedback starts, submissions, Google review taps, synced Google reviews when your profile is connected, rating trend, recurring praise/complaint themes and differences between locations.",
    color: "border-l-sky-500",
    iconBg: "bg-sky-500/10",
    iconColor: "text-sky-600",
    cardBgGrad: "from-sky-500/12 via-sky-500/[0.03] to-transparent",
    index: 4,
  },
  {
    icon: Wrench,
    title: "Fix and prove the fix",
    body: "Recurring complaints become tasks with priority, due date, escalation and resolution notes. See resolution rate, overdue items and whether the same issue came back after it was marked resolved.",
    color: "border-l-emerald-500",
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600",
    cardBgGrad: "from-emerald-500/12 via-emerald-500/[0.03] to-transparent",
    index: 5,
  },
]

const STATS = [
  { icon: TrendingUp, value: null as number | null, suffix: "", label: "Review velocity", desc: "reviews / location / month, tracked", staticText: "Tracked" },
  { icon: BarChart3, value: null as number | null, suffix: "", label: "Google review taps", desc: "kept separate from posted reviews", staticText: "Tracked" },
  { icon: ShieldCheck, value: null as number | null, suffix: "", label: "Resolution rate", desc: "resolved / created, per location", staticText: "Tracked" },
]

export function HowItWorks() {
  return (
    <section id="how" className="relative bg-gradient-to-b from-muted/20 via-background to-muted/20">
      <div className="mx-auto w-full max-w-7xl px-4 pt-24 sm:px-6">
        {/* Section header */}
        <div className="max-w-2xl reveal">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">How it works</p>
          <div className="line-reveal mt-3 w-16" />
          <h2 className="mt-4 text-balance text-4xl font-bold tracking-[-0.025em] text-foreground sm:text-5xl">
            Collect feedback. Understand the journey. Improve the business.
          </h2>
          <p className="mt-4 text-pretty text-lg leading-relaxed text-muted-foreground">
            One multilingual platform connects the customer&apos;s experience to the review they share and the
            work you do next. No gating, no fake reviews, no posting on anyone&apos;s behalf.
          </p>
        </div>

        {/* Sticky card stack (Apple-style) — responsive */}
        <div className="mt-14 md:mt-24 lg:mt-36">
          <div className="sticky-stack">
            {STEPS.map((step, i) => (
              <div key={step.title} className="sticky-card">
                <div className="sticky-card-content">
                  <div
                    className={`stack-card-inner relative rounded-xl sm:rounded-2xl border border-border/60 bg-card p-5 sm:p-6 lg:p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_30px_rgba(0,0,0,0.06)] border-l-3 sm:border-l-4 ${step.color}`}
                  >
                    <div className={`pointer-events-none absolute inset-0 rounded-xl sm:rounded-2xl bg-gradient-to-br ${step.cardBgGrad}`} aria-hidden="true" />
                    <div className="relative z-10 flex items-start gap-4 sm:gap-6">
                      <div className={`flex size-11 sm:size-12 lg:size-14 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl ${step.iconBg} ${step.iconColor}`}>
                        <step.icon className="size-5 sm:size-6 lg:size-7" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground/60">
                            Step {i + 1}
                          </span>
                        </div>
                        <h3 className="mt-2 text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-foreground">{step.title}</h3>
                        <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed text-muted-foreground">
                          {step.body}
                        </p>
                      </div>
                      <div className="hidden shrink-0 lg:flex lg:items-center lg:justify-center">
                        <div className="flex size-16 items-center justify-center rounded-full border border-border/40 bg-muted/30 text-2xl font-bold text-primary/40">
                          {String(i + 1).padStart(2, "0")}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Stats Row */}
        <div className="reveal mt-20">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="group rounded-2xl border border-border/60 bg-card p-7 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04),0_6px_24px_rgba(0,0,0,0.05)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_4px_12px_rgba(0,0,0,0.06),0_16px_40px_rgba(0,0,0,0.08)]"
              >
                <stat.icon className="mx-auto size-5 text-primary transition-transform duration-300 group-hover:scale-110" />
                <div className="mt-3 text-3xl font-bold tracking-tight text-foreground tabular-nums">
                  {stat.value == null ? (
                    <span>{(stat as { staticText?: string }).staticText ?? "—"}</span>
                  ) : (
                    <span className="counter-value" data-target={stat.value} data-suffix={stat.suffix}>
                      {stat.value}{stat.suffix}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-sm font-semibold text-foreground/80">{stat.label}</div>
                <div className="text-xs text-muted-foreground">{stat.desc}</div>
              </div>
            ))}
          </div>
          <p className="mx-auto mt-4 max-w-2xl text-center text-[11px] leading-relaxed text-muted-foreground/70">
            We don&apos;t publish fixed multipliers (e.g. &ldquo;4.7×&rdquo; or &ldquo;94%&rdquo;) without a disclosed sample,
            timeframe and methodology. Your dashboard reports your own visits → starts → submissions → Google review
            taps per location, plus resolution rate. A tap is not a posted review.
          </p>
        </div>
      </div>
    </section>
  )
}
