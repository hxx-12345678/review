"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  Check,
  Minus,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Building2,
  Globe2,
  Info,
  MessagesSquare,
  Layers3,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type Currency = "INR" | "USD";

interface PlanItem {
  name: string;
  slugInr: string;
  slugUsd: string;
  priceMonthlyINR: number;
  priceAnnualINR: number;
  priceMonthlyUSD: number;
  priceAnnualUSD: number;
  tagline: string;
  cta: string;
  highlight?: boolean;
  usdOnly?: boolean;
  locations: number;
  credits: number;
  features: string[];
}

const PLANS: PlanItem[] = [
  {
    name: "Free",
    slugInr: "free",
    slugUsd: "free",
    priceMonthlyINR: 0,
    priceAnnualINR: 0,
    priceMonthlyUSD: 0,
    priceAnnualUSD: 0,
    tagline: "Try feedback and review collection on one location. No card required.",
    cta: "Start free",
    locations: 1,
    credits: 30,
    features: [
      "QR + link feedback collection",
      "Feedback inbox",
      "Basic journey analytics",
      "Same Google review path for everyone",
    ],
  },
  {
    name: "Starter",
    slugInr: "starter",
    slugUsd: "starter-usd",
    priceMonthlyINR: 249,
    priceAnnualINR: 2499,
    priceMonthlyUSD: 29,
    priceAnnualUSD: 290,
    tagline: "For a single location ready to understand and act on feedback.",
    cta: "Choose Starter",
    highlight: true,
    locations: 1,
    credits: 300,
    features: [
      "Everything in Free",
      "AI reply drafting",
      "AI review insights",
      "Touchpoint attribution & QR",
      "SMS & email review requests",
      "Priority email support",
    ],
  },
  {
    name: "Growth",
    slugInr: "growth",
    slugUsd: "growth-usd",
    priceMonthlyINR: 499,
    priceAnnualINR: 4999,
    priceMonthlyUSD: 59,
    priceAnnualUSD: 590,
    tagline: "For growing businesses and small chains that need follow-through.",
    cta: "Choose Growth",
    locations: 3,
    credits: 1500,
    features: [
      "Everything in Starter",
      "Google Business Profile sync",
      "Task & resolution workflow",
      "Up to 3 locations",
      "Priority support",
    ],
  },
  {
    name: "Pro",
    slugInr: "pro",
    slugUsd: "pro-usd",
    priceMonthlyINR: 799,
    priceAnnualINR: 7999,
    priceMonthlyUSD: 99,
    priceAnnualUSD: 990,
    tagline: "For multi-location businesses comparing performance across sites.",
    cta: "Choose Pro",
    locations: 10,
    credits: 5000,
    features: [
      "Everything in Growth",
      "Multi-location dashboards",
      "Feedback-to-resolution workflow",
      "Up to 10 locations",
      "Priority support",
    ],
  },
  {
    name: "Restaurant Group",
    slugInr: "restaurant-group-usd",
    slugUsd: "restaurant-group-usd",
    priceMonthlyINR: 1999,
    priceAnnualINR: 19999,
    priceMonthlyUSD: 249,
    priceAnnualUSD: 2490,
    tagline: "For 2–5 unit restaurant groups that need location-level follow-up.",
    cta: "Choose Group",
    usdOnly: true,
    locations: 5,
    credits: 15000,
    features: [
      "Up to 5 restaurant locations",
      "Task workflow with 24h/48h follow-up targets",
      "Touchpoint attribution analytics",
      "Per-location review inbox",
      "Custom onboarding",
      "Priority support",
    ],
  },
];

type ComparisonValue = string | boolean;

