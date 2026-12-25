import { Star, MessageSquare, FileText, MousePointerClick } from "lucide-react"

interface Stat {
  label: string
  value: string
  suffix?: string
  note: string
  icon: typeof Star
}

/** Four headline numbers in one joined panel: reads as one summary, not four ads. */
export function StatCards({
  rating,
  reviewCount,
  totalDrafts,
  totalClicks,
  conversionRate,
}: {
  rating: number
  reviewCount: number
  totalDrafts: number
  totalClicks: number
  conversionRate: number
}) {
  const stats: Stat[] = [
    {
      label: "Average rating",
      value: reviewCount > 0 ? rating.toFixed(1) : "—",
      suffix: reviewCount > 0 ? "/ 5" : undefined,
      note: "Across all feedback",
      icon: Star,
    },
    { label: "Feedback received", value: reviewCount.toLocaleString("en-US"), note: "All submissions", icon: MessageSquare },
    { label: "Saved drafts", value: totalDrafts.toLocaleString("en-US"), note: "Saved when a guest posts", icon: FileText },
    {
      label: "Google review taps",
      value: totalClicks.toLocaleString("en-US"),
      note: `${conversionRate}% conversion · a tap isn't a posted review`,
      icon: MousePointerClick,
    },
  ]

  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-border lg:grid-cols-4">
      {stats.map((s, i) => (
        <div
          key={s.label}
          className={[
            "relative p-4 sm:p-5",
            i % 2 === 1 ? "border-l border-border" : "",
            i >= 2 ? "border-t border-border lg:border-t-0" : "",
            i === 2 ? "lg:border-l" : "",
          ].join(" ")}
        >
          <div className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-muted-foreground">
            <s.icon className="size-3.5 shrink-0" />
            <span className="truncate">{s.label}</span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1">
            <span className="text-[1.75rem] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums sm:text-[2rem]">
              {s.value}
            </span>
            {s.suffix && <span className="text-sm font-medium text-muted-foreground">{s.suffix}</span>}
          </div>
          <p className="mt-2 text-xs leading-snug text-muted-foreground">{s.note}</p>
        </div>
      ))}
    </div>
  )
}
