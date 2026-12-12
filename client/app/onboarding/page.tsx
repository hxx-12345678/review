"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { useAuth } from "@/lib/auth-context";
import { useBusiness } from "@/lib/business-context";

/**
 * /onboarding is an authenticated flow (it creates businesses via authed APIs).
 * - Logged out (or browser-back to a logged-out session) → /login, never the form.
 * - Logged in WITH businesses reaching here via browser-back → /dashboard
 *   (new businesses are added through the dashboard dialog instead).
 */
export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { businesses, isLoading: bizLoading } = useBusiness();

  // Snapshot whether businesses already existed once loading finished. A
  // business created later inside the wizard must NOT redirect the owner away
  // from the success step before they can see it.
  const businessesAtLoad = useRef<boolean | null>(null);

  useEffect(() => {
    if (authLoading || bizLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (businessesAtLoad.current === null) {
      businessesAtLoad.current = businesses.length > 0;
    }
    if (businessesAtLoad.current && businesses.length > 0) {
      router.replace("/dashboard");
    }
  }, [user, authLoading, bizLoading, businesses.length, router]);

  if (authLoading || bizLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Only hide the wizard for owners who already had a business at load.
  if (!user || businessesAtLoad.current === true) return null;

  return <OnboardingWizard />;
}