const COMPARISON: Array<{
  group: string;
  rows: Array<{ label: string; values: ComparisonValue[] }>;
}> = [
  {
    group: "Plan limits",
    rows: [
      { label: "Business locations", values: ["1", "1", "3", "10", "5"] },
      { label: "Monthly AI credits", values: ["30", "300", "1,500", "5,000", "15,000"] },
    ],
  },
  {
    group: "Collect",
    rows: [
      { label: "QR + link feedback collection", values: [true, true, true, true, true] },
      { label: "Multilingual guided journey", values: [true, true, true, true, true] },
      { label: "Same Google review path for every customer", values: [true, true, true, true, true] },
      { label: "SMS & email review requests", values: [false, true, true, true, true] },
    ],
  },
  {
    group: "Understand",
    rows: [
      { label: "Feedback inbox", values: [true, true, true, true, true] },
      { label: "Journey analytics", values: ["Basic", "Touchpoint", "Touchpoint", "Multi-location", "Touchpoint"] },
      { label: "Google Business Profile sync", values: [false, false, true, true, false] },
      { label: "AI review insights", values: [false, true, true, true, true] },
    ],
  },
  {
    group: "Improve",
    rows: [
      { label: "AI reply drafting", values: [false, true, true, true, true] },
      { label: "Task & resolution workflow", values: [false, false, true, true, true] },
      { label: "Feedback-to-resolution workflow", values: [false, false, false, true, false] },
      { label: "Multi-location dashboards", values: [false, false, false, true, true] },
    ],
  },
  {
    group: "WhatsApp automation",
    rows: [
      { label: "WhatsApp workspace on your own WABA", values: [true, true, true, true, true] },
      { label: "Approved template broadcasts and scheduled campaigns", values: [true, true, true, true, true] },
      { label: "Feedback and opt-in triggered automations", values: [true, true, true, true, true] },
      { label: "Two-way inbox with delivery and read status", values: [true, true, true, true, true] },
      { label: "Meta message fees", values: ["Pass-through", "Pass-through", "Pass-through", "Pass-through", "Pass-through"] },
    ],
  },
  {
    group: "Support",
    rows: [
      { label: "Priority support", values: [false, "Email", true, true, true] },
      { label: "Custom onboarding", values: [false, false, false, false, true] },
    ],
  },
];

function Cell({ value }: { value: ComparisonValue }) {
  if (value === true) {
    return <Check className="mx-auto size-4 text-emerald-600 dark:text-emerald-400" aria-label="Included" />;
  }
  if (value === false) {
    return <Minus className="mx-auto size-4 text-muted-foreground/40" aria-label="Not included" />;
  }
  return <span className="text-xs font-medium text-foreground/85">{value}</span>;
}

