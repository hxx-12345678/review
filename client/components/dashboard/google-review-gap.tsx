"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Star, TrendingUp, Clock, MessageSquareReply, PieChart, Gauge, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { isFreshGap, loadGapPayload, peekGap } from "@/lib/review-gap-cache";

function daysAgoLabel(days: number | null) {
  if (days == null) return "No reviews yet";
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function GoogleReviewGap({ businessId, compact }: { businessId: string; compact?: boolean }) {
  const initial = businessId ? peekGap(businessId) : undefined;
  const [data, setData] = useState<any>(initial?.data ?? null);
  const [loading, setLoading] = useState(!initial);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [importing, setImporting] = useState(false);
  // Ignore responses that land after the user switched business.
  const activeId = useRef(businessId);
  activeId.current = businessId;

  const load = useCallback((force = false) => {
    if (!businessId) return;
    const hit = peekGap(businessId);

    // Fresh cache: render what we already have. No network, no Google call.
    if (!force && isFreshGap(hit)) {
      setData(hit!.data);
      setError("");
      setErrorCode("");
      setLoading(false);
      return;
    }

    if (force) setRefreshing(true);
    else if (!hit) setLoading(true);
    if (!hit) setData(null);
    setError("");
    setErrorCode("");

    loadGapPayload(businessId, (f) => api.googlePlaces.reviewGap(businessId, { refresh: f }), { force })
      .then((res) => {
        if (activeId.current !== businessId) return;
        setData(res.data);
      })
      .catch((e: any) => {
        if (activeId.current !== businessId) return;
        // Keep showing stale data if we have it — a quota hiccup should not blank
        // the card someone was reading a second ago.
        if (!hit) {
          setError(e.message || "Failed to load review gap");
          setErrorCode(e.code || "");
        }
      })
      .finally(() => {
        if (activeId.current !== businessId) return;
        setLoading(false);
        setRefreshing(false);
      });
  }, [businessId]);

  useEffect(() => { load(); }, [load]);

  const [importNote, setImportNote] = useState("");

  async function handleImport() {
    setImporting(true);
    setImportNote("");
    try {
      // Places API import — no GBP OAuth needed, uses stored Place ID
      const res: any = await api.googleReviews.syncPlaces(businessId);
      if (res && res.total === 0) {
        setImportNote("Google did not return review text for this listing, so only its live rating and review count were used. Try again later, or connect your Google Business Profile in Settings for full review history.");
      }
      load(true);
    } catch (e: any) {
      setError(e.message || "Import failed — check Place ID in Settings");
    } finally {
      setImporting(false);
    }
  }

  if (loading) return <Card className="p-5"><Skeleton className="h-5 w-56" /><Skeleton className="mt-2 h-3 w-72" /><div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[1,2,3,4].map(i=><Skeleton key={i} className="h-[5.5rem] rounded-xl" />)}</div></Card>;
  // Only take over the whole card when there is nothing to show. If we already
  // have numbers, a failed refresh must not wipe them — it surfaces inline below.
  if (error && !data) {
    if (error.includes("No Google Place ID")) return <Card className="p-5 text-sm text-muted-foreground">Connect your Google listing in onboarding or Settings to see your Review Gap.</Card>;
    if (errorCode === "PLACES_DETAILS_QUOTA") {
      return <Card className="p-5 text-sm text-amber-700">Google&apos;s daily listing-lookup limit is used up (100 lookups/day for the whole project, resets at midnight Pacific). This card will load again automatically after the reset — nothing to fix on your side.</Card>;
    }
    return <Card className="p-5 text-sm text-red-600">{error}</Card>;
  }
  if (!data) return null;

  const gapTone =
    data.gap === "High"
      ? "bg-red-50 text-red-700 ring-red-200"
      : data.gap === "Medium"
        ? "bg-amber-50 text-amber-800 ring-amber-200"
        : data.gap === "Low"
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-muted text-muted-foreground ring-border";
  const gapDot =
    data.gap === "High" ? "bg-red-500" : data.gap === "Medium" ? "bg-amber-500" : data.gap === "Low" ? "bg-emerald-500" : "bg-slate-400";
  const needsAttention =
    data.googleListing?.nameMismatch ||
    data.you?.lastReviewSource === "feedback_db" ||
    (data.responseBehavior?.googleTotal ?? 0) === 0;

  const metrics = [
    {
      icon: Star,
      label: "Your rating",
      value: data.you.rating ?? "—",
      suffix: data.you.rating != null ? "/ 5" : "",
      note: `${(data.you.totalRatings ?? 0).toLocaleString("en-US")} reviews · feedback avg ${data.rating?.dbAvg ?? "—"}`,
    },
    {
      icon: Clock,
      label: "Last review",
      value:
        data.recency?.daysSinceLastReview === 0
          ? "Today"
          : (data.recency?.daysSinceLastReview ?? "—"),
      suffix:
        data.recency?.daysSinceLastReview != null && data.recency.daysSinceLastReview > 0
          ? data.recency.daysSinceLastReview === 1
            ? "day ago"
            : "days ago"
          : "",
      note: `${data.recency?.lastReviewAt ? daysAgoLabel(data.recency.daysSinceLastReview) : "Never"} · 30d: ${data.recency?.last30 ?? 0} · 90d: ${data.recency?.last90 ?? 0}`,
    },
    {
      icon: TrendingUp,
      label: "Pace",
      value: data.velocityHistory?.avgPerWeek ?? 0,
      suffix: "/ week",
      note: "Observed pace · no fixed target",
    },
    {
      icon: MessageSquareReply,
      label: "Replies",
      value: data.responseBehavior?.replyRate ?? "—",
      suffix: data.responseBehavior?.replyRate != null ? "%" : "",
      note: `${data.responseBehavior?.replied ?? 0}/${data.responseBehavior?.googleTotal ?? 0} replied · ${data.responseBehavior?.needsReply ?? 0} need a reply`,
    },
  ];

  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[0.9375rem] font-semibold tracking-[-0.01em]">
            <Gauge className="size-4 text-primary" />
            Google review gap
            <span className="truncate font-normal text-muted-foreground">· {data.business.name}</span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Live Google data · updated {new Date(data.fetchedAt).toLocaleString()}
            {data.cached ? " · cached" : ""} · no estimates
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size={compact ? "icon-sm" : "sm"}
            variant="ghost"
            onClick={() => load(true)}
            disabled={refreshing}
            title="Fetch fresh numbers from Google"
            aria-label="Refresh from Google"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {!compact && <span>{refreshing ? "Refreshing…" : "Refresh"}</span>}
          </Button>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${gapTone}`}>
            <span className={`size-1.5 rounded-full ${gapDot}`} />
            Gap: {data.gap}
            {data.gapDeficit ? ` · behind ${data.gapDeficit}` : ""}
          </span>
        </div>
      </div>

      <div className="space-y-4 px-5 pb-5">
        {error && (
          <div className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 ring-1 ring-amber-200">
            {errorCode === "PLACES_DETAILS_QUOTA"
              ? "Couldn't refresh: Google's daily listing-lookup limit is used up (resets at midnight Pacific). Showing your last numbers."
              : error}
          </div>
        )}

        {needsAttention && (
          <div className="rounded-xl bg-amber-50/80 p-4 text-[0.8125rem] leading-relaxed text-amber-900 ring-1 ring-amber-200">
            <ul className="space-y-1.5">
              {data.googleListing?.nameMismatch && (
                <li>
                  <span className="font-semibold">Check your listing.</span> {data.googleListing.note}
                </li>
              )}
              {data.you?.lastReviewSource === "feedback_db" && (
                <li>
                  <span className="font-semibold">Last review came from BeyondVyu feedback</span> (Google returned no
                  sample). Import public reviews for live Google recency.
                </li>
              )}
              {(data.responseBehavior?.googleTotal ?? 0) === 0 && (
                <li>
                  <span className="font-semibold">No synced Google reviews yet.</span> Import takes about 10 seconds, no
                  Google login needed.
                </li>
              )}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {(data.responseBehavior?.googleTotal ?? 0) === 0 && (
                <Button size="sm" disabled={importing} onClick={handleImport}>
                  {importing ? "Importing…" : "Import Google reviews"}
                </Button>
              )}
              {data.googleListing?.nameMismatch && (
                <Button size="sm" variant="outline" onClick={() => (window.location.href = "/dashboard/settings")}>
                  Fix listing in Settings
                </Button>
              )}
            </div>
            {importNote && <p className="mt-3 rounded-lg bg-white/70 p-2.5 text-xs text-amber-800">{importNote}</p>}
          </div>
        )}

        <div className="grid grid-cols-2 overflow-hidden rounded-xl ring-1 ring-border lg:grid-cols-4">
          {metrics.map((m, i) => (
            <div
              key={m.label}
              className={[
                "p-3.5 sm:p-4",
                i % 2 === 1 ? "border-l border-border" : "",
                i >= 2 ? "border-t border-border lg:border-t-0" : "",
                i === 2 ? "lg:border-l" : "",
              ].join(" ")}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <m.icon className="size-3.5" />
                {m.label}
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-semibold leading-none tracking-[-0.03em] tabular-nums">{m.value}</span>
                {m.suffix && <span className="text-xs font-medium text-muted-foreground">{m.suffix}</span>}
              </div>
              <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted-foreground">{m.note}</p>
            </div>
          ))}
        </div>

        {data.sentiment && (
          <div>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <PieChart className="size-3.5" />
                Sentiment in the last {data.sentiment.sample} reviews (Google and feedback)
              </p>
              <div className="flex gap-3 text-xs">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  {data.sentiment.positive}% positive
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-amber-400" />
                  {data.sentiment.neutral}% neutral
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-red-500" />
                  {data.sentiment.negative}% negative
                </span>
              </div>
            </div>
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
              {data.sentiment.positive > 0 && (
                <div className="rounded-full bg-emerald-500" style={{ width: `${data.sentiment.positive}%` }} />
              )}
              {data.sentiment.neutral > 0 && (
                <div className="rounded-full bg-amber-400" style={{ width: `${data.sentiment.neutral}%` }} />
              )}
              {data.sentiment.negative > 0 && (
                <div className="rounded-full bg-red-500" style={{ width: `${data.sentiment.negative}%` }} />
              )}
            </div>
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            You vs nearby {data.competitorBasis || "businesses"} · live Places data
          </p>
          {data.competitors?.length === 0 ? (
            <p className="rounded-xl bg-muted/50 p-3.5 text-xs text-muted-foreground">
              No nearby competitors found for this search. Your gap comes from recency and pace, not competition.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl ring-1 ring-border">
              <div className="flex items-center justify-between gap-3 bg-primary/[0.06] px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{data.business.name}</div>
                  <div className="text-xs text-muted-foreground">You</div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <span className="font-semibold">{data.you.rating ?? "—"}</span>{" "}
                  <span className="text-muted-foreground">· {(data.you.totalRatings ?? 0).toLocaleString("en-US")} reviews</span>
                </div>
              </div>
              {data.competitors.map((c: any) => (
                <div
                  key={c.placeId}
                  className="flex items-center justify-between gap-3 border-t border-border px-3.5 py-2.5 text-sm transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.address}</div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <span className="font-semibold">{c.rating}</span>{" "}
                    <span className="text-muted-foreground">· {c.totalRatings?.toLocaleString("en-US")} reviews</span>
                  </div>
                </div>
              ))}
              <div className="border-t border-border bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground">
                Nearby average: {data.competitorAverages?.avgRating} · {data.competitorAverages?.avgTotal?.toLocaleString("en-US")} reviews
              </div>
            </div>
          )}
        </div>

        {data.velocity && (
          <div className="rounded-xl bg-muted/50 p-3.5 text-[0.8125rem] leading-relaxed">
            <p className="font-semibold text-foreground">Review opportunity: {data.gap}</p>
            <p className="mt-1 text-muted-foreground">{data.velocity.message}</p>
          </div>
        )}

        {!compact && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => (window.location.href = "/dashboard/qr")}>
              Get QR code
            </Button>
            <Button size="sm" variant="outline" onClick={() => (window.location.href = "/dashboard/settings")}>
              Sync Google reviews
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
