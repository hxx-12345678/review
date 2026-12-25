"use client";

import { Suspense, useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Receipt, Loader2, AlertCircle, IndianRupee, Download, ArrowUpDown, Calendar, Building2, ExternalLink, Sparkles, Info } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/dashboard/page-header";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useBusiness } from "@/lib/business-context";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { currencyForCountry } from "@/lib/regional-pricing";
import { SubscribeConfirmDialog } from "@/components/billing/subscribe-confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

type Plan = {
  id: string;
  name: string;
  slug: string;
  price: number;
  interval: string;
  creditsLimit: number;
  businessLimit: number;
  features: string[];
  description: string;
  sortOrder: number;
  currency?: string;
};

type Balance = {
  creditsUsed: number;
  creditsLimit: number;
  creditsTopUpBalance: number;
  monthlyRemaining: number;
  totalRemaining: number;
  autoRechargeEnabled: boolean;
  autoRechargeThreshold: number;
  autoRechargeAmount: number;
};

// The plan rows are seeded in the database and are insert-only, so production
// may still contain feature strings from older versions. Normalise them in the
// UI instead of repeating claims the product cannot support today.
const PLAN_FEATURE_REPLACEMENTS: Record<string, string | null> = {
  "Team roles (5 users)": null,
  "Team roles (15 users)": null,
  "Full Multi-Unit Command Center": "Multi-location dashboards",
  "Closed-Loop Guest Recovery": "Feedback-to-resolution workflow",
  "Complaint-to-Task Engine (2h/12h SLA)": "Task workflow with 24h/48h follow-up targets",
  "Table & Server attribution analytics": "Touchpoint attribution analytics",
  "Multi-unit unified inbox": "Per-location review inbox",
  "WhatsApp review collection": "WhatsApp review requests (own WABA)",
  "Operational Task SLA alerts": "Task & resolution workflow",
  "Dedicated account manager": "Priority support",
  "Dedicated support": "Priority support",
  "VIP Priority SLA": "Priority support",
  "Custom AI training on your data": "Custom onboarding & workflow configuration",
};

function sanitizePlanFeatures(features: string[]): string[] {
  return features.flatMap((feature) => {
    const replacement = PLAN_FEATURE_REPLACEMENTS[feature];
    if (replacement === null) return [];
    return [replacement ?? feature];
  });
}

/** Monthly and yearly rows of the same plan family share an identity. */
// The tier, without interval or currency: "starter-yearly-cad" -> "starter".
// /plans only returns the business's own currency, so a slug chosen on the
// pricing page in another currency still opens the matching local plan.
function planFamily(slug: string): string {
  return String(slug || "").replace(/-(usd|cad|gbp)$/, "").replace(/-yearly$/, "");
}

function locationLabel(limit: number): string {
  if (limit >= 999999) return "Unlimited locations";
  return limit === 1 ? "1 location" : `Up to ${limit} locations`;
}

function creditsLabel(limit: number): string {
  return limit >= 999999 ? "Unlimited AI credits" : `${limit.toLocaleString()} AI credits/mo`;
}

export default function BillingPageWrapper() {
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <BillingPage />
    </Suspense>
  );
}

function BillingSkeleton() {
  return (
    <>
      <PageHeader title="Billing" description="Manage your plan, AI credits, renewal date and invoices." />
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    </>
  );
}