export function PricingTable({ defaultCurrency = "USD" }: { defaultCurrency?: Currency }) {
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");

  const isUSD = currency === "USD";
  // The server seed has a USD Restaurant Group plan but no INR equivalent.
  // Hide it in INR instead of showing a plan checkout cannot create.
  const visiblePlans = PLANS.filter((p) => isUSD || !p.usdOnly);
  const visibleIndexes = visiblePlans.map((p) => PLANS.indexOf(p));

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* ── Region & Billing Cycle ── */}
      <div className="mt-8 flex flex-col items-center justify-center gap-4">
        <div className="flex flex-col items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-border/80 bg-muted/60 p-1 shadow-sm backdrop-blur">
            <button
              type="button"
              onClick={() => setCurrency("USD")}
              aria-pressed={isUSD}
              className={cn(
                "flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200",
                isUSD
                  ? "bg-background text-foreground shadow-sm ring-1 ring-border/50"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="text-sm">🌍</span>
              <span>US & international (USD)</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrency("INR")}
              aria-pressed={!isUSD}
              className={cn(
                "flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200",
                !isUSD
                  ? "bg-background text-foreground shadow-sm ring-1 ring-border/50"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="text-sm">🇮🇳</span>
              <span>India (INR)</span>
            </button>
          </div>

          <p className="flex items-center gap-1.5 text-center text-[11px] text-muted-foreground">
            <ShieldCheck className="size-3.5 shrink-0 text-primary/80" />
            <span>
              India is billed in INR; the US, UK, Canada, Australia, UAE and other countries are billed in USD. Currency is set from your business location at setup.
            </span>
          </p>
        </div>

        <div className="mt-1 inline-flex items-center rounded-xl border border-border/50 bg-muted/60 p-1">
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            aria-pressed={billingCycle === "monthly"}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all",
              billingCycle === "monthly"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Monthly billing
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("annual")}
            aria-pressed={billingCycle === "annual"}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all",
              billingCycle === "annual"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span>Annual billing</span>
            <Badge
              variant="secondary"
              className="border-0 bg-emerald-500/15 px-1.5 py-0 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
            >
              Save ~2 months
            </Badge>
          </button>
        </div>
      </div>

      {/* ── What you pay for ── */}
      <div className="mt-10 grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: Building2,
            title: "Locations, not seats",
            body: "Add locations as you grow. There is no per-user fee for your team.",
          },
          {
            icon: Sparkles,
            title: "AI credits, not surprises",
            body: "Each plan includes a monthly AI allowance. AI actions are metered transparently.",
          },
          {
            icon: Wallet,
            title: "Meta fees stay separate",
            body: "WhatsApp message fees are billed by Meta to your own WABA. We do not mark them up.",
          },
        ].map((item) => (
          <div key={item.title} className="flex items-start gap-3 rounded-xl border border-border/60 bg-card p-4">
            <item.icon className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold">{item.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Pricing Cards ── */}
      <div
        className={cn(
          "mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3",
          isUSD ? "xl:grid-cols-5" : "xl:grid-cols-4",
        )}
      >
        {visiblePlans.map((p) => {
          const isFree = p.priceMonthlyINR === 0;
          let displayPrice = "";
          let periodText = "";
          let savingsText = "";

          if (isFree) {
            displayPrice = isUSD ? "$0" : "₹0";
            periodText = "forever";
          } else if (billingCycle === "annual") {
            const annualPrice = isUSD ? p.priceAnnualUSD : p.priceAnnualINR;
            const monthlyEquivalent = Math.round(annualPrice / 12);
            displayPrice = isUSD ? `$${monthlyEquivalent}` : `₹${monthlyEquivalent.toLocaleString("en-IN")}`;
            periodText = "/ month";
            savingsText = isUSD
              ? `Billed annually ($${annualPrice}/yr) · Save ~2 months`
              : `Billed annually (₹${annualPrice.toLocaleString("en-IN")}/yr) · Save ~2 months`;
          } else {
            const monthlyPrice = isUSD ? p.priceMonthlyUSD : p.priceMonthlyINR;
            displayPrice = isUSD ? `$${monthlyPrice}` : `₹${monthlyPrice.toLocaleString("en-IN")}`;
            periodText = "/ month";
          }

          // Unit price makes the ladder honestly comparable: a 10-location plan
          // can cost less in total than a smaller specialist plan, and without
          // this line that difference looks like a pricing mistake.
          const effectiveMonthly = isFree
            ? 0
            : billingCycle === "annual"
              ? Math.round((isUSD ? p.priceAnnualUSD : p.priceAnnualINR) / 12)
              : isUSD
                ? p.priceMonthlyUSD
                : p.priceMonthlyINR;
          const perLocation = p.locations > 0 ? Math.round(effectiveMonthly / p.locations) : effectiveMonthly;
          const perLocationLabel = isUSD
            ? `$${perLocation.toLocaleString("en-US")}`
            : `₹${perLocation.toLocaleString("en-IN")}`;

          return (
            <div
              key={p.name}
              className={cn(
                "relative flex flex-col rounded-2xl border p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg",
                p.highlight
                  ? "border-primary bg-primary/[0.03] ring-1 ring-primary"
                  : "border-border/60 bg-card",
              )}
            >
              {p.highlight && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[11px] font-bold text-primary-foreground">
                  Most popular
                </span>
              )}
              <h2 className="text-lg font-bold">{p.name}</h2>
              <div className="mt-2">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold tracking-tight">{displayPrice}</span>
                  <span className="text-sm text-muted-foreground">{periodText}</span>
                </div>
                {savingsText ? (
                  <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    {savingsText}
                  </p>
                ) : (
                  <div className="h-4" />
                )}
              </div>
              <p className="mt-2 min-h-8 text-xs text-muted-foreground">{p.tagline}</p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="gap-1 text-[11px] font-medium">
                  <Building2 className="size-3" />
                  {p.locations} {p.locations === 1 ? "location" : "locations"}
                </Badge>
                <Badge variant="secondary" className="gap-1 text-[11px] font-medium">
                  <Sparkles className="size-3" />
                  {p.credits.toLocaleString()} AI credits
                </Badge>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {isFree ? "Free forever — no card" : `${perLocationLabel} per location / month (${billingCycle === "annual" ? "annual, monthly equivalent" : "monthly"})`}
              </p>

              <ul className="mt-4 flex-1 space-y-2">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-foreground/85">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <Button
                render={
                  isFree
                    ? <Link href="/signup" />
                    : <Link href={`/signup?plan=${isUSD ? p.slugUsd : p.slugInr}`} />
                }
                nativeButton={false}
                variant={p.highlight ? "default" : "outline"}
                className="mt-6 w-full"
              >
                <span>{p.cta}</span>
                <ArrowRight className="size-4" />
              </Button>
              <p className="mt-2 text-center text-[10px] text-muted-foreground">
                {isFree ? "No credit card required" : "Cancel anytime · No setup fee"}
              </p>
            </div>
          );
        })}
      </div>

      {/* ── Every plan includes ── */}
      <div className="mt-8 grid gap-3 rounded-2xl border border-border/60 bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: ShieldCheck, text: "Same Google review path for every customer" },
          { icon: Layers3, text: "No review gating or selective routing" },
          { icon: Globe2, text: "Multilingual guided feedback journey" },
          { icon: MessagesSquare, text: "WhatsApp automation workspace on your own WABA" },
        ].map((item) => (
          <div key={item.text} className="flex items-center gap-2 text-xs text-muted-foreground">
            <item.icon className="size-4 shrink-0 text-primary" />
            <span>{item.text}</span>
          </div>
        ))}
      </div>

      {/* ── Two products, one platform ── */}
      <div className="mt-12">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight">Two product surfaces, one customer record</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Reputation management helps you understand and improve the customer experience.
            WhatsApp automation gives you an owned channel to act on it. Both are included in the
            platform subscription; message fees are paid directly to Meta.
          </p>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border/60 bg-card p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              <h3 className="text-sm font-semibold">Reputation management</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Collect genuine feedback, understand recurring problems and measure the customer
              journey across locations. Every customer still receives the same direct Google review
              path.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-foreground/85">
              <li>Multilingual QR and link feedback journeys</li>
              <li>Feedback inbox, journey analytics and recurring themes</li>
              <li>Google Business Profile sync when you connect it</li>
              <li>Tasks, owners, due dates and resolution notes</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.03] p-5">
            <div className="flex items-center gap-2">
              <MessagesSquare className="size-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold">WhatsApp automation</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Use your own WhatsApp Business Account for approved template messages and two-way
              conversations. This is a workflow product, not a resold API: you keep the WABA and
              Meta bills you directly.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-foreground/85">
              <li>Template broadcasts and scheduled campaigns</li>
              <li>Feedback and opt-in triggered follow-ups</li>
              <li>Two-way inbox with delivery and read status</li>
              <li>Consent, opt-out and the 24-hour service window enforced</li>
            </ul>
            <p className="mt-3 rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
              Appointment, order and payment-event triggers require a booking, POS or store
              integration. Autonomous AI replies and carousel sends are not in this version.
            </p>
          </div>
        </div>
      </div>

      {/* ── Comparison Table ── */}
      <div className="mt-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight">Compare what is included</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Every plan includes feedback collection and the same review path. Higher plans add locations,
            AI capacity, deeper analytics and follow-through.
          </p>
        </div>

        <div className="mt-6 overflow-x-auto rounded-2xl border border-border/60">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 bg-muted/40">
                <th className="w-56 p-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Capability
                </th>
                {visiblePlans.map((p) => (
                  <th key={p.name} className="p-3 text-center text-xs font-semibold">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((section) => (
                <Fragment key={section.group}>
                  <tr className="bg-muted/20">
                    <td
                      colSpan={visiblePlans.length + 1}
                      className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                    >
                      {section.group}
                    </td>
                  </tr>
                  {section.rows.map((row) => (
                    <tr key={`${section.group}-${row.label}`} className="border-t border-border/40">
                      <td className="p-3 text-xs text-foreground/85">{row.label}</td>
                      {visibleIndexes.map((index) => (
                        <td key={index} className="p-3 text-center">
                          <Cell value={row.values[index]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {!isUSD && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Restaurant Group is currently available in USD only. Contact sales if you need a multi-unit INR arrangement.
          </p>
        )}
      </div>

      {/* ── How AI credits work ── */}
      <div className="mt-16 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">How AI credits work</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Credits meter optional AI actions, so you are not charged for every page view or team member.
            Feedback collection, QR codes and the review journey do not consume credits.
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            {[
              ["AI reply draft", "1 credit"],
              ["AI review insights", "2 credits"],
              ["AI visibility estimate", "2 credits after the first free check"],
            ].map(([action, cost]) => (
              <li key={action} className="flex items-center justify-between gap-4 rounded-lg border border-border/60 px-3 py-2">
                <span>{action}</span>
                <span className="font-semibold">{cost}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            Monthly credits reset on your billing date and do not roll over. A provider failure that falls
            back to a deterministic draft does not consume credits.
          </p>
        </div>

        <div>
          <h2 className="text-2xl font-bold tracking-tight">What is not included</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            We would rather be explicit than hide variable costs in a “bundled” price.
          </p>
          <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
            <li className="rounded-lg border border-border/60 p-3">
              <strong className="text-foreground">WhatsApp message fees.</strong> Meta bills your business
              directly for delivered template and service messages on your own WABA. We do not bundle,
              mark up or absorb them.
            </li>
            <li className="rounded-lg border border-border/60 p-3">
              <strong className="text-foreground">SMS/carrier fees.</strong> Sent through your own SMS
              provider and registration. U.S. A2P 10DLC registration and STOP suppression are not fully
              implemented in-app yet.
            </li>
            <li className="rounded-lg border border-border/60 p-3">
              <strong className="text-foreground">Taxes.</strong> U.S. prices exclude applicable state and
              local sales tax. India prices include 18% GST.
            </li>
            <li className="rounded-lg border border-border/60 p-3">
              <strong className="text-foreground">Custom integrations.</strong> Order, appointment or EHR
              integrations are scoped separately; per-customer PDFs need a durable data source.
            </li>
            <li className="rounded-lg border border-border/60 p-3">
              <strong className="text-foreground">Autonomous AI replies.</strong> WhatsApp replies are
              manual in the inbox in this version. No chatbot or automatic AI response is enabled.
            </li>
            <li className="rounded-lg border border-border/60 p-3">
              <strong className="text-foreground">Carousel and dynamic media.</strong> Carousel sends and
              in-app creation of image or PDF template headers are not supported yet. Static HTTPS images
              and PDFs can be used with approved media templates.
            </li>
          </ul>
        </div>
      </div>

      {/* ── Pricing FAQ ── */}
      <div className="mx-auto mt-16 max-w-3xl">
        <h2 className="text-center text-2xl font-bold tracking-tight">Pricing questions</h2>
        <div className="mt-6 divide-y divide-border/60 rounded-2xl border border-border/60">
          {[
            {
              q: "Do I pay per user?",
              a: "No. Plans are priced by business location and included AI credits. Adding a team member does not change the subscription price.",
            },
            {
              q: "What happens when my AI credits run out?",
              a: "Feedback collection and the customer review journey keep working. AI actions that need credits are blocked until your monthly reset or until you add a top-up (INR accounts).",
            },
            {
              q: "Are WhatsApp message charges included?",
              a: "No. You connect your own WhatsApp Business Account and Meta bills you directly for delivered messages. Your subscription does not include or mark up Meta fees.",
            },
            {
              q: "Is WhatsApp automation included, or is it a separate product?",
              a: "It is a second product surface inside the same platform, included with every plan. The current version supports approved template broadcasts, scheduled campaigns, feedback and opt-in triggered follow-ups, and a two-way inbox. Appointment, order and payment-event triggers need an integration. There is no autonomous AI chatbot yet.",
            },
            {
              q: "Can I change plans later?",
              a: "Yes. Upgrades take effect immediately with a prorated charge. Downgrades apply at the end of the current billing cycle.",
            },
            {
              q: "Is there a free trial?",
              a: "You can start on the Free plan without a card. Paid plans are available when you need more locations or AI capacity; there is no separate time-limited trial.",
            },
            {
              q: "Why is Restaurant Group USD-only?",
              a: "The current billing catalog has a USD Restaurant Group plan but no INR equivalent. We hide it in INR rather than offer a checkout that cannot be completed.",
            },
          ].map((item) => (
            <details key={item.q} className="group p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
                {item.q}
                <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>

      {/* ── Explanatory Disclosures ── */}
      <div className="mx-auto mt-12 max-w-3xl space-y-3 border-t pt-8 text-xs text-muted-foreground">
        {isUSD ? (
          <>
            <p>
              * <strong>Transparent U.S. pricing:</strong> Billed in USD ($) with major credit and debit
              cards. Annual billing provides roughly two free months on every tier. U.S. prices exclude
              applicable state and local sales tax; we do not currently calculate or collect U.S. sales tax
              in-app. Contact sales for a tax-exempt or enterprise arrangement.
            </p>
            <p>
              * <strong>Automated review requests:</strong> QR code and link collection are ready
              immediately. Automated SMS and WhatsApp requests require your own sender or WhatsApp Business
              number, approved templates, customer opt-in and carrier/Meta registration. U.S. A2P 10DLC
              registration and STOP suppression are not fully implemented in-app yet.
            </p>
            <p>
              * <strong>Review-integrity guardrails:</strong> Designed with zero review gating. Every
              customer receives the direct Google review path regardless of rating, with private operational
              feedback collected alongside. This is a design commitment, not a legal certification.
            </p>
            <p>
              * <strong>Cancellation:</strong> Cancel your subscription from your billing settings with no
              contracts or cancellation fees. Access continues to the end of the paid period.
            </p>
          </>
        ) : (
          <>
            <p>
              * <strong>India transparent pricing:</strong> Pay with UPI, cards, or net banking via Razorpay.
              Prices include 18% GST — compliant tax invoices are issued for every payment.
            </p>
            <p>
              * <strong>RBI e-mandate framework:</strong> For subscriptions under ₹15,000, recurring charges
              do not require a second AFA after the initial authorization. The issuer sends a 24-hour
              pre-debit notification; the first payment AFA is handled by Razorpay and the issuer.
            </p>
            <p>
              * <strong>WhatsApp:</strong> Customer WhatsApp messages require your own Meta WhatsApp Business
              number, approved templates and customer opt-in. Owner digests are sent by email, not WhatsApp.
              Meta message fees are billed directly to your business and are not included in the
              subscription price.
            </p>
            <p>
              * <strong>Zero review gating:</strong> All customers receive identical direct Google review
              routing across every plan tier. Cancel anytime from your billing page.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
