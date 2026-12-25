import Link from "next/link"
import { Logo } from "@/components/logo"
import { CookiePrefsButton } from "@/components/marketing/cookie-prefs-button"

type FooterLink = { label: string; href: string } | { label: string; cookie: true }

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#how" },
      { label: "Free review health check", href: "/health-check" },
      { label: "Free QR vs BeyondVyu", href: "/google-review-qr-vs-beyondvyu" },
      { label: "Pricing", href: "/pricing" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Trust",
    links: [
      { label: "AI and data trust", href: "/trust" },
      { label: "Compliance", href: "/#compliance" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Cookie preferences", cookie: true },
      { label: "Terms of service", href: "/terms" },
      { label: "Refund policy", href: "/refund" },
      { label: "Data deletion", href: "/data-deletion" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Contact us", href: "/contact" },
      { label: "Start free", href: "/signup" },
      { label: "Log in", href: "/login" },
      { label: "Dashboard", href: "/dashboard" },
    ],
  },
]

const linkClass = "text-sm text-muted-foreground transition-colors duration-200 hover:text-foreground"

export function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto w-full max-w-7xl px-5 pb-10 pt-16 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Guest feedback, review numbers and follow-up work for local businesses, in one place.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold text-foreground">{col.title}</h3>
              <ul className="mt-4 grid gap-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {"href" in l ? (
                      <Link href={l.href} className={linkClass}>
                        {l.label}
                      </Link>
                    ) : (
                      <CookiePrefsButton className={linkClass} />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            {"©"} {new Date().getFullYear()} BEYONDVYU. We never write reviews on your behalf. Guests write their own,
            in their own words.
          </p>
          <div className="flex gap-4">
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms
            </Link>
            <Link href="/refund" className="transition-colors hover:text-foreground">
              Refunds
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