function BillingPage() {
  const { user, loading: authLoading } = useAuth();
  const { businesses, refreshBusinesses } = useBusiness();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<any>(null);
  const [previousSubscription, setPreviousSubscription] = useState<any>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [creditPacks, setCreditPacks] = useState<{ credits: number; amount: number; label: string }[]>([]);
  const [topUpLoading, setTopUpLoading] = useState(false);
  const [autoRechargeSaving, setAutoRechargeSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [changingPlan, setChangingPlan] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [changePlanOpen, setChangePlanOpen] = useState(false);
  const [changePlanResult, setChangePlanResult] = useState<{ message: string; upgrade: boolean; immediate: boolean; scheduledDate?: string; upiNote?: string } | null>(null);
  const [selectedMonthlyPlan, setSelectedMonthlyPlan] = useState<Plan | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelOther, setCancelOther] = useState("");

  const success = searchParams.get("success");
  const paymentId = searchParams.get("payment_id");
  const errorType = searchParams.get("error");
  const topupResult = searchParams.get("topup");
  const topupCredits = searchParams.get("credits");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, subRes, balanceRes, packsRes] = await Promise.all([
        api.payments.plans(),
        api.payments.subscription(),
        api.payments.creditBalance(),
        api.payments.creditPacks().catch(() => ({ packs: [] })),
      ]);
      setPlans(plansRes.plans);
      setSubscription(subRes.subscription);
      setPreviousSubscription(subRes.previous || null);
      setCreditPacks(packsRes.packs || []);
      if (balanceRes.balance) {
        setBalance(balanceRes.balance);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load plan info");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user && !authLoading) {
      router.replace("/login");
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user || authLoading) return;
    loadData();
    if (paymentId) {
      const timer = setTimeout(() => loadData(), 3000);
      return () => clearTimeout(timer);
    }
  }, [user, authLoading, paymentId, loadData]);

  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(""), 8000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  // Arriving from /pricing with ?plan=… (or from signup, which stores the
  // choice) opens the checkout for that exact plan instead of making the owner
  // find it again. Runs once, and only when they are not already on it.
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    if (deepLinkApplied.current || loading || plans.length === 0) return;
    let requested: string | null = searchParams.get("plan");
    if (!requested) {
      try {
        requested = localStorage.getItem("beyondvyu_pending_plan");
      } catch {
        requested = null;
      }
    }
    if (!requested) return;
    deepLinkApplied.current = true;
    if (subscription && planFamily(subscription.plan.slug) === planFamily(requested)) return;
    const match = plans.find(
      (p) => planFamily(p.slug) === planFamily(requested) && p.interval === "month" && p.price > 0,
    );
    if (match) {
      setSelectedMonthlyPlan(match);
      setConfirmOpen(true);
    }
    try {
      localStorage.removeItem("beyondvyu_pending_plan");
    } catch {
      // Nothing to clean up if storage is unavailable.
    }
  }, [loading, plans, searchParams, subscription]);

  const yearlyPlanPairs = useMemo(() => {
    const pairs: Record<string, { monthly: Plan; yearly: Plan | null }> = {};
    for (const plan of plans) {
      if (plan.interval === "year") {
        const baseSlug = plan.slug.replace("-yearly", "");
        if (!pairs[baseSlug]) pairs[baseSlug] = { monthly: null as any, yearly: null };
        pairs[baseSlug].yearly = plan;
      }
    }
    for (const plan of plans) {
      if (plan.interval === "month") {
        const baseSlug = plan.slug;
        if (!pairs[baseSlug]) pairs[baseSlug] = { monthly: plan, yearly: null };
        else pairs[baseSlug].monthly = plan;
      }
    }
    return pairs;
  }, [plans]);

  const displayPlans = useMemo(() => {
    return plans.filter((p) => p.price > 0 && p.interval === "month");
  }, [plans]);

  // Invoices can belong to the current subscription or a prior one (e.g. after
  // upgrading). Merge both so history is never hidden.
  const allInvoices = useMemo(() => {
    const merged = [
      ...(subscription?.invoices || []),
      ...(previousSubscription?.invoices || []),
    ];
    const byId = new Map<string, any>();
    for (const inv of merged) {
      if (inv?.id) byId.set(inv.id, inv);
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [subscription?.invoices, previousSubscription?.invoices]);

  const computeUsage = useCallback(() => {
    if (!balance) return { monthlyPct: 0, monthlyUsed: 0, monthlyLimit: 0, topUpBalance: 0, totalRemaining: 0 };
    const monthlyUsed = balance.creditsUsed ?? 0;
    const monthlyLimit = balance.creditsLimit ?? 0;
    const topUpBalance = balance.creditsTopUpBalance ?? 0;
    const monthlyPct = monthlyLimit > 0 ? Math.min(100, Math.round((monthlyUsed / monthlyLimit) * 100)) : 0;
    const totalRemaining = balance.totalRemaining ?? 0;
    return { monthlyPct, monthlyUsed, monthlyLimit, topUpBalance, totalRemaining };
  }, [balance]);

  const activeCurrency = useMemo(() => {
    // Older rows may predate a stored currency; derive it from the country.
    return businesses[0]?.currency || (businesses[0]?.country ? currencyForCountry(businesses[0].country) : "INR");
  }, [businesses]);

  // Credit top-ups and auto-recharge currently create INR Razorpay payment
  // links only. Showing them to a USD account would display a converted price
  // the checkout cannot honour, so route international accounts to support.
  const canTopUp = activeCurrency === "INR";

  function taxLabel(currency: string) {
    const c = currency.toUpperCase();
    return c === "INR" ? "incl. GST" : c === "CAD" ? "excl. GST/HST" : c === "GBP" ? "excl. VAT" : "excl. sales tax";
  }

  function formatPrice(subunits: number, currency = activeCurrency) {
    return formatCurrency(subunits, currency);
  }

  /** Monthly-equivalent price so yearly and monthly plans compare fairly. */
  function monthlyEquivalent(paise: number, interval: string) {
    const months =
      interval === "year" ? 12 : interval === "quarter" ? 3 : interval === "week" ? 12 / 52 : interval === "day" ? 1 / 30 : 1;
    return Math.round(paise / months);
  }

  async function handleSubscribeClick(planId: string) {
    const monthly = plans.find((p) => p.id === planId && p.interval === "month");
    if (monthly) {
      setSelectedMonthlyPlan(monthly);
      setConfirmOpen(true);
    }
  }

  async function handleConfirmSubscribe(planId: string) {
    setSubscribing(true);
    setError("");
    try {
      const res = await api.payments.createSubscription(planId);
      setConfirmOpen(false);

      if (res.subscription.status === "active") {
        await loadData();
        await refreshBusinesses();
        setSuccessMsg("Plan activated!");
        return;
      }

      if (!res.razorpaySubscriptionId || !res.keyId) {
        throw new Error("Payment gateway not properly configured");
      }

      const planName = res.subscription?.plan?.name || "Selected";

      if (!window.Razorpay) {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        await new Promise<void>((resolve, reject) => {
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Failed to load Razorpay SDK"));
          document.body.appendChild(script);
        });
      }

      const options = {
        key: res.keyId,
        subscription_id: res.razorpaySubscriptionId,
        name: "BEYONDVYU",
        description: `${planName} Plan`,
        handler: function (response: any) {
          window.location.href =
            `/payment/success` +
            `?payment_id=${response.razorpay_payment_id}` +
            `&subscription_id=${response.razorpay_subscription_id}` +
            `&signature=${response.razorpay_signature}`;
        },
        prefill: { email: user?.email || "", contact: "" },
        theme: { color: "#0f172a" },
        modal: {
          ondismiss: function () {
            api.payments.cancelPending().catch(() => {});
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response: any) {
        // Throwing inside a Razorpay callback is swallowed — surface it.
        setError(response.error?.description || "Payment failed. No money was taken.");
      });
      rzp.open();
    } catch (err: any) {
      setError(err.message || "Failed to start subscription");
    } finally {
      setSubscribing(false);
    }
  }

  async function handleCancel() {
    // Razorpay cannot "un-cancel" a subscription, so there is no undo. The
    // previous UI called cancel() from the undo path, which just cancelled
    // again. We only open the confirmation dialog here.
    setCancelReason("");
    setCancelOther("");
    setCancelDialogOpen(true);
  }

  async function confirmCancel() {
    if (!cancelReason) {
      setError("Please select a reason for cancelling");
      return;
    }
    setCancelling(true);
    setError("");
    try {
      const res = await api.payments.cancel();
      setSuccessMsg(res.message || `Subscription cancelled — access until ${subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }) : "period end"}. ${isWithinRefundWindow ? "Full refund will be processed in 5–10 business days." : "No prorated refund — future charges are stopped."} Any prepaid top-up credits remain on your account.`);
      setCancelDialogOpen(false);
      await loadData();
      // log reason for analytics / retention
      try { await fetch("/api/activity/log", { method: "POST" } as any); } catch {}
    } catch (err: any) {
      setError(err.message || "Failed to cancel subscription");
    } finally {
      setCancelling(false);
    }
  }

  const isWithinRefundWindow = useMemo(() => {
    // Match the server: the window runs from the most recent captured
    // *subscription* charge (top-up invoices are a separate purchase).
    const latestCaptured = subscription?.invoices?.find(
      (inv: any) => (inv.kind ?? "subscription") === "subscription" && inv.status === "captured",
    );
    const chargeAt = latestCaptured?.createdAt || subscription?.currentPeriodStart;
    if (!chargeAt) return false;
    return Date.now() - new Date(chargeAt).getTime() <= 7 * 24 * 60 * 60 * 1000;
  }, [subscription?.invoices, subscription?.currentPeriodStart]);

  // The "Receipt" shortcut must never point at a credit top-up payment.
  const latestReceiptInvoice = useMemo(
    () =>
      subscription?.invoices?.find(
        (inv: any) => (inv.kind ?? "subscription") === "subscription" && inv.razorpayPaymentId,
      ) ?? null,
    [subscription?.invoices],
  );

  async function handleTopUp(credits: number) {
    setTopUpLoading(true);
    setError("");
    try {
      const res = await api.payments.createTopUp(credits);
      if (res.shortUrl) {
        window.location.href = res.shortUrl;
      } else {
        await loadData();
      }
    } catch (err: any) {
      setError(err.message || "Failed to start the top-up");
    } finally {
      setTopUpLoading(false);
    }
  }

  async function toggleAutoRecharge(enabled: boolean) {
    setAutoRechargeSaving(true);
    setError("");
    try {
      await api.payments.autoRecharge({
        enabled,
        threshold: balance?.autoRechargeThreshold ?? 20,
        amount: balance?.autoRechargeAmount ?? 100,
      });
      await loadData();
    } catch (err: any) {
      setError(err.message || "Failed to update auto-recharge");
    } finally {
      setAutoRechargeSaving(false);
    }
  }

  async function handleChangePlan(planId: string) {
    setChangingPlan(true);
    setError("");
    try {
      const res = await api.payments.updateSubscription(planId);
      setChangePlanResult({
        message: res.message,
        upgrade: res.upgrade,
        immediate: res.immediate,
        scheduledDate: res.scheduledDate,
      });
      // Close the dialog on success — the result banner below confirms what
      // happened. Leaving it open made users re-click plans thinking nothing ran.
      setChangePlanOpen(false);
      await loadData();
      await refreshBusinesses();
    } catch (err: any) {
      setError(err.message || "Failed to change plan");
    } finally {
      setChangingPlan(false);
    }
  }

  if (!user && !authLoading) return null;

  if (authLoading || loading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  const { monthlyPct, monthlyUsed, monthlyLimit, topUpBalance, totalRemaining } = computeUsage();
  const isFreePlan = subscription?.plan?.slug === "free";
  const exhausted = monthlyLimit > 0 && monthlyUsed >= monthlyLimit && topUpBalance <= 0;
  const warning = monthlyPct >= 80 && !exhausted && topUpBalance <= 0;

  const pair = selectedMonthlyPlan
    ? yearlyPlanPairs[selectedMonthlyPlan.slug]
    : null;

  return (
    <>
      <PageHeader title="Billing" description="Manage your plan, AI credits, renewal date and invoices." />

      <div className="space-y-6 p-4 sm:p-6 lg:p-8">
        {success === "true" && paymentId && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <p className="flex items-center gap-2 font-medium">
              <Check className="size-4" />
              Payment successful! Your subscription is being activated.
            </p>
            <p className="mt-1 text-green-600">It may take a few minutes to reflect.</p>
            <a
              href={`/api/payments/receipt/${paymentId}`}
              target="_blank"
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-green-700 underline hover:text-green-800"
            >
              <Download className="size-3.5" />
              Download Receipt
            </a>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <p className="flex items-center gap-2 font-medium">
              <Check className="size-4" />
              {successMsg}
            </p>
          </div>
        )}

        {changePlanResult && (
          <div className={`rounded-xl border p-4 text-sm ${changePlanResult.upgrade ? "border-green-200 bg-green-50 text-green-800" : "border-blue-200 bg-blue-50 text-blue-800"}`}>
            <p className="flex items-center gap-2 font-medium">
              {changePlanResult.upgrade ? <ArrowUpDown className="size-4" /> : <Calendar className="size-4" />}
              {changePlanResult.message}
            </p>
            {!changePlanResult.immediate && changePlanResult.scheduledDate && (
              <p className="mt-1 opacity-80">
                Scheduled for {new Date(changePlanResult.scheduledDate).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" })}
              </p>
            )}
            <button onClick={() => setChangePlanResult(null)} className="mt-1 text-xs underline opacity-70 hover:opacity-100">Dismiss</button>
          </div>
        )}

        {topupResult === "success" && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <p className="flex items-center gap-2 font-medium">
              <Check className="size-4" />
              Top-up complete{topupCredits ? ` — ${Number(topupCredits).toLocaleString()} credits added` : ""}.
            </p>
          </div>
        )}

        {topupResult === "error" && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4" />
              We couldn&apos;t confirm your top-up. If you were charged, the credits will be added automatically — or contact support.
            </p>
          </div>
        )}

        {success === "false" && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4" />
              {errorType === "invalid_signature" ? "Payment verification failed. Please contact support." :
               errorType === "gateway_not_configured" ? "Payment gateway is not configured properly." :
               errorType === "missing_params" ? "Invalid payment response from gateway." :
               "Payment could not be completed. Please try again."}
            </p>
          </div>
        )}

        {error && !success && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4" />
              {error}
            </p>
          </div>
        )}

        {/* ── AT A GLANCE ── */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">Current plan</p>
                <Badge variant="secondary" className="text-[11px]">
                  {subscription?.cancelledAt ? "Cancelling" : subscription?.status || "free"}
                </Badge>
              </div>
              <p className="mt-2 text-lg font-semibold">
                {subscription?.plan?.name?.replace(/ \(Monthly\)$/, "") || "Free"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {subscription?.plan && subscription.plan.slug !== "free"
                  ? `${formatPrice(subscription.plan.price)}/${subscription.plan.interval}`
                  : "No card required"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">AI credits left</p>
                <Sparkles className="size-4 text-primary" />
              </div>
              <p className={cn("mt-2 text-lg font-semibold tabular-nums", totalRemaining <= 0 && "text-red-600")}>
                {totalRemaining.toLocaleString()}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", exhausted ? "bg-red-500" : warning ? "bg-amber-500" : "bg-primary")}
                  style={{ width: `${monthlyPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {monthlyUsed.toLocaleString()} of {monthlyLimit.toLocaleString()} monthly credits used
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {subscription?.cancelledAt ? "Access until" : "Next renewal"}
                </p>
                <Calendar className="size-4 text-muted-foreground" />
              </div>
              <p className="mt-2 text-lg font-semibold">
                {subscription?.currentPeriodEnd && subscription?.plan?.slug !== "free"
                  ? new Date(subscription.currentPeriodEnd).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })
                  : "No renewal"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {subscription?.plan?.slug === "free"
                  ? "Upgrade when you need more locations or AI actions."
                  : subscription?.cancelledAt
                    ? "Your plan will not renew after this date."
                    : "Cancel anytime from this page."}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* ── CREDIT USAGE CARD ── */}
        {balance && (
          <Card className={cn(exhausted && "border-red-500/40", warning && "border-amber-500/40")}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Sparkles className="size-5 text-primary" />
                  Credit Usage
                </span>
                <Badge variant={exhausted ? "destructive" : warning ? "secondary" : "default"}>
                  {exhausted ? "Exhausted" : `${totalRemaining} left`}
                </Badge>
              </CardTitle>
              <CardDescription>
                {subscription?.plan?.name || "Free"} plan &middot; {monthlyLimit} monthly credits
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Monthly credits bar */}
              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Monthly credits</span>
                  <span className="font-medium tabular-nums">{monthlyUsed} / {monthlyLimit}</span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      exhausted ? "bg-red-500" : warning ? "bg-amber-500" : "bg-primary"
                    )}
                    style={{ width: `${monthlyPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Monthly credits reset on your billing date. Unused monthly credits do not roll over.
                </p>
              </div>

              {/* Total remaining */}
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3 text-sm">
                  <span className="font-medium">Monthly remaining</span>
                  <span className="font-bold tabular-nums">{Math.max(0, monthlyLimit - monthlyUsed).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3 text-sm">
                  <span className="font-medium">Top-up balance</span>
                  <span className="font-bold tabular-nums">{topUpBalance.toLocaleString()}</span>
                </div>
              </div>

              <div className="rounded-lg border p-3">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Info className="size-4 text-muted-foreground" />
                  What uses credits
                </p>
                <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                  <li className="flex items-center justify-between gap-3">
                    <span>AI reply draft</span>
                    <span className="font-medium text-foreground">1 credit</span>
                  </li>
                  <li className="flex items-center justify-between gap-3">
                    <span>AI review insights</span>
                    <span className="font-medium text-foreground">2 credits</span>
                  </li>
                  <li className="flex items-center justify-between gap-3">
                    <span>AI visibility check (after the first free check)</span>
                    <span className="font-medium text-foreground">2 credits</span>
                  </li>
                </ul>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  A provider failure that falls back to a deterministic draft does not consume credits.
                </p>
              </div>
            </CardContent>
            {!isFreePlan && (
              <CardFooter className="flex-col gap-3">
                <div className="flex w-full gap-2">
                  <Button variant="outline" size="sm" className="flex-1 gap-1.5" onClick={() => setChangePlanOpen(true)}>
                    <ArrowUpDown className="size-3.5" />
                    Change Plan
                  </Button>
                  {latestReceiptInvoice && (
                    <Button variant="outline" size="sm" className="flex-1 gap-1.5"
                      onClick={() => window.open(`/api/payments/receipt/${latestReceiptInvoice.razorpayPaymentId}`, "_blank")}>
                      <Receipt className="size-3.5" />
                      Receipt
                    </Button>
                  )}
                </div>
              </CardFooter>
            )}
          </Card>
        )}

        {/* ── CREDIT TOP-UP ── */}
        {canTopUp && creditPacks.length > 0 && (
          <Card id="topup" className="scroll-mt-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-5 text-primary" />
                Need more credits?
              </CardTitle>
              <CardDescription>
                One-time top-ups are billed in INR. They are used after your monthly allowance and don&apos;t expire while your account is active.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {creditPacks.map((pack) => (
                  <Button
                    key={pack.credits}
                    variant="outline"
                    className="justify-between"
                    onClick={() => handleTopUp(pack.credits)}
                    disabled={topUpLoading}
                  >
                    <span className="flex items-center gap-1.5">
                      <IndianRupee className="size-3.5" />
                      {pack.credits.toLocaleString()} credits
                    </span>
                    <span className="font-semibold">{formatPrice(pack.amount)}</span>
                  </Button>
                ))}
              </div>
              {balance && (
                <div className="flex flex-col gap-3 rounded-lg border p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">Auto top-up reminder</p>
                    <p className="text-xs text-muted-foreground">
                      When you drop below {balance.autoRechargeThreshold} credits, we&apos;ll email you a secure payment link to add {balance.autoRechargeAmount}.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={balance.autoRechargeEnabled ? "default" : "outline"}
                    onClick={() => toggleAutoRecharge(!balance.autoRechargeEnabled)}
                    disabled={autoRechargeSaving}
                  >
                    {autoRechargeSaving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : balance.autoRechargeEnabled ? (
                      "On"
                    ) : (
                      "Off"
                    )}
                  </Button>
                </div>
              )}
              {topUpLoading && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" /> Opening secure payment…
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {!canTopUp && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-5 text-primary" />
                Need more AI capacity?
              </CardTitle>
              <CardDescription>
                Self-serve credit top-ups are currently available in INR only. Accounts billed in USD, CAD or GBP can add capacity by moving up a plan or by contacting support.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="gap-2" onClick={() => window.open("mailto:support@beyondvyu.com?subject=Additional%20AI%20capacity", "_blank")}>
                <ExternalLink className="size-4" />
                Contact support
              </Button>
            </CardContent>
          </Card>
        )}

        {/* ── SUBSCRIPTION DETAILS ── */}
        {subscription && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Subscription
                <Badge variant={
                  subscription.cancelledAt && subscription.status === "active" ? "secondary" :
                  subscription.status === "active" ? "default" : "secondary"
                }>
                  {subscription.cancelledAt && subscription.status === "active" ? "Cancelling" : subscription.status}
                </Badge>
              </CardTitle>
              <CardDescription>
                {subscription.plan.name} &middot; {formatPrice(subscription.plan.price)}/{subscription.plan.interval}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Building2 className="size-3.5" />
                    Businesses
                  </span>
                  <span className="font-medium">{businesses.length} / {subscription.businessLimit}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      businesses.length >= subscription.businessLimit ? "bg-red-500" : "bg-primary"
                    )}
                    style={{ width: `${Math.min(100, Math.round((businesses.length / subscription.businessLimit) * 100))}%` }}
                  />
                </div>
                {subscription.currentPeriodEnd && subscription.plan.slug !== "free" && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{subscription.cancelledAt ? "Access until" : "Current period ends"}</span>
                    <span className="font-medium">{new Date(subscription.currentPeriodEnd).toLocaleDateString()}</span>
                  </div>
                )}
                {subscription.pendingPlanId && subscription.pendingPlan && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                    <p className="flex items-center gap-1.5 font-medium">
                      <Calendar className="size-4" />
                      Scheduled plan change
                    </p>
                    <p className="mt-0.5 text-blue-600">
                      Changing to <strong>{subscription.pendingPlan.name}</strong> on {subscription.scheduledChangeAt
                        ? new Date(subscription.scheduledChangeAt).toLocaleDateString()
                        : "next billing date"}
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter className="flex-col gap-3">
              {subscription.currentPeriodEnd && !subscription.cancelledAt && subscription.plan.slug !== "free" && (
                <div className="flex items-center justify-between text-xs text-muted-foreground px-1 pb-1 border-b w-full">
                  <span>Next billing date</span>
                  <span className="font-medium text-foreground">
                    {new Date(subscription.currentPeriodEnd).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" })}
                  </span>
                </div>
              )}
              <div className="flex gap-3 w-full">
                {subscription.plan.slug !== "free" && !subscription.cancelledAt && (
                  <Button variant="destructive" onClick={handleCancel} disabled={cancelling} className="flex-1">
                    {cancelling ? <Loader2 className="size-4 animate-spin" /> : null}
                    Cancel Subscription
                  </Button>
                )}
                {subscription.cancelledAt && (
                  <p className="w-full rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    Your subscription is set to cancel at the end of the current period. To reverse it, contact{" "}
                    <a href="mailto:support@beyondvyu.com" className="underline">support@beyondvyu.com</a> before then.
                  </p>
                )}
              </div>
            </CardFooter>
          </Card>
        )}

        {/* ── AVAILABLE PLANS ── */}
        <div>
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-medium">Available Plans</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                You pay for locations and AI credits, not per seat. Every plan uses the same Google review path for every customer.
              </p>
            </div>
            <a href="/pricing" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Compare public pricing
            </a>
          </div>
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <WhatsAppIcon className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">WhatsApp automation is included on every plan.</p>
              <p className="mt-0.5">
                You connect your own WhatsApp Business Account and Meta bills message fees directly to
                your business. The subscription does not include or mark up Meta fees. Live today:
                template broadcasts, scheduled campaigns, feedback/opt-in automations and the two-way
                inbox. Appointment or order triggers require an integration.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {displayPlans.map((plan) => {
              const features = sanitizePlanFeatures(plan.features);
              // Compare by plan family, not row id: an annual subscriber must see
              // their plan as "Current" (and be unable to accidentally switch to
              // the monthly row and forfeit the prepaid year).
              const isCurrentPlan = !!subscription && planFamily(subscription.plan.slug) === planFamily(plan.slug);
              const hasSubscription = !!subscription && subscription.plan.slug !== "free";
              const currentMonthly = hasSubscription
                ? monthlyEquivalent(subscription!.plan.price, subscription!.plan.interval)
                : 0;
              const isDowngrade = hasSubscription && !isCurrentPlan && plan.price < currentMonthly;
              return (
                <Card key={plan.id} className={cn("h-full", isCurrentPlan && "border-primary ring-1 ring-primary")}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">{plan.name.replace(/ \(Monthly\)$/, "")}</CardTitle>
                      {isCurrentPlan && <Badge>Current</Badge>}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-3xl font-semibold tracking-tight">{formatPrice(plan.price, plan.currency || activeCurrency)}</span>
                      <span className="text-sm text-muted-foreground">/{plan.interval}</span>
                    </div>
                    <CardDescription>{plan.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col">
                    <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-lg bg-primary/5 px-3 py-2 text-sm">
                        <p className="font-semibold">{creditsLabel(plan.creditsLimit)}</p>
                        <p className="text-[11px] text-muted-foreground">Included each month</p>
                      </div>
                      <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
                        <p className="font-semibold">{locationLabel(plan.businessLimit)}</p>
                        <p className="text-[11px] text-muted-foreground">Business locations</p>
                      </div>
                    </div>
                    <ul className="space-y-2">
                      {features.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                          <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Button
                      className="w-full"
                      variant={isCurrentPlan ? "outline" : "default"}
                      disabled={isCurrentPlan || subscribing || changingPlan}
                      onClick={() => hasSubscription ? handleChangePlan(plan.id) : handleSubscribeClick(plan.id)}
                    >
                      {subscribing && selectedMonthlyPlan?.id === plan.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : isCurrentPlan ? (
                        "Current plan"
                      ) : hasSubscription ? (
                        isDowngrade ? "Downgrade" : "Upgrade"
                      ) : (
                        "Subscribe"
                      )}
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>

          {/* Enterprise / Contact Sales card */}
          <Card className="mt-4 border-dashed border-primary/30 bg-gradient-to-br from-primary/[0.02] to-primary/[0.06]">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Enterprise</CardTitle>
                <Badge variant="secondary" className="text-xs">Custom</Badge>
              </div>
              <CardDescription>
                For multi-location groups and franchises with procurement, security or consolidated-invoicing requirements.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid gap-2 sm:grid-cols-2">
                {[
                  "Custom location & AI-credit volume",
                  "Guided onboarding & workflow configuration",
                  "Multi-location reporting setup",
                  "Priority support with agreed response targets",
                  "Security & data-processing review support",
                  "Annual contract & consolidated invoicing",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button
                className="w-full gap-2"
                variant="outline"
                onClick={() => window.open("mailto:sales@beyondvyu.com?subject=Enterprise%20Plan%20Inquiry", "_blank")}
              >
                <ExternalLink className="size-4" />
                Talk to sales
              </Button>
            </CardFooter>
          </Card>
        </div>

        {/* ── INVOICE HISTORY ── */}
        {allInvoices.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="size-4" />
                Invoice History
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {allInvoices.map((inv: any) => (
                  <div key={inv.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-medium">
                        {formatCurrency(inv.amount, inv.currency || activeCurrency)}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          {taxLabel(inv.currency || activeCurrency)}
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        {inv.kind === "topup" ? "Credits top-up" : "Subscription"} · {new Date(inv.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={inv.status === "captured" || inv.status === "paid" ? "default" : inv.status === "failed" ? "destructive" : "secondary"}>
                        {inv.status === "captured" || inv.status === "paid" ? "Paid" : inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                      </Badge>
                      {inv.razorpayPaymentId && (
                        <button
                          onClick={() => window.open(`/api/payments/receipt/${inv.razorpayPaymentId}`, "_blank")}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                          title="Download Receipt"
                        >
                          <Download className="size-3" /> PDF
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── COMPLIANCE SECTION: US Click-to-Cancel or India RBI E-Mandate ── */}
        {activeCurrency !== "INR" ? (
          <Card className="border-blue-200 bg-blue-50/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-blue-800">
                <Receipt className="size-4" />
                Subscription &amp; Auto-Renewal Terms ({activeCurrency === "CAD" ? "Canada" : activeCurrency === "GBP" ? "United Kingdom" : "United States"})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-blue-700">
              <p><strong>Auto-Renewal:</strong> Your subscription automatically renews at the end of each billing period at the then-current rate unless you cancel before the renewal date. The charge will appear on your payment method on file.</p>
              <p><strong>Cancel Anytime (Click-to-Cancel):</strong> You may cancel directly from this billing dashboard in a single click — no phone call or email required. Cancellation takes effect at the end of your current paid period; you retain full access until then and are not charged again.</p>
              <p><strong>Refund Policy:</strong> If you cancel within 7 days of a charge and have not materially used the service, you may request a full refund by contacting support@beyondvyu.com. After 7 days, charges are non-refundable but access continues through the paid period. See our <a href="/refund" className="underline hover:text-blue-900">Refund Policy</a>.</p>
              <p><strong>Pricing Changes:</strong> We will notify you at least 30 days before any price increase by email. Continued use after the effective date constitutes acceptance.</p>
              {activeCurrency === "CAD" ? (
                <p><strong>Sales Tax:</strong> Prices are in Canadian dollars and exclude GST/HST and provincial sales tax. We do not currently calculate or collect Canadian sales tax in-app, so no tax line is added to your invoice. If you are GST/HST-registered, you may need to self-assess on imported services; contact support@beyondvyu.com with questions.</p>
              ) : activeCurrency === "GBP" ? (
                <p><strong>VAT:</strong> Prices are in pounds sterling and exclude VAT. We do not currently charge UK VAT, so no VAT line is added to your invoice. VAT-registered UK businesses account for VAT on this service under the reverse charge.</p>
              ) : (
                <p><strong>Sales Tax:</strong> Prices exclude applicable state and local sales tax. We do not currently calculate or collect U.S. sales tax in-app, so no tax line is added to your invoice. Where your state treats this subscription as taxable, you remain responsible for self-assessing and remitting that tax; contact support@beyondvyu.com for a tax-exempt or enterprise arrangement.</p>
              )}
              <p><strong>Contact &amp; Disputes:</strong> For billing questions, contact us at support@beyondvyu.com or visit our <a href="/contact" className="underline hover:text-blue-900">Contact page</a>. For unresolved disputes you may contact your card issuer{activeCurrency === "USD" ? " or the FTC at ftc.gov/complaint" : ""}.</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-amber-200 bg-amber-50/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-amber-800">
                <Receipt className="size-4" />
                Subscription &amp; Recurring Payment Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-amber-700">
              <p><strong>E-Mandate Registration:</strong> By subscribing, you authorize BEYONDVYU to collect recurring payments via Razorpay. The first payment requires your authentication via OTP (AFA) as per RBI guidelines. Subsequent recurring charges under ₹15,000 are processed without additional AFA.</p>
              <p><strong>Pre-debit Notification:</strong> Your card issuer will send a notification at least 24 hours before each recurring debit with merchant name, amount, date, and e-mandate reference.</p>
              <p><strong>Opt-out Facility:</strong> You may cancel your subscription at any time from this billing dashboard, which stops all future debits. Cancellation takes effect at the end of the current billing period (or immediately with a full refund if you are within 7 days of your last charge). A registered UPI/card mandate can also be revoked through your bank or UPI app.</p>
              <p><strong>Mandate Validity:</strong> This e-mandate is valid for the duration of your subscription. The validity period is specified in your Razorpay mandate confirmation.</p>
              <p><strong>No Additional Charges:</strong> No charges are levied by BEYONDVYU for the e-mandate facility. Standard bank/internet charges may apply per your card issuer&apos;s terms.</p>
              <p><strong>Grievance Redressal:</strong> For disputes or questions, contact us at support@beyondvyu.com or visit our <a href="/contact" className="underline hover:text-amber-900">Contact page</a>. See our <a href="/refund" className="underline hover:text-amber-900">Refund Policy</a> for cancellation and chargeback terms.</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* ── SUBSCRIBE CONFIRM DIALOG ── */}
      <SubscribeConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmSubscribe}
        monthlyPlan={selectedMonthlyPlan}
        yearlyPlan={pair?.yearly ?? null}
        loading={subscribing}
      />

      {/* ── CHANGE PLAN DIALOG ── */}
      <Dialog open={changePlanOpen} onOpenChange={(v) => { if (!changingPlan) setChangePlanOpen(v); }}>
        <DialogContent className="sm:max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Change Plan</DialogTitle>
            <DialogDescription>
              Pick a new plan. Upgrades take effect immediately with prorated charge. Downgrades apply at end of billing cycle.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {displayPlans.filter((p) => !subscription || planFamily(p.slug) !== planFamily(subscription.plan.slug)).map((plan) => {
              const isUpgrade = subscription && plan.price >= monthlyEquivalent(subscription.plan.price, subscription.plan.interval);
              return (
                <button
                  key={plan.id}
                  onClick={() => handleChangePlan(plan.id)}
                  disabled={changingPlan}
                  className="w-full rounded-lg border border-border p-4 text-left transition-colors hover:bg-accent disabled:opacity-50"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-medium">{plan.name.replace(/ \(Monthly\)$/, "")}</span>
                      <span className="ml-2 text-sm text-muted-foreground">{formatPrice(plan.price)}/{plan.interval}</span>
                    </div>
                    <Badge variant={isUpgrade ? "default" : "secondary"}>{isUpgrade ? "Upgrade" : "Downgrade"}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {plan.creditsLimit >= 999999 ? "Unlimited" : `${plan.creditsLimit}`} credits/mo &middot; {plan.businessLimit} business{plan.businessLimit > 1 ? "es" : ""}
                  </div>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePlanOpen(false)} disabled={changingPlan}>Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── CANCEL DIALOG (compliant, no dark pattern) ── */}
      <Dialog open={cancelDialogOpen} onOpenChange={(v) => { if (!v && !cancelling) setCancelDialogOpen(false); }}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Cancel subscription?</DialogTitle>
            <DialogDescription>
              {isWithinRefundWindow ? (
                <>You are within 7 days of your most recent charge, so cancelling now gives you a <strong>full refund</strong> and your account moves to Free right away.</>
              ) : (
                <>You will keep access until <strong>{subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }) : "period end"}</strong>. The next charge is stopped and no further payment is taken.</>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className={`rounded-lg border p-3 text-xs ${isWithinRefundWindow ? "border-green-200 bg-green-50 text-green-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
              {isWithinRefundWindow ? (
                <p><strong>Refund eligible:</strong> You are within 7 days of your most recent charge — a full refund will be processed to the original payment method in 5–10 business days.</p>
              ) : (
                <p><strong>No prorated refund:</strong> You keep {businesses.length} business(es) until period end. After that your account moves to Free and monthly credits reset to the Free allowance. Prepaid top-up credits stay on your account, and your data is not deleted.</p>
              )}
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Why are you cancelling? (required)</p>
              <div className="grid gap-2">
                {["Too expensive", "Not using enough", "Missing features", "Switching to another tool", "Temporary pause needed", "Other"].map((r) => (
                  <label key={r} className={`flex items-center gap-2 rounded-lg border p-2.5 text-sm cursor-pointer ${cancelReason === r ? "border-primary bg-primary/5" : "border-border"}`}>
                    <input type="radio" name="cancelReason" value={r} checked={cancelReason === r} onChange={() => setCancelReason(r)} className="accent-primary" />
                    {r}
                  </label>
                ))}
              </div>
              {cancelReason === "Other" && (
                <input value={cancelOther} onChange={(e) => setCancelOther(e.target.value)} placeholder="Tell us more (optional)" className="mt-2 w-full rounded-lg border px-3 py-2 text-sm" />
              )}
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
              <p className="font-medium">Consider instead:</p>
              <ul className="mt-1 list-disc ml-4 space-y-0.5">
                <li><button onClick={() => { setCancelDialogOpen(false); setChangePlanOpen(true); }} className="underline">Switch to a cheaper paid plan</button> at period end — or cancel and continue on Free (30 credits/mo)</li>
              </ul>
            </div>
            <p className="text-xs text-muted-foreground">
              {isWithinRefundWindow
                ? "Cancellation is immediate and cannot be reversed. Your refund is processed to the original payment method in 5–10 business days."
                : "Cancellation takes effect at the end of the current period. Razorpay cannot reverse it, so contact support before then if you change your mind."}{" "}
              See <a href="/refund" className="underline">Refund Policy</a> and <a href="/contact" className="underline">Contact</a>.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)} disabled={cancelling}>Keep subscription</Button>
            <Button variant="destructive" onClick={confirmCancel} disabled={cancelling || !cancelReason}>
              {cancelling ? <Loader2 className="size-4 animate-spin" /> : null}
              Confirm cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}