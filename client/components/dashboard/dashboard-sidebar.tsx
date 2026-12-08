"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, QrCode, Settings, ShieldCheck, ExternalLink, LogOut, CreditCard, BarChart3, Inbox, ListChecks, AtSign, Globe, X, ChevronUp, Sparkles } from "lucide-react"
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon"
import { Logo } from "@/components/logo"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { useSidebar } from "@/lib/sidebar-context"
import { useBusiness } from "@/lib/business-context"
import { OnboardingDialog } from "@/components/onboarding/onboarding-dialog"
import { api } from "@/lib/api"
import { isV2Visible } from "@/lib/feature-flags"

type NavItem = { href: string; label: string; icon: any; badge?: string }

// Two product surfaces, one shared customer record. The sidebar mirrors the
// product model instead of presenting WhatsApp as a marketing add-on.
const NAV_GROUPS: { label?: string; items: NavItem[] }[] = [
  {
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }],
  },
  {
    label: "Reputation management",
    items: [
      { href: "/dashboard/inbox", label: "Feedback inbox", icon: Inbox },
      { href: "/dashboard/insights", label: "Insights", icon: BarChart3 },
      { href: "/dashboard/reputation", label: "Reputation", icon: Sparkles },
      { href: "/dashboard/qr", label: "QR & links", icon: QrCode },
    ],
  },
  {
    label: "WhatsApp automation",
    items: [
      { href: "/dashboard/whatsapp", label: "WhatsApp workspace", icon: WhatsAppIcon, badge: "Core" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/billing", label: "Plan & billing", icon: CreditCard },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
]

function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href))
}

const V2_NAV = [
  { href: "/v2", label: "v2 Overview", icon: LayoutDashboard },
  { href: "/v2/whatsapp", label: "WhatsApp", icon: WhatsAppIcon },
  { href: "/v2/multi-platform", label: "Multi-Platform", icon: Inbox },
  { href: "/v2/inbox", label: "Unified Inbox", icon: Inbox },
  { href: "/v2/tasks", label: "Tasks", icon: ListChecks },
  { href: "/v2/instagram", label: "Instagram", icon: AtSign },
  { href: "/v2/gbp", label: "GBP Manager", icon: Globe },
]

