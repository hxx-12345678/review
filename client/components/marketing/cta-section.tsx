import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { InstallPWA } from "@/components/install-pwa"
import { SectionMotion } from "@/components/marketing/motion"

export function CtaSection() {
  return (
    <section className="relative overflow-hidden bg-ink text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(60%_100%_at_50%_0%,oklch(0.62_0.12_182/0.22),transparent)]"
      />
      <SectionMotion className="relative mx-auto w-full max-w-3xl px-5 py-24 text-center sm:px-6 lg:py-32">
        <h2
          data-rise
          className="speakable font-display text-[2.4rem] font-bold leading-[1.04] tracking-[-0.03em] sm:text-5xl lg:text-6xl"
        >
          Ask every guest, starting this week.
        </h2>
        <p data-rise className="speakable mx-auto mt-5 max-w-xl text-lg leading-relaxed text-white/65">
          Print the QR code, put it where guests pay, and every guest gets the same ask from tonight. Free for one
          location.
        </p>

        <div data-rise className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button
            render={<Link href="/signup" />}
            nativeButton={false}
            size="lg"
            className="group w-full bg-mint text-on-mint hover:bg-mint-strong sm:w-auto"
          >
            Start free
            <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </Button>
          <Button
            render={<Link href="/contact" />}
            nativeButton={false}
            size="lg"
            variant="outline"
            className="w-full border-white/15 bg-white/[0.06] text-white shadow-none hover:bg-white/[0.12] hover:text-white sm:w-auto"
          >
            Talk to us
          </Button>
          <InstallPWA variant="cta" />
        </div>

        <p data-rise className="mt-6 text-sm text-white/45">
          No credit card · About 2 minutes to set up · Cancel anytime
        </p>
      </SectionMotion>
    </section>
  )
}
