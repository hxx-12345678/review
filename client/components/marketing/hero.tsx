import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ReviewShowcase } from "@/components/marketing/review-showcase"
import { HeroMotion } from "@/components/marketing/motion"

const PROOF = ["Every guest gets the same ask", "Guests write and post their own review", "No gating, no fake reviews"]

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-ink text-white">
      {/* Light: one soft teal source top-left, a faint grid that fades out */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_55%_at_18%_8%,oklch(0.55_0.11_182/0.42),transparent_70%),radial-gradient(45%_40%_at_95%_85%,oklch(0.5_0.08_200/0.22),transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(70%_60%_at_40%_30%,black,transparent)]"
      />

      <HeroMotion className="hero-motion relative mx-auto w-full max-w-7xl px-5 pb-20 pt-20 sm:px-6 sm:pb-28 sm:pt-28 lg:pb-32 lg:pt-32">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 xl:gap-20">
          <div className="min-w-0">
            <h1
              data-hero-title
              className="speakable font-display text-[2.6rem] font-bold leading-[1.02] tracking-[-0.035em] text-white sm:text-[3.6rem] lg:text-[4.35rem]"
            >
              See why guests are unhappy. Prove what you&apos;ve{" "}
              <span className="relative inline-block whitespace-nowrap">
                fixed.
                <svg
                  data-hero-underline
                  aria-hidden="true"
                  viewBox="0 0 300 18"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-[0.32em] w-full overflow-visible text-mint"
                >
                  <path
                    d="M3 12 C 60 4, 140 3, 297 9"
                    pathLength={1}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={5}
                    strokeLinecap="round"
                    style={{ strokeDasharray: 1, strokeDashoffset: 0 }}
                  />
                </svg>
              </span>
            </h1>

            <p
              data-hero-fade
              className="speakable mt-7 max-w-[34rem] text-pretty text-[1.0625rem] leading-relaxed text-white/72 sm:text-lg"
            >
              Collect feedback from every guest, identify recurring customer-experience problems, assign improvements
              and track whether the same issues keep happening. Make it easier for guests to leave genuine public
              reviews&mdash;without review gating.
            </p>

            <ul data-hero-fade className="mt-6 grid gap-2 text-[0.9375rem] text-white/80">
              {PROOF.map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <span className="flex size-5 items-center justify-center rounded-full bg-mint/15 text-mint">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  {line}
                </li>
              ))}
            </ul>

            <div data-hero-fade className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                render={<Link href="/signup" />}
                nativeButton={false}
                size="lg"
                className="group h-12 rounded-xl bg-mint px-6 text-[0.9375rem] text-on-mint shadow-[0_8px_24px_-8px_oklch(0.8_0.13_178/0.7),inset_0_1px_0_rgb(255_255_255/0.4)] hover:bg-mint-strong"
              >
                Start free
                <ArrowRight className="size-4 transition-transform duration-300 ease-snappy group-hover:translate-x-0.5" />
              </Button>
              <Link
                href="/health-check"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[0.9375rem] font-semibold text-white/85 ring-1 ring-white/15 transition-colors duration-200 hover:bg-white/[0.06] hover:text-white"
              >
                Check my review gap
              </Link>
            </div>
            <p data-hero-fade className="mt-4 text-sm text-white/50">
              Free plan · No credit card · About 2 minutes to set up
            </p>
          </div>

          <div data-hero-visual className="relative min-w-0">
            <ReviewShowcase />
          </div>
        </div>
      </HeroMotion>
    </section>
  )
}