export function DashboardSidebar() {
  const pathname = usePathname()
  const { user, logout } = useAuth()
  const { mobileOpen, setMobileOpen } = useSidebar()
  const { businesses, currentBusiness, switchBusiness, canAddBusiness, businessLimit } = useBusiness()
  const [addDialogOpen, setAddDialogOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const sidebarContent = (
    <>
      <div className="flex h-16 shrink-0 items-center border-b border-border px-3">
        <Link href="/" aria-label="BEYONDVYU home">
          <Logo />
        </Link>
      </div>

      <nav className="flex-1 min-h-0 space-y-1 overflow-y-auto p-3" aria-label="Dashboard">
        {NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label || `group-${groupIndex}`} className={cn(groupIndex > 0 && "pt-3")}>
            {group.label && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isNavItemActive(pathname, item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-primary/10 text-sidebar-primary"
                        : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <item.icon className="size-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
        {isV2Visible(user?.email) && (
          <>
            <div className="my-2 border-t border-border" />
            <p className="px-3 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Operations & v2</p>
            {V2_NAV.map((item) => {
              const active = pathname.startsWith(item.href) && (item.href === "/v2" ? pathname === "/v2" : true)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-sidebar-primary/10 text-sidebar-primary"
                      : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </Link>
              )
            })}
          </>
        )}
      </nav>

      <div className="shrink-0 p-3">
        <Link
          href={currentBusiness?.slug ? `/r/${currentBusiness.slug}?demo=true` : "/r/brightsmile?demo=true"}
          target="_blank"
          className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ExternalLink className="size-4" />
          View customer flow
        </Link>
      </div>

      <div className="shrink-0 border-t border-border p-3">
        <DropdownMenu>
          <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-accent transition-colors">
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary/10 text-primary">
                {(currentBusiness?.name || user?.name || "R").charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-medium text-foreground">{currentBusiness?.name || user?.name || "BEYONDVYU"}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email || ""}</p>
            </div>
            <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-64" align="start" side="top">
            {businesses.map((biz) => (
              <DropdownMenuItem key={biz.id} onClick={() => switchBusiness(biz.id)}>
                <Avatar className="size-6 mr-2">
                  <AvatarFallback className="bg-primary/10 text-primary text-xs">
                    {(biz.name || "B").charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <span className="flex-1 truncate">{biz.name}</span>
                {biz.id === currentBusiness?.id && (
                  <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded">Active</span>
                )}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => {
              if (canAddBusiness) {
                setAddDialogOpen(true)
              } else {
                window.location.href = "/dashboard/billing"
              }
            }}>
              {canAddBusiness ? "Add business" : `Upgrade (${businesses.length}/${businessLimit} used)`}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <div className="px-2 py-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="size-3.5" />
                Compliant mode active
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                Consent, quiet hours and review rules are enforced.
              </p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => logout()} className="text-destructive">
              <LogOut className="size-4 mr-2" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <OnboardingDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />
    </>
  )

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Mobile drawer */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border bg-sidebar transition-transform duration-300 md:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-3">
          <Logo />
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X className="size-5" />
          </Button>
        </div>
      <nav className="flex-1 space-y-1 p-3" aria-label="Dashboard">
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.label || `mobile-group-${groupIndex}`} className={cn(groupIndex > 0 && "pt-3")}>
              {group.label && (
                <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {group.label}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isNavItemActive(pathname, item.href)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-sidebar-primary/10 text-sidebar-primary"
                          : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <item.icon className="size-4 shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge && (
                        <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
          {isV2Visible(user?.email) && (
            <>
              <div className="my-2 border-t border-border" />
              <p className="px-3 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Operations & v2</p>
              {V2_NAV.map((item) => {
                const active = pathname.startsWith(item.href) && (item.href === "/v2" ? pathname === "/v2" : true)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-primary/10 text-sidebar-primary"
                        : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <item.icon className="size-4" />
                    {item.label}
                  </Link>
                )
              })}
            </>
          )}
        </nav>
        <div className="shrink-0 p-3 border-t border-border">
          <Link
            href={currentBusiness?.slug ? `/r/${currentBusiness.slug}?demo=true` : "/r/brightsmile?demo=true"}
            target="_blank"
            className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ExternalLink className="size-4" />
            View customer flow
          </Link>
        </div>
        <div className="shrink-0 border-t border-border p-3">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-accent transition-colors">
              <Avatar className="size-8">
                <AvatarFallback className="bg-primary/10 text-primary">
                  {(currentBusiness?.name || user?.name || "R").charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-medium text-foreground">{currentBusiness?.name || user?.name || "BEYONDVYU"}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.email || ""}</p>
              </div>
              <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64" align="start" side="top">
              {businesses.map((biz) => (
                <DropdownMenuItem key={biz.id} onClick={() => switchBusiness(biz.id)}>
                  <Avatar className="size-6 mr-2">
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {(biz.name || "B").charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="flex-1 truncate">{biz.name}</span>
                  {biz.id === currentBusiness?.id && (
                    <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded">Active</span>
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => {
                if (canAddBusiness) {
                  setAddDialogOpen(true)
                } else {
                  window.location.href = "/dashboard/billing"
                }
              }}>
                {canAddBusiness ? "Add business" : `Upgrade (${businesses.length}/${businessLimit} used)`}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="px-2 py-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="size-3.5" />
                  Compliant mode active
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                  Consent, quiet hours and review rules are enforced.
                </p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => logout()} className="text-destructive">
                <LogOut className="size-4 mr-2" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Desktop sidebar */}
      <aside className="hidden w-64 flex-col border-r border-border bg-sidebar fixed left-0 top-0 z-30 h-screen md:flex">
        {sidebarContent}
      </aside>
    </>
  )
}
