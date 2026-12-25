"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Sparkles, Zap, ShieldCheck, IndianRupee, CreditCard, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";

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
  currency?: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  onConfirm: (planId: string) => void;
  monthlyPlan: Plan | null;
  yearlyPlan: Plan | null;
  loading: boolean;
};

const DAYS_IN_YEAR = 365;

function formatPrice(subunits: number, currency: string = "INR") {
  return formatCurrency(subunits, currency);
}

function formatPriceShort(subunits: number, currency: string = "INR") {
  return formatCurrency(subunits, currency);
}

export function SubscribeConfirmDialog({
  open,
  onClose,
  onConfirm,
  monthlyPlan,
  yearlyPlan,
  loading,
}: Props) {
  // Monthly is the default: pre-selecting the more expensive annual plan is a
  // dark pattern. Users opt into annual deliberately, and the choice resets
  // every time the dialog opens for a (possibly different) plan.
  const [billing, setBilling] = useState<"yearly" | "monthly">("monthly");
  useEffect(() => {
    if (open) setBilling("monthly");
  }, [open, monthlyPlan?.id]);

  if (!monthlyPlan) return null;

  const activePlan = billing === "yearly" && yearlyPlan ? yearlyPlan : monthlyPlan;
  const currency = activePlan.currency || monthlyPlan.currency || "INR";
  // USD, CAD and GBP all go through international card checkout; INR shows GST.
  const isIntl = (currency || "").toUpperCase() !== "INR";
  const activePaise = activePlan.price;

  const monthlyPaise = monthlyPlan.price;

  const yearlyTotalPaise = yearlyPlan ? yearlyPlan.price : monthlyPaise * 12;
  const yearlyMonthlyPrice = yearlyPlan ? Math.round(yearlyPlan.price / 12) : monthlyPaise;

  const savePaise = monthlyPaise * 12 - (yearlyPlan?.price ?? monthlyPaise * 12);
  const saveMonths = yearlyPlan && yearlyPlan.price < monthlyPaise * 12
    ? Math.round((monthlyPaise * 12 - yearlyPlan.price) / monthlyPaise)
    : 0;

  const perDay = Math.round(yearlyTotalPaise / DAYS_IN_YEAR);

  const hasYearly = !!yearlyPlan;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !loading) onClose(); }}>
      <DialogContent className="!max-w-[calc(100%-1rem)] sm:!max-w-lg p-0 gap-0 flex flex-col max-h-[90dvh]">
        {/* Header with brand gradient */}
        <div className="shrink-0 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-4 sm:px-6 pt-3 sm:pt-4 pb-2 sm:pb-3">
          <DialogHeader className="p-0">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              {isIntl ? (
                <CreditCard className="size-4 sm:size-5 text-primary" />
              ) : (
                <IndianRupee className="size-4 sm:size-5 text-primary" />
              )}
              Complete your subscription
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Choose the billing that works best for your business
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-2 sm:py-3 space-y-3 sm:space-y-4 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border">
          {/* Billing toggle — monthly is the default */}
          {hasYearly && (
            <div className="flex items-center rounded-xl bg-muted/60 p-0.5 sm:p-1 border border-border/50">
              <button
                onClick={() => setBilling("yearly")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-all duration-200",
                  billing === "yearly"
                    ? "bg-primary text-primary-foreground shadow-sm scale-[1.02]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Calendar className="size-3.5 sm:size-4" />
                <span className="hidden xs:inline">Annual</span>
                <span className="xs:hidden">Annual</span>
              </button>
              <button
                onClick={() => setBilling("monthly")}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-all duration-200",
                  billing === "monthly"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Zap className="size-3.5 sm:size-4" />
                Monthly
              </button>
            </div>
          )}

          {/* Plan info + pricing card */}
          <div className={cn(
            "rounded-xl border-2 p-4 space-y-3 transition-all duration-300",
            billing === "yearly" && hasYearly
              ? "border-primary/30 bg-primary/[0.03] ring-1 ring-primary/10"
              : "border-border bg-card"
          )}>
            {/* Plan name + description */}
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-sm">
                  {activePlan.name.replace(/ \((Monthly|Yearly)\)$/i, "")} Plan
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activePlan.description?.replace(/^Billed annually\.?\s*/i, "")}
                </p>
              </div>
            </div>

            {/* --- ANNUAL PRICING (default, shown when yearly selected) --- */}
            {billing === "yearly" && hasYearly && yearlyPlan && (
              <div className="space-y-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold tracking-tight">{formatPriceShort(yearlyPlan.price, currency)}</span>
                  <span className="text-sm text-muted-foreground">/year</span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-primary font-semibold">
                    Just {formatPriceShort(yearlyMonthlyPrice, currency)}/mo
                  </span>
                  {/* Only strike through the monthly total when annual is
                      actually cheaper — otherwise it implies a fake discount. */}
                  {savePaise > 0 && (
                    <span className="text-muted-foreground line-through">
                      {formatPriceShort(monthlyPaise, currency)}/mo × 12 = {formatPriceShort(monthlyPaise * 12, currency)}
                    </span>
                  )}
                </div>

                {savePaise > 0 && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 dark:bg-green-950/30 px-3 py-1.5 text-xs font-medium text-green-700 dark:text-green-400 border border-green-200 dark:border-green-900">
                    <Sparkles className="size-3.5" />
                    Save {formatPriceShort(savePaise, currency)}/yr
                    {saveMonths > 0 ? ` (about ${saveMonths} month${saveMonths > 1 ? "s" : ""} free)` : ""}
                  </div>
                )}

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {isIntl ? <CreditCard className="size-3" /> : <IndianRupee className="size-3" />}
                  Less than ~{formatPriceShort(perDay, currency)}/day
                </div>

                <div className="border-t pt-2 mt-2 text-xs text-muted-foreground">
                  <div className="flex justify-between font-semibold text-foreground">
                    <span>Plan price</span>
                    <span>{formatPriceShort(yearlyPlan.price, currency)}/yr</span>
                  </div>
                </div>

                {/* Lock-in message */}
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <ShieldCheck className="size-3 text-green-600" />
                  Billed once for 12 months. Cancel from your billing page before the next renewal.
                </p>
              </div>
            )}

            {/* --- MONTHLY PRICING --- */}
            {billing === "monthly" && (
              <div className="space-y-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold tracking-tight">{formatPriceShort(monthlyPaise, currency)}</span>
                  <span className="text-sm text-muted-foreground">/month</span>
                </div>

                {/* Show what they miss by not choosing annual (only when annual
                    is genuinely cheaper — never claim a fake saving) */}
                {hasYearly && yearlyPlan && savePaise > 0 && (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 space-y-0.5">
                    <p className="font-medium flex items-center gap-1">
                      <Zap className="size-3" />
                      You&apos;d pay {formatPriceShort(yearlyPlan.price, currency)}/yr with annual
                    </p>
                    <p>
                      Switch to annual and save {formatPriceShort(savePaise, currency)}
                      {saveMonths > 0 ? ` (about ${saveMonths} month${saveMonths > 1 ? "s" : ""})` : ""}
                    </p>
                  </div>
                )}

                <div className="border-t pt-2 mt-2 text-xs text-muted-foreground">
                  <div className="flex justify-between font-semibold text-foreground">
                    <span>Plan price</span>
                    <span>{formatPriceShort(monthlyPaise, currency)}/mo</span>
                  </div>
                </div>
              </div>
            )}

            {/* Feature highlights */}
            <div className="border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground mb-2">What&apos;s included:</p>
              <ul className="space-y-1.5">
                {activePlan.features.slice(0, 4).map((f) => (
                  <li key={f} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Check className="size-3.5 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Trust bar — always visible */}
        <div className="shrink-0 flex items-center justify-center gap-3 sm:gap-4 px-4 sm:px-6 py-1.5 sm:py-2 text-[10px] sm:text-[11px] text-muted-foreground border-t border-border/50">
          <span className="flex items-center gap-1">
            <ShieldCheck className="size-2.5 sm:size-3" />
            Cancel from billing
          </span>
          <span className="flex items-center gap-1">
            {isIntl ? <CreditCard className="size-2.5 sm:size-3" /> : <IndianRupee className="size-2.5 sm:size-3" />}
            {isIntl ? "Secure checkout" : "Price incl. GST"}
          </span>
          <span className="flex items-center gap-1">
            <svg className="size-2.5 sm:size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
            Secure
          </span>
        </div>

        {/* Footer — always visible, never in scroll */}
        <DialogFooter className="shrink-0 px-4 sm:px-6 py-4 border-t bg-muted/30">
          <div className="flex flex-col-reverse sm:flex-row gap-3 w-full">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="flex-1 text-sm sm:text-base py-3"
            >
              Cancel
            </Button>
            <Button
              onClick={() => onConfirm(activePlan.id)}
              disabled={loading}
              className="flex-1 gap-2 text-sm sm:text-base py-3 font-semibold"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : isIntl ? (
                <CreditCard className="size-4" />
              ) : (
                <IndianRupee className="size-4" />
              )}
              {loading ? "Processing..." : `Pay ${formatPriceShort(activePaise, currency)}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
