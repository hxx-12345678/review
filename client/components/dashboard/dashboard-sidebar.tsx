"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  QrCode,
  Settings,
  ShieldCheck,
  ExternalLink,
  LogOut,
  CreditCard,
  BarChart3,
  Inbox,
  ListChecks,
  AtSign,
  Globe,
  X,
  ChevronsUpDown,
  Sparkles,
  Plus,
  Check,
} from "lucide-react"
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
import { isV2Visible } from "@/lib/feature-flags"

type NavItem = { href: string; label: string; icon: any; badge?: string }

// Two product surfaces, one shared customer record. The sidebar mirrors the
// product model instead of presenting WhatsApp as a marketing add-on.
const NAV_GROUPS: { label?: string; items: NavItem[] }[] = [
  {
    items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }],
  },
  {
    label: "Reviews",
    items: [
      { href: "/dashboard/inbox", label: "Feedback inbox", icon: Inbox },
      { href: "/dashboard/insights", label: "Insights", icon: BarChart3 },
      { href: "/dashboard/reputation", label: "Reputation", icon: Sparkles },
      { href: "/dashboard/qr", label: "QR & links", icon: QrCode },
    ],
  },
  {
    label: "Messaging",
    items: [{ href: "/dashboard/whatsapp", label: "WhatsApp workspace", icon: WhatsAppIcon }],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/billing", label: "Plan & billing", icon: CreditCard },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
]

const V2_NAV: NavItem[] = [
  { href: "/v2", label: "v2 Overview", icon: LayoutDashboard },
  { href: "/v2/whatsapp", label: "WhatsApp", icon: WhatsAppIcon },
  { href: "/v2/multi-platform", label: "Multi-Platform", icon: Inbox },
  { href: "/v2/inbox", label: "Unified Inbox", icon: Inbox },
  { href: "/v2/tasks", label: "Tasks", icon: ListChecks },
  { href: "/v2/instagram", label: "Instagram", icon: AtSign },
  { href: "/v2/gbp", label: "GBP Manager", icon: Globe },
]

function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href))
}

function isV2Active(pathname: string, href: string): boolean {
  return href === "/v2" ? pathname === "/v2" : pathname.startsWith(href)
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-200",
        active
          ? "bg-card text-foreground shadow-xs ring-1 ring-border"
          : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
      )}
    >
      <item.icon
        className={cn(
          "size-4 shrink-0 transition-colors",
          active ? "text-primary" : "text-muted-foreground/80 group-hover:text-foreground",
        )}
      />
      <span className="flex-1 truncate">{item.label}</span>
      {item.badge && (
        <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
          {item.badge}
        </span>
      )}
    </Link>
  )
}

/** Everything inside the sidebar; rendered once for desktop and once in the mobile drawer. */
function SidebarBody({ onAddBusiness, header }: { onAddBusiness: () => void; header: React.ReactNode }) {
  const pathname = usePathname()
  const { user, logout } = useAuth()
  const { businesses, currentBusiness, switchBusiness, canAddBusiness, businessLimit } = useBusiness()
  const customerFlowHref = currentBusiness?.slug ? `/r/${currentBusiness.slug}?demo=true` : "/r/brightsmile?demo=true"
  const displayName = currentBusiness?.name || user?.name || "BEYONDVYU"

  return (
    <>
      {header}

      {/* Business switcher: the thing you act on, at the top */}
      <div className="shrink-0 px-3 pb-1 pt-3">
        <DropdownMenu>
          <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-xl bg-card p-2 text-left shadow-xs ring-1 ring-border transition-colors hover:ring-foreground/20">
            <Avatar className="size-8 rounded-lg after:rounded-lg">
              <AvatarFallback className="rounded-lg bg-primary/10 text-sm font-semibold text-primary">
                {displayName.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {businesses.length > 1 ? `${businesses.length} locations` : "1 location"}
              </p>
            </div>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60" align="start">
            {businesses.map((biz) => (
              <DropdownMenuItem key={biz.id} onClick={() => switchBusiness(biz.id)}>
                <Avatar className="mr-1 size-6 rounded-md after:rounded-md">
                  <AvatarFallback className="rounded-md bg-primary/10 text-xs text-primary">
                    {(biz.name || "B").charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <span className="flex-1 truncate">{biz.name}</span>
                {biz.id === currentBusiness?.id && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                if (canAddBusiness) onAddBusiness()
                else window.location.href = "/dashboard/billing"
              }}
            >
              <Plus className="mr-1 size-4" />
              {canAddBusiness ? "Add a location" : `Upgrade (${businesses.length}/${businessLimit} used)`}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2" aria-label="Dashboard">
        {NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label || `group-${groupIndex}`} className={cn(groupIndex > 0 && "mt-5")}>
            {group.label && <p className="mb-1 px-2.5 text-xs font-medium text-muted-foreground/90">{group.label}</p>}
            <div className="grid gap-0.5">
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} active={isNavItemActive(pathname, item.href)} />
              ))}
            </div>
          </div>
        ))}
        {isV2Visible(user?.email) && (
          <div className="mt-5">
            <p className="mb-1 px-2.5 text-xs font-medium text-muted-foreground/90">Operations & v2</p>
            <div className="grid gap-0.5">
              {V2_NAV.map((item) => (
                <NavLink key={item.href} item={item} active={isV2Active(pathname, item.href)} />
              ))}
            </div>
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-border p-3">
        <Link
          href={customerFlowHref}
          target="_blank"
          className="group flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          <ExternalLink className="size-4 text-muted-foreground/80 group-hover:text-foreground" />
          Preview guest page
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger className="mt-1 flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-left transition-colors hover:bg-sidebar-accent">
            <Avatar className="size-6">
              <AvatarFallback className="bg-muted text-[11px] font-semibold text-foreground">
                {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{user?.email || ""}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60" align="start" side="top">
            <div className="px-2 py-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                <ShieldCheck className="size-3.5" />
                Compliant mode is on
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Consent, quiet hours and review rules are enforced.
              </p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => logout()} className="text-destructive">
              <LogOut className="mr-1 size-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  )
}

export function DashboardSidebar() {
  const pathname = usePathname()
  const { mobileOpen, setMobileOpen } = useSidebar()
  const [addDialogOpen, setAddDialogOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname, setMobileOpen])

  return (
    <>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 animate-in bg-black/40 backdrop-blur-[2px] fade-in-0 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border bg-sidebar shadow-xl transition-transform duration-300 ease-out-expo md:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <SidebarBody
          onAddBusiness={() => setAddDialogOpen(true)}
          header={
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
              <Logo />
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X className="size-5" />
              </Button>
            </div>
          }
        />
      </aside>

      {/* Desktop sidebar */}
      <aside className="fixed left-0 top-0 z-30 hidden h-screen w-64 flex-col border-r border-border bg-sidebar md:flex">
        <SidebarBody
          onAddBusiness={() => setAddDialogOpen(true)}
          header={
            <div className="flex h-16 shrink-0 items-center px-5">
              <Link href="/" aria-label="BEYONDVYU home" className="rounded-lg">
                <Logo />
              </Link>
            </div>
          }
        />
      </aside>

      <OnboardingDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />
    </>
  )
}
