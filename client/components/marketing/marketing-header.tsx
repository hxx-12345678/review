"use client"

import Link from "next/link"
import { useState, useEffect, useRef } from "react"
import { Menu, X, LayoutDashboard, LogOut } from "lucide-react"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useAuth } from "@/lib/auth-context"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"

const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
  { href: "/#compliance", label: "Compliance" },
  { href: "/contact", label: "Contact" },
]

export function MarketingHeader() {
  const { user, logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  useEffect(() => {
    let ticking = false
    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          setScrolled(window.scrollY > 30)
          ticking = false
        })
        ticking = true
      }
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // Light chrome once scrolled or while the mobile menu is open.
  const light = scrolled || mobileOpen

  return (
    <header
      className={cn(
        "fixed top-0 z-50 w-full transition-[background-color,box-shadow,padding] duration-300 ease-out-expo",
        light
          ? "border-b border-border bg-background/85 py-2.5 shadow-xs backdrop-blur-xl backdrop-saturate-150"
          : "border-b border-transparent bg-ink py-3.5",
      )}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 sm:px-6">
        <Link href="/" aria-label="BEYONDVYU home" className="relative z-10 rounded-lg">
          <Logo dark={!light} />
        </Link>

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Primary">
          {NAV.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200",
                light
                  ? "text-muted-foreground hover:bg-muted hover:text-foreground"
                  : "text-white/70 hover:bg-white/[0.08] hover:text-white",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="relative z-10 flex items-center gap-2">
          {user ? (
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors",
                  light ? "text-foreground hover:bg-muted" : "text-white/80 hover:bg-white/[0.08] hover:text-white",
                )}
              >
                <Avatar className="size-7">
                  <AvatarFallback className="bg-primary/10 text-xs text-primary">
                    {(user.name || user.email).charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden max-w-40 truncate sm:inline">{user.name || user.email}</span>
              </button>
              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-48 origin-top-right animate-in fade-in-0 zoom-in-95 rounded-xl bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-border duration-150"
                >
                  <Link
                    href="/dashboard"
                    role="menuitem"
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <LayoutDashboard className="size-4 text-muted-foreground" />
                    Dashboard
                  </Link>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false)
                      logout()
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <LogOut className="size-4" />
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Button
                render={<Link href="/login" />}
                nativeButton={false}
                variant="ghost"
                size="sm"
                className={cn(
                  "hidden md:inline-flex",
                  light ? "" : "text-white/80 hover:bg-white/[0.08] hover:text-white",
                )}
              >
                Log in
              </Button>
              <Button
                render={<Link href="/signup" />}
                nativeButton={false}
                size="sm"
                className={cn(
                  "hidden md:inline-flex",
                  light ? "" : "bg-mint text-on-mint hover:bg-mint-strong",
                )}
              >
                Start free
              </Button>
            </>
          )}
          <button
            className={cn(
              "flex size-10 items-center justify-center rounded-lg transition-colors md:hidden",
              light ? "text-foreground hover:bg-muted" : "text-white hover:bg-white/[0.08]",
            )}
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="mx-auto mt-2.5 w-full max-w-7xl animate-in fade-in-0 slide-in-from-top-2 px-5 pb-4 duration-200 md:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            {[...NAV, ...(user ? [{ href: "/dashboard", label: "Dashboard" }] : [])].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="border-b border-border py-3.5 text-base font-medium text-foreground transition-colors hover:text-primary"
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-4 grid gap-2">
            {user ? (
              <Button
                variant="outline"
                size="lg"
                className="w-full text-destructive"
                onClick={() => {
                  setMobileOpen(false)
                  logout()
                }}
              >
                <LogOut className="size-4" />
                Log out
              </Button>
            ) : (
              <>
                <Button
                  render={<Link href="/signup" onClick={() => setMobileOpen(false)} />}
                  nativeButton={false}
                  size="lg"
                  className="w-full"
                >
                  Start free
                </Button>
                <Button
                  render={<Link href="/login" onClick={() => setMobileOpen(false)} />}
                  nativeButton={false}
                  size="lg"
                  variant="outline"
                  className="w-full"
                >
                  Log in
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
