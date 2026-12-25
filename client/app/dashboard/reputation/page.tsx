"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { api, type ReputationOverview } from "@/lib/api";
import { useBusiness } from "@/lib/business-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const WINDOWS = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "12 months" },
];

function fmtPct(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : `${value}%`;
}

function fmtAvg(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : value.toFixed(1);
}

function toneClasses(tone: "urgent" | "attention" | "info") {
  if (tone === "urgent") return "border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200";
  if (tone === "attention") return "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200";
  return "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200";
}

export default function ReputationPage() {
  const { currentBusiness, businesses, isLoading } = useBusiness();
  const [days, setDays] = useState(90);
  const [data, setData] = useState<ReputationOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const businessId = currentBusiness?.id;

  const load = useCallback(
    async (background = false) => {
      if (!businessId) return;
      background ? setRefreshing(true) : setLoading(true);
      try {
        const res = await api.reputation.overview(businessId, days);
        setData(res);
        setError(null);
      } catch (e: any) {
        setError(e?.message || "Could not load reputation data");
      } finally {
        background ? setRefreshing(false) : setLoading(false);
      }
    },
    [businessId, days],
  );

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const ratings = data?.ratings.combined;
  const distribution = useMemo(
    () => (ratings ? [...ratings.distribution].reverse() : []),
    [ratings],
  );

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading businesses…</div>;
  }

  if (!businessId) {
    return (
      <div className="p-6">
        Create a business first. Found {businesses.length} businesses but none active — try refreshing
        or switching business from the sidebar.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reputation</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real ratings, review activity and response backlog for {currentBusiness?.name}. Every number
            comes from private feedback, synced Google reviews, or requests you actually sent.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
            aria-label="Reporting window"
          >
            {WINDOWS.map((option) => (
              <option key={option.days} value={option.days}>
                Last {option.label}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => load(true)} disabled={refreshing}>
            {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <Card className="flex flex-col gap-2 border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" />
            {error}
          </div>
          <div>
            <Button size="sm" variant="outline" onClick={() => load()}>
              Try again
            </Button>
          </div>
        </Card>
      )}

      {loading && !data && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Building your reputation report…
        </div>
      )}

      {data && ratings && (
        <>
          {/* At a glance */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Star className="size-4 text-amber-500" />
                Average rating
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-3xl font-black text-foreground">{fmtAvg(ratings.average)}</span>
                <span className="text-sm text-muted-foreground">/ 5</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {ratings.total > 0
                  ? `${ratings.total} review${ratings.total === 1 ? "" : "s"}: ${data.ratings.feedback.total} private, ${data.ratings.google.total} Google`
                  : "No private feedback or Google reviews in this window yet."}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <BarChart3 className="size-4 text-sky-500" />
                Review volume
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-black text-foreground">{ratings.last30}</span>
                <span className="text-sm text-muted-foreground">last 30 days</span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                {ratings.velocityChangePct === null ? (
                  ratings.last30 > 0 ? "No prior 30-day history to compare." : "Nothing in the last 30 days."
                ) : ratings.velocityChangePct >= 0 ? (
                  <>
                    <TrendingUp className="size-3.5 text-emerald-600" />
                    {ratings.velocityChangePct}% vs the prior 30 days ({ratings.previous30})
                  </>
                ) : (
                  <>
                    <TrendingDown className="size-3.5 text-red-600" />
                    {Math.abs(ratings.velocityChangePct)}% vs the prior 30 days ({ratings.previous30})
                  </>
                )}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <MessageSquare className="size-4 text-indigo-500" />
                Google reply rate
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-3xl font-black text-foreground">
                  {data.google.connected ? fmtPct(data.responses.google.responseRatePct) : "—"}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.google.connected
                  ? `${data.responses.google.needsReply} awaiting a reply · ${data.responses.google.replied} replied`
                  : "Connect your Google Business Profile to see reply backlog."}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Send className="size-4 text-emerald-500" />
                Review requests
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-black text-foreground">{data.requests.sent}</span>
                <span className="text-sm text-muted-foreground">sent</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Email {data.requests.byChannel.email} · SMS {data.requests.byChannel.sms} · WhatsApp{" "}
                {data.requests.byChannel.whatsapp}
              </p>
            </Card>
          </div>

          {/* Next actions */}
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">What needs attention</h2>
              <span className="text-[11px] text-muted-foreground">
                Generated from the data in this window
              </span>
            </div>
            {data.followUps.length === 0 ? (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                <p>Nothing urgent right now. Keep review requests going and reply to new reviews within a day or two.</p>
              </div>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {data.followUps.map((item) => (
                  <div key={item.id} className={`rounded-xl border p-3 ${toneClasses(item.tone)}`}>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="mt-1 text-xs opacity-90">{item.detail}</p>
                    <Link
                      href={item.href}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2"
                    >
                      {item.actionLabel}
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Ratings + responses */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Rating distribution</h2>
                <span className="text-[11px] text-muted-foreground">
                  {ratings.total} review{ratings.total === 1 ? "" : "s"} in this window
                </span>
              </div>
              {ratings.total === 0 ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  No ratings yet. Share your QR or send a review request to collect the first one.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {distribution.map((row) => (
                    <div key={row.stars} className="flex items-center gap-2 text-xs">
                      <span className="flex w-10 items-center gap-0.5 text-muted-foreground">
                        {row.stars}
                        <Star className="size-3 fill-amber-400 text-amber-400" />
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right tabular-nums text-muted-foreground">
                        {row.count} · {row.pct}%
                      </span>
                    </div>
                  ))}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-border bg-muted/30 p-2">
                      <p className="text-muted-foreground">Private feedback</p>
                      <p className="font-semibold text-foreground">
                        {fmtAvg(data.ratings.feedback.average)}/5 · {data.ratings.feedback.total}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/30 p-2">
                      <p className="text-muted-foreground">Google reviews</p>
                      <p className="font-semibold text-foreground">
                        {fmtAvg(data.ratings.google.average)}/5 · {data.ratings.google.total}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Response backlog</h2>
                <span className="text-[11px] text-muted-foreground">Google: all synced · feedback: this window</span>
              </div>
              <div className="mt-3 space-y-3">
                <div className="rounded-xl border border-border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground">
                      Google reviews
                      <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                        ({data.google.reviewsSynced} synced)
                      </span>
                    </p>
                    <Link href="/v2/gbp" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      Open
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                  {data.google.connected ? (
                    <>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {data.responses.google.needsReply} need a reply · {data.responses.google.replied} replied ·{" "}
                        {fmtPct(data.responses.google.responseRatePct)} response rate
                      </p>
                      {data.responses.google.oldestWaitingDays !== null && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
                          <Clock className="size-3.5" />
                          Oldest unanswered review: {data.responses.google.oldestWaitingDays} day
                          {data.responses.google.oldestWaitingDays === 1 ? "" : "s"} old
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Not connected.{" "}
                      <Link href="/dashboard/settings" className="font-medium text-primary hover:underline">
                        Connect Google
                      </Link>{" "}
                      to sync reviews and replies.
                    </p>
                  )}
                  <p className="mt-2 text-[10px] text-muted-foreground">{data.responses.google.medianResponseReason}</p>
                </div>

                <div className="rounded-xl border border-border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground">Private feedback</p>
                    <Link href="/dashboard/inbox" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      Open inbox
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {data.responses.feedback.replied} replied · {data.responses.feedback.needsFollowUp} awaiting a reply
                  </p>
                  {data.responses.feedback.lowRatingUnresolved > 0 && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-red-700 dark:text-red-300">
                      <AlertTriangle className="size-3.5" />
                      {data.responses.feedback.lowRatingUnresolved} low-rating guest
                      {data.responses.feedback.lowRatingUnresolved === 1 ? "" : "s"} without a completed reply
                    </p>
                  )}
                  <p className="mt-2 text-[10px] text-muted-foreground">{data.responses.feedback.medianResponseReason}</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Requests */}
          <Card className="p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Review requests</h2>
                <p className="text-xs text-muted-foreground">
                  Requests sent in this window and the feedback they can be matched to.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" render={<Link href="/dashboard/qr" />} nativeButton={false}>
                  Send a request
                </Button>
                <Button size="sm" variant="ghost" render={<Link href="/dashboard/whatsapp?tab=automations" />} nativeButton={false}>
                  Automate
                </Button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-[11px] text-muted-foreground">By channel</p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {data.requests.byChannel.email} email · {data.requests.byChannel.sms} SMS ·{" "}
                  {data.requests.byChannel.whatsapp} WhatsApp
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-[11px] text-muted-foreground">Matched feedback (lower bound)</p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {data.requests.matchedFeedback} matched · {fmtPct(data.requests.matchRatePct)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-[11px] text-muted-foreground">WhatsApp status (Meta webhook)</p>
                <p className="mt-1 text-xs text-foreground">
                  {data.requests.whatsappStatus.sent} sent · {data.requests.whatsappStatus.delivered} delivered ·{" "}
                  {data.requests.whatsappStatus.read} read · {data.requests.whatsappStatus.failed} failed
                </p>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">{data.requests.note}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              A WhatsApp message counts as delivered or read only after Meta&apos;s webhook says so. An accepted API
              request is shown as <strong>sent</strong>, never as delivered.
            </p>
          </Card>

          {/* Themes */}
          <Card className="p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">What customers talk about</h2>
                <p className="text-xs text-muted-foreground">
                  Extracted from {data.themes.analysedReviews} written review
                  {data.themes.analysedReviews === 1 ? "" : "s"} in this window. Keyword themes, not an AI score.
                </p>
              </div>
              <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                {data.themes.praises.length} positive · {data.themes.complaints.length} negative
              </span>
            </div>

            {data.themes.analysedReviews === 0 ? (
              <p className="mt-3 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                No written review text in this window yet. Ratings without comments are counted in the numbers
                above but cannot produce themes.
              </p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 p-3 dark:border-emerald-900/60">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Praised</p>
                  {data.themes.praises.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">No recurring praise phrase found.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {data.themes.praises.map((item) => (
                        <li key={item.phrase} className="flex items-center justify-between gap-2">
                          <span className="capitalize text-foreground">{item.phrase}</span>
                          <span className="text-xs text-muted-foreground">
                            {item.count} mention{item.count === 1 ? "" : "s"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-xl border border-amber-200 p-3 dark:border-amber-900/60">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">Complained about</p>
                  {data.themes.complaints.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">No recurring complaint phrase found.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {data.themes.complaints.map((item) => (
                        <li key={item.phrase} className="flex items-center justify-between gap-2">
                          <span className="capitalize text-foreground">{item.phrase}</span>
                          <span className="text-xs text-muted-foreground">
                            {item.count} mention{item.count === 1 ? "" : "s"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </Card>

          {/* Google sync + AI visibility */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-sky-500" />
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Google Business Profile</h2>
              </div>
              {data.google.connected ? (
                <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <p className="text-foreground">
                    Connected · {data.google.reviewsSynced} review
                    {data.google.reviewsSynced === 1 ? "" : "s"} synced
                  </p>
                  <p>
                    Last review:{" "}
                    {data.google.lastReviewAt ? new Date(data.google.lastReviewAt).toLocaleDateString() : "none yet"}
                  </p>
                  <p>
                    Last sync:{" "}
                    {data.google.lastSyncedAt ? new Date(data.google.lastSyncedAt).toLocaleString() : "not recorded"}
                  </p>
                  <p>
                    Reviews appear only after a sync. New reviews are picked up when you sync or when Google sends a
                    notification.
                  </p>
                  <div className="pt-2">
                    <Button size="sm" variant="outline" render={<Link href="/v2/gbp" />} nativeButton={false}>
                      Manage Google reviews
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-2 text-xs text-muted-foreground">
                  <p>Not connected. Google rating, review velocity and reply backlog stay empty until you connect.</p>
                  <Button size="sm" render={<Link href="/dashboard/settings" />} nativeButton={false}>
                    Connect Google Business Profile
                  </Button>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-violet-500" />
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Does AI recommend you?</h2>
              </div>
              {data.aiVisibility?.live ? (
                <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <p className="text-2xl font-black text-foreground">
                    {data.aiVisibility.namedAnswers}
                    <span className="text-sm font-medium text-muted-foreground"> of {data.aiVisibility.totalAnswers} AI answers named you</span>
                  </p>
                  <p>
                    ChatGPT, Perplexity and Gemini, checked {new Date(data.aiVisibility.createdAt).toLocaleDateString()}. Re-check monthly to see the trend.
                  </p>
                  <div className="pt-2">
                    <Button size="sm" variant="outline" render={<Link href="/dashboard/reputation/ai-visibility" />} nativeButton={false}>
                      See who AI recommends
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-2 text-xs text-muted-foreground">
                  <p>
                    We ask ChatGPT, Perplexity and Gemini what your customers ask — &ldquo;best {"…"} in your town&rdquo; — and show
                    whether they name you, who they name instead, and what to fix.
                  </p>
                  <Button size="sm" variant="outline" render={<Link href="/dashboard/reputation/ai-visibility" />} nativeButton={false}>
                    {data.aiVisibility ? "Run a live check" : "Run your free check"}
                  </Button>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-5">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-foreground">
                Methodology &amp; limits
              </summary>
              <div className="mt-3 grid gap-4 text-xs text-muted-foreground md:grid-cols-2">
                <div>
                  <p className="font-medium text-foreground">Sources</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {data.methodology.sources.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-foreground">What we do not do</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {data.methodology.excluded.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Window: last {data.windowDays} days, generated {new Date(data.generatedAt).toLocaleString()}.
              </p>
            </details>
          </Card>
        </>
      )}
    </div>
  );
}
