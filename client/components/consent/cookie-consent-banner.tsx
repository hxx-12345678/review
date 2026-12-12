"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { saveCookiePreferences, hasCookieConsent, getCookiePreferences } from "@/lib/consent";

type View = "banner" | "customize";

/**
 * Guest routes opened by a QR code (/r/*), WhatsApp opt-in (/w/*) and shared
 * cards (/c/*) set no optional cookies, so a fixed consent bar there only
 * covers the guest's primary button. The banner is suppressed on those routes
 * and still opens on demand from the footer "Cookie preferences" control.
 */
function isGuestRoute(pathname: string | null) {
  if (!pathname) return false;
  return pathname.startsWith("/r/") || pathname.startsWith("/w/") || pathname.startsWith("/c/");
}

/**
 * Routes that are part of the product itself (auth, onboarding, dashboard,
 * guest review flows). Those pages set no optional cookies, so the fixed
 * consent bar is suppressed there as well — a fixed bar that covers the
 * page's primary action is worse than no bar at all. Marketing pages keep it.
 */
function suppressesBanner(pathname: string | null) {
  if (!pathname) return false;
  return (
    isGuestRoute(pathname) ||
    ["/login", "/signup", "/onboarding", "/dashboard", "/payment"].some((p) => pathname === p || pathname.startsWith(p + "/"))
  );
}

export function CookieConsentBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [view, setView] = useState<View>("banner");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const consented = hasCookieConsent();
    if (!consented && !suppressesBanner(pathname)) {
      timer = setTimeout(() => setVisible(true), 500);
    }

    function onOpenPrefs() {
      setVisible(true);
      setView("customize");
      const prefs = getCookiePreferences();
      if (prefs) {
        setAnalytics(prefs.analytics);
        setMarketing(prefs.marketing);
      }
    }
    window.addEventListener("beyondvyu:open-cookie-preferences", onOpenPrefs);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("beyondvyu:open-cookie-preferences", onOpenPrefs);
    };
  }, [pathname]);

  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  function handleAcceptAll() {
    saveCookiePreferences({ necessary: true, analytics: true, marketing: true });
    setVisible(false);
  }

  function handleRejectAll() {
    saveCookiePreferences({ necessary: true, analytics: false, marketing: false });
    setVisible(false);
  }

  function handleSavePreferences() {
    saveCookiePreferences({ necessary: true, analytics, marketing });
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/30 bg-background/95 backdrop-blur-md shadow-2xl"
      role="dialog"
      aria-label="Cookie preferences"
    >
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        {view === "banner" ? (
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl text-sm text-muted-foreground">
              <p>
                We use necessary cookies to run the site and keep you signed in. You can choose
                whether to allow optional analytics and marketing cookies. See our{" "}
                <Link href="/privacy" className="font-medium text-primary underline-offset-2 hover:underline">
                  Privacy Policy
                </Link>{" "}
                for details.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setView("customize")}>
                Customize
              </Button>
              <Button variant="outline" size="sm" onClick={handleRejectAll}>
                Reject All
              </Button>
              <Button size="sm" onClick={handleAcceptAll}>
                Accept All
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-bold text-foreground">Cookie Preferences</h3>
            <p className="text-xs text-muted-foreground">
              Choose which cookies to allow. Necessary cookies are always enabled for basic functionality.
            </p>
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-medium text-foreground">Necessary</span>
                  <p className="text-xs text-muted-foreground">Required for the website to function properly. Cannot be disabled.</p>
                </div>
                <input type="checkbox" checked disabled className="size-4 accent-primary" />
              </label>
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-foreground">Analytics</span>
                  <p className="text-xs text-muted-foreground">Help us understand how visitors interact with our website.</p>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="size-4 accent-primary cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-foreground">Marketing</span>
                  <p className="text-xs text-muted-foreground">Used to deliver relevant advertisements and track campaign performance.</p>
                </div>
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="size-4 accent-primary cursor-pointer"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setView("banner")}>
                Back
              </Button>
              <Button variant="ghost" size="sm" onClick={handleRejectAll}>
                Reject All
              </Button>
              <Button size="sm" onClick={handleSavePreferences}>
                Save Preferences
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
