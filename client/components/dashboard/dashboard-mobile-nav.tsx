"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, BarChart3, QrCode, Inbox, Settings, Menu } from "lucide-react"
import { Logo } from "@/components/logo"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useSidebar } from "@/lib/sidebar-context"

// Five destinations, matching the Material/Apple guidance for bottom bars
// (3–5 items, always labelled). Billing stays in the drawer so the core loop —
// collect feedback, read it, act on it — is reachable in one tap.
const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/inbox", label: "Inbox", icon: Inbox },
  { href: "/dashboard/insights", label: "Insights", icon: BarChart3 },
  { href: "/dashboard/qr", label: "QR", icon: QrCode },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
]

function isActive(pathname: string, href: string) {
  // Exact match for the dashboard root, prefix match for sections — otherwise
  // every /dashboard/* page also marks "Overview" as current.
  if (href === "/dashboard") return pathname === "/dashboard"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function DashboardMobileNav() {
  const pathname = usePathname()
  const { setMobileOpen } = useSidebar()
  return (
    <>
      <header className="fixed top-0 z-30 flex h-14 w-full items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur-xl backdrop-saturate-150 md:hidden">
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
        <Link href="/dashboard" aria-label="BEYONDVYU dashboard home">
          <Logo />
        </Link>
      </header>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Dashboard"
      >
        {NAV.map((item) => {
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex min-h-14 flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors",
                active ? "text-foreground" : "text-muted-foreground",
              )}
              aria-current={active ? "page" : undefined}
            >
              <span
                className={cn(
                  "flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200",
                  active ? "bg-primary/12 text-primary" : "group-active:bg-muted",
                )}
              >
                <item.icon className="size-[1.125rem]" aria-hidden="true" />
              </span>
              {item.label}
            </Link>
          )
        })}
      </nav>
    </>
  )
}
