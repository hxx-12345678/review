import { Check, Mic, MessageSquareText, Star, Wrench } from "lucide-react"

function GoogleG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 18.9 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.5 0 10.4-2.1 14.1-5.5l-6.5-5.5C29.6 34.6 26.9 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.6 5.1C9.6 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.2 5.5l6.5 5.5C37.1 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z"
      />
    </svg>
  )
}

/**
 * Hero visual: the guest's screen, as it really works. Every rating leads to
 * the same two equal choices, the guest writes their own words, and the owner
 * side shows up as two small floating notes. Example business, labelled.
 */
export function ReviewShowcase() {
  return (
    <figure className="relative mx-auto w-full max-w-[23.5rem] xl:mx-0">
      {/* The text that brought the guest here */}
      <div data-float-in className="absolute left-full top-20 z-20 -ml-6 hidden w-[14.5rem] xl:block">
        <div data-float className="rounded-2xl rounded-bl-md bg-white/95 p-3.5 text-[0.8125rem] leading-snug text-slate-700 shadow-xl ring-1 ring-black/5 backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <MessageSquareText className="size-3.5 text-primary" />
            Text after the visit
          </p>
          <p className="mt-1.5">
            Thanks for coming to Main St. Kitchen tonight. How did we do?{" "}
            <span className="font-medium text-primary underline underline-offset-2">Open</span>
          </p>
          <p className="mt-1 text-[0.6875rem] text-slate-400">Reply STOP to opt out</p>
        </div>
      </div>

      {/* Phone */}
      <div className="relative z-10 rounded-[2.4rem] bg-[oklch(0.26_0.02_215)] p-2 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7),0_0_0_1px_rgb(255_255_255/0.08)]">
        <div className="overflow-hidden rounded-[2rem] bg-[oklch(0.985_0.003_95)] text-slate-900">
          <div className="flex items-center justify-between px-6 pb-1 pt-3 text-[0.6875rem] font-semibold text-slate-900">
            <span>9:41</span>
            <span className="h-5 w-20 rounded-full bg-[oklch(0.26_0.02_215)]" aria-hidden="true" />
            <span className="flex gap-0.5" aria-hidden="true">
              <span className="h-2 w-1 rounded-sm bg-slate-900" />
              <span className="h-2.5 w-1 rounded-sm bg-slate-900" />
              <span className="h-3 w-1 rounded-sm bg-slate-900" />
            </span>
          </div>

          <div className="px-5 pb-6 pt-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-[oklch(0.93_0.04_60)] text-xs font-bold text-[oklch(0.42_0.09_50)]">
                MS
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">Main St. Kitchen</p>
                <p className="text-xs text-slate-500">Takes about a minute</p>
              </div>
            </div>

            <p className="mt-5 text-xl font-semibold tracking-[-0.02em]">How was your visit?</p>
            <div className="mt-3 flex gap-1.5" role="img" aria-label="Five empty stars to tap">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="flex size-10 items-center justify-center rounded-xl bg-white ring-1 ring-slate-200"
                >
                  <Star className="size-5 text-amber-400" strokeWidth={1.8} />
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Any rating. Same next step for everyone.</p>

            <div className="mt-5 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-900">In your own words</p>
                <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Mic className="size-3.5" />
                </span>
              </div>
              <p className="mt-2 min-h-10 text-[0.8125rem] leading-relaxed text-slate-400">
                Type, or tap the mic and just talk.
                <span className="ml-0.5 inline-block h-4 w-px translate-y-0.5 animate-pulse bg-slate-400" />
              </p>
            </div>

            <div className="mt-4 grid gap-2">
              <span className="flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white">
                <span className="flex size-5 items-center justify-center rounded-full bg-white">
                  <GoogleG className="size-3.5" />
                </span>
                Post on Google
              </span>
              <span className="flex h-11 items-center justify-center rounded-xl bg-white text-sm font-semibold text-slate-900 ring-1 ring-slate-200">
                Send privately to the owner
              </span>
            </div>
            <p className="mt-3 text-center text-[0.6875rem] leading-snug text-slate-500">
              You post from your own Google account. Nothing is posted for you.
            </p>
          </div>
        </div>
      </div>

      {/* What the owner sees later */}
      <div data-float-in className="absolute bottom-24 left-full z-20 -ml-6 hidden w-[14.5rem] xl:block">
        <div data-float className="rounded-2xl bg-white/95 p-3.5 shadow-xl ring-1 ring-black/5 backdrop-blur">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Wrench className="size-3.5 text-primary" />
            Repeat issue: slow refills
          </p>
          <p className="mt-1 text-[0.75rem] text-slate-500">Mentioned in 6 visits · Task due Fri</p>
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-[oklch(0.95_0.05_160)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[oklch(0.38_0.09_160)]">
            <Check className="size-3" strokeWidth={3} />
            Resolved, not back since
          </p>
        </div>
      </div>

      <figcaption className="sr-only">
        Example screens for a sample business: the guest&apos;s review page and the owner&apos;s follow-up task.
      </figcaption>
      <p aria-hidden="true" className="mt-5 text-center text-xs text-white/40">
        Example screens · sample business
      </p>
    </figure>
  )
}
