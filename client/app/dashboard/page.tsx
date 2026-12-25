"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, QrCode, AlertTriangle, RefreshCw } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatCards } from "@/components/dashboard/stat-cards";
import { AiCreditsBar } from "@/components/dashboard/ai-credits-bar";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { RatingBreakdown, RecentActivity, ComplianceCard } from "@/components/dashboard/overview-panels";
import { GoogleReviewGap } from "@/components/dashboard/google-review-gap";
import { TouchpointBreakdown } from "@/components/dashboard/touchpoint-breakdown";
import { IssueResolutionReport } from "@/components/dashboard/issue-resolution-report";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useBusiness } from "@/lib/business-context";

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { businesses, currentBusiness, isLoading: bizLoading, loadError, switchBusiness, showOnboarding, refreshBusinesses } = useBusiness();
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  async function handleRetry() {
    setRetrying(true);
    try {
      await refreshBusinesses();
    } finally {
      setRetrying(false);
    }
  }
  const [stats, setStats] = useState<any>(null);
  const [feedback, setFeedback] = useState<any[]>([]);
  const [googleReviews, setGoogleReviews] = useState<any[]>([]);
  const [trend, setTrend] = useState<{ day: string; requests: number; reviews: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  function retryDashboardData() {
    setDataError("");
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  useEffect(() => {
    if (!user && !authLoading) {
      router.replace("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user || authLoading || bizLoading) return;
    let cancelled = false;
    async function load() {
      setDataError("");
      try {
        const biz = currentBusiness;
        if (cancelled) return;
if (!biz) {
            if (loadError) {
              setLoading(false);
            } else {
              // User dismissed onboarding or has no business — show empty state on the dashboard.
              // BusinessGuard handles the redirect to /onboarding if needed.
              setLoading(false);
            }
            return;
          }

        if (biz) {
          const [statsRes, feedbackRes, trendRes, googleRes] = await Promise.all([
            api.reviews.stats(biz.id),
            api.feedback.list(biz.id, { limit: 10 }),
            api.reviews.trend(biz.id),
            api.googleReviews.list(biz.id).catch(() => ({ reviews: [] })),
          ]);
          if (cancelled) return;
          setStats(statsRes.stats);
          setFeedback(feedbackRes.feedback);
          setTrend(trendRes.trend);
          setGoogleReviews(googleRes.reviews || []);
        }
      } catch (err: any) {
        if (!cancelled) {
          // Never render a "zero" dashboard when the data request failed —
          // zeros look like real business data. Surface the failure instead.
          setDataError(err?.message || "We could not load your dashboard data.")
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [user, authLoading, bizLoading, currentBusiness, reloadKey]);

  if (!user) return null;

  if (authLoading || bizLoading || loading) {
    return (
      <div className="px-4 pt-6 sm:px-6 sm:pt-9 lg:px-8" aria-busy="true" aria-label="Loading your dashboard">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="mt-2.5 h-4 w-72 max-w-full" />
        <Skeleton className="mt-8 h-[13.5rem] rounded-2xl" />
        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-none" />
          ))}
        </div>
        <Skeleton className="mt-6 h-[260px] rounded-2xl" />
      </div>
    );
  }

  if (loadError && businesses.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <Building2 className="size-8" />
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Couldn&apos;t load your businesses</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            The server took too long to respond. Your data is safe — check your connection and try again.
          </p>
        </div>
        <Button onClick={handleRetry} disabled={retrying}>
          {retrying ? "Retrying..." : "Try again"}
        </Button>
      </div>
    );
  }

  if (businesses.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Building2 className="size-8" />
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Get started with your first business</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Add your business to collect customer feedback, create QR and link journeys, and connect
            your own WhatsApp Business number for template-based customer messaging.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button render={<Link href="/onboarding" />} nativeButton={false} onClick={showOnboarding}>
            <Building2 className="size-4" />
            Add your business
          </Button>
          <Button render={<Link href="/dashboard/qr" />} nativeButton={false} variant="outline">
            <QrCode className="size-4" />
            Browse QR codes
          </Button>
        </div>
      </div>
    );
  }

  if (dataError) {
    return (
      <>
        <PageHeader
          title="Overview"
          description={`Welcome back — here's how ${currentBusiness?.name || "your business"} is doing.`}
        />
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-5 p-6 text-center" role="alert">
          <div className="flex size-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
            <AlertTriangle className="size-7" />
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">We couldn&apos;t load your dashboard</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              {dataError} Nothing has been lost — this view just didn&apos;t load.
            </p>
          </div>
          <Button onClick={retryDashboardData}>
            <RefreshCw className="size-4" />
            Try again
          </Button>
        </div>
      </>
    );
  }

  const avgRating = stats?.ratingDistribution?.reduce((acc: number, r: any) => acc + r.rating * r.count, 0) /
    (stats?.ratingDistribution?.reduce((acc: number, r: any) => acc + r.count, 0) || 1) || 0;

  return (
    <>
      <PageHeader
        title="Overview"
        description={`Welcome back — here's how ${currentBusiness?.name || "your business"} is doing.`}
      >
        {businesses.length > 1 && (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Building2 className="size-4 shrink-0 text-muted-foreground" />
            <Select items={businesses.map((b) => ({ value: b.id, label: b.name }))} value={currentBusiness?.id} onValueChange={(v) => v && switchBusiness(v)}>
              <SelectTrigger className="w-full min-w-0 sm:w-fit sm:min-w-[180px]">
                <SelectValue placeholder="Select business" />
              </SelectTrigger>
              <SelectContent>
                {businesses.map((biz) => (
                  <SelectItem key={biz.id} value={biz.id}>
                    {biz.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <Button render={<Link href="/dashboard/qr" />} nativeButton={false}>
          <QrCode className="size-4" />
          <span className="hidden sm:inline">Get QR code</span>
          <span className="sm:hidden">QR code</span>
        </Button>
      </PageHeader>

      <div className="space-y-6 px-4 pb-8 pt-1 sm:px-6 lg:px-8">
        {currentBusiness?.id && <GoogleReviewGap businessId={currentBusiness.id} compact />}
        <StatCards
          rating={avgRating}
          reviewCount={stats?.totalFeedback || 0}
          totalDrafts={stats?.totalDrafts || 0}
          totalClicks={stats?.totalClicks || 0}
          conversionRate={stats?.conversionRate || 0}
        />

        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-card p-4 shadow-xs ring-1 ring-border sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-start gap-3 sm:items-center">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/10 text-[#128C7E]">
              <WhatsAppIcon className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-foreground">WhatsApp automation</p>
                {/* Only India treats WhatsApp as the default channel; US guests mostly text (SMS). */}
                {currentBusiness?.country === "IN" && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Core product
                  </span>
                )}
              </div>
              <p className="mt-0.5 max-w-2xl text-[0.8125rem] leading-relaxed text-muted-foreground">
                Your own WhatsApp Business account for approved template campaigns, review requests, payment reminders,
                offers and two-way replies. Appointment or order triggers need an integration.
              </p>
            </div>
          </div>
          <Button render={<Link href="/dashboard/whatsapp" />} nativeButton={false} size="sm" variant="outline" className="shrink-0">
            <WhatsAppIcon className="size-3.5" />
            Open WhatsApp
          </Button>
        </div>

        <AiCreditsBar />

        {currentBusiness?.id && <IssueResolutionReport businessId={currentBusiness.id} />}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <TrendChart data={trend} />
          </div>
          <RatingBreakdown
            reviews={(stats?.ratingDistribution || []).map((r: any) => ({ rating: r.rating, count: r.count }))}
          />
        </div>

        <TouchpointBreakdown data={stats?.touchpointBreakdown || []} />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <RecentActivity feedback={feedback} googleReviews={googleReviews} />
          </div>
          <ComplianceCard />
        </div>
      </div>
    </>
  );
}
