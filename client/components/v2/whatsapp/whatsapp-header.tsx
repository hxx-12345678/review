"use client"

import { useState } from "react"
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, RefreshCw, Settings, Users, Send } from "lucide-react"
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface Props {
  businessName: string
  connection: {
    displayPhoneNumber: string | null
    verifiedName: string | null
    status: string
    wabaId: string
    phoneNumberId: string
    numberRegistered: boolean
    paymentMethodConfirmedAt: string | null
    qualityRating: string | null
    messagingLimitTier?: string | null
    messagingLimit?: number | null
    lastError?: string | null
  } | null
  stats: {
    optedIn: number
    delivered: number
    approvedTemplates: number
    pendingRetries: number
  }
  readiness: {
    connected: boolean
    numberRegistered: boolean
    webhookSubscribed: boolean
    approvedTemplate: boolean
    optedInContact: boolean
    billingHealthy: boolean
    deliveryProof: boolean
  }
  deliveryProof: {
    delivered: number
    read: number
    firstDeliveredAt: string | null
    lastDeliveredAt: string | null
    lastReadAt: string | null
    source: string
    note: string
  }
  platformBillingUrl?: string
  onSync: () => Promise<void>
}

export function WhatsAppHeader({
  businessName,
  connection,
  stats,
  readiness,
  deliveryProof,
  platformBillingUrl,
  onSync,
}: Props) {
  const [syncing, setSyncing] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  async function handleSync() {
    setSyncing(true)
    try {
      await onSync()
    } finally {
      setSyncing(false)
    }
  }

  const isConnected = connection && connection.status === "CONNECTED"
  const allReady = Object.values(readiness).every(Boolean)

  return (
    <div className="rounded-2xl border border-emerald-900/10 bg-gradient-to-r from-emerald-50/60 via-white to-emerald-50/30 dark:from-emerald-950/20 dark:via-background dark:to-emerald-950/10 p-5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Connection & Identity */}
        <div className="flex items-center gap-3.5">
          <div className="size-12 rounded-2xl bg-[#25D366] text-white flex items-center justify-center shadow-sm shrink-0">
            <WhatsAppIcon className="size-7" title="WhatsApp" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-foreground tracking-tight">
                {businessName} WhatsApp Hub
              </h2>
              {isConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 px-2.5 py-0.5 text-xs font-semibold">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Connected · {connection.displayPhoneNumber || "Active"}
                </span>
              ) : (
                <Badge variant="outline" className="text-amber-600 border-amber-300 bg-amber-50">
                  Setup Required
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Meta WhatsApp Cloud API · you own this WABA · BEYONDVYU adds no Meta fee markup
              {connection?.messagingLimit != null
                ? ` · ${connection.messagingLimit.toLocaleString()} unique customers / 24h`
                : ""}
            </p>
          </div>
        </div>

        {/* Top Actions */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          <Button
            size="sm"
            variant="outline"
            className="h-9 gap-1.5 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-900 dark:border-emerald-800 dark:hover:bg-emerald-950/50"
            disabled={syncing}
            onClick={handleSync}
          >
            <RefreshCw className={`size-3.5 ${syncing ? "animate-spin text-emerald-600" : ""}`} />
            {syncing ? "Syncing Meta…" : "Sync Status"}
          </Button>

          {/* Settings Modal (Tucks away developer WABA details) */}
          <Button
            size="sm"
            variant="ghost"
            className="h-9 px-2.5 text-muted-foreground hover:text-foreground"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="size-4" />
          </Button>
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>WhatsApp Business Connection</DialogTitle>
                <DialogDescription>
                  Your Meta WhatsApp Business Account (WABA) technical properties.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2 text-sm">
                <div className="rounded-lg border p-3 bg-muted/20 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground text-xs">Verified Name:</span>
                    <span className="font-semibold text-xs">{connection?.verifiedName || businessName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground text-xs">Phone Number:</span>
                    <span className="font-mono text-xs">{connection?.displayPhoneNumber || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground text-xs">Phone ID:</span>
                    <span className="font-mono text-[11px]">{connection?.phoneNumberId || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground text-xs">WABA ID:</span>
                    <span className="font-mono text-[11px]">{connection?.wabaId || "—"}</span>
                  </div>
                </div>

                <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground mb-1">Billing &amp; Payments</p>
                  <p>
                    Meta bills message fees directly to the payment method on your WABA. BEYONDVYU adds no markup.
                  </p>
                  <a
                    href={platformBillingUrl || "https://business.facebook.com/billing_hub/accounts/"}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-primary font-medium underline"
                  >
                    Manage Meta Billing <ExternalLink className="size-3" />
                  </a>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Meta-side errors are the real readiness signal. A local timestamp is
          not proof that billing or the WABA is healthy. */}
      {connection?.lastError && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50/80 dark:border-red-900/50 dark:bg-red-950/20 px-4 py-3 text-xs text-red-900 dark:text-red-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="size-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <div className="space-y-1">
              <p className="font-semibold">Meta reported a problem with this WhatsApp connection</p>
              <p className="break-words">{connection.lastError}</p>
              <a
                href={platformBillingUrl || "https://business.facebook.com/billing_hub/accounts/"}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                Open Meta Billing <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Hero Metric Pills */}
      <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-emerald-900/10">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Users className="size-4" />
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground font-medium">Audience</p>
            <p className="text-sm sm:text-base font-bold text-foreground">
              {stats.optedIn} <span className="text-[11px] font-normal text-muted-foreground">Customers</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Send className="size-4" />
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground font-medium">Delivered</p>
            <p className="text-sm sm:text-base font-bold text-foreground">
              {stats.delivered} <span className="text-[11px] font-normal text-muted-foreground">Messages</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className={`size-8 rounded-lg flex items-center justify-center shrink-0 ${stats.approvedTemplates > 0 ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300" : "bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400"}`}>
            {stats.approvedTemplates > 0 ? <CheckCircle2 className="size-4" /> : <Clock className="size-4" />}
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground font-medium">Templates</p>
            <p className="text-sm sm:text-base font-bold text-foreground">
              {stats.approvedTemplates > 0 ? (
                <>{stats.approvedTemplates} <span className="text-[11px] font-normal text-muted-foreground">Approved</span></>
              ) : (
                <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">In Review…</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Pending templates global notice */}
      {stats.approvedTemplates === 0 && isConnected && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
            <Clock className="size-3.5 shrink-0 text-amber-600" />
            <span><strong>All templates are under Meta review.</strong> You cannot send messages until at least one is approved (typically 15–60 min).</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[11px] shrink-0 border-amber-300 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300"
            disabled={syncing}
            onClick={handleSync}
          >
            <RefreshCw className={`size-3 mr-1 ${syncing ? "animate-spin" : ""}`} />
            Check Now
          </Button>
        </div>
      )}

      {/* Delivery proof. A queued or SENT message is never called delivered
          until Meta's status webhook says DELIVERED or READ. */}
      <div
        className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
          deliveryProof.delivered > 0
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200"
            : "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
        }`}
      >
        <p className="font-semibold">
          {deliveryProof.delivered > 0
            ? `Delivery proven: ${deliveryProof.delivered} message${deliveryProof.delivered === 1 ? "" : "s"} confirmed by Meta`
            : "No Meta-confirmed delivery yet"}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed">{deliveryProof.note}</p>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[10px] opacity-90">
          <span>Source: {deliveryProof.source}</span>
          {deliveryProof.lastDeliveredAt && (
            <span>
              Last delivered:{" "}
              {new Date(deliveryProof.lastDeliveredAt).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
          {deliveryProof.lastReadAt && (
            <span>
              Last read:{" "}
              {new Date(deliveryProof.lastReadAt).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>
      </div>

      {/* Launch checklist. Every item is derived from a real connection or
          webhook-backed message status, so this never claims a delivery that
          Meta has not confirmed. */}
      <div className="mt-3 rounded-xl border border-border/70 bg-background/70 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Launch checklist
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {allReady ? (
            <p className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 sm:col-span-2">
              <CheckCircle2 className="size-3.5 shrink-0" />
              Setup complete. Your number, template, consent and delivery loop are ready.
            </p>
          ) : (
            <>
              <ReadinessItem done={readiness.connected} label="WhatsApp Business Account connected" />
              <ReadinessItem done={readiness.numberRegistered} label="Phone number registered with Meta" />
              <ReadinessItem done={readiness.webhookSubscribed} label="Webhook subscribed to Meta" />
              <ReadinessItem done={readiness.approvedTemplate} label="At least one approved template" />
              <ReadinessItem done={readiness.optedInContact} label="At least one opted-in customer" />
              <ReadinessItem done={readiness.billingHealthy} label="Meta billing healthy (no payment error)" />
              <ReadinessItem done={readiness.deliveryProof} label="First message confirmed delivered" />
            </>
          )}
        </div>

        {!readiness.billingHealthy && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-[11px] text-red-900 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-200">
            <p className="font-semibold">Meta billing is not healthy.</p>
            <p className="mt-0.5">
              Add or top up the payment method on your own WABA in Meta Billing. BEYONDVYU cannot
              pay, bundle or mark up Meta message fees. After Meta clears the issue, send one
              approved Utility template and wait for the DELIVERED or READ webhook.
            </p>
            <a
              href={platformBillingUrl || "https://business.facebook.com/billing_hub/accounts/"}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 font-semibold underline"
            >
              Open Meta Billing <ExternalLink className="size-3" />
            </a>
          </div>
        )}

        {stats.pendingRetries > 0 && (
          <p className="mt-2 text-[11px] text-amber-800 dark:text-amber-300">
            {stats.pendingRetries} send{stats.pendingRetries === 1 ? "" : "s"} are retrying or
            terminally failed. Open Automations to inspect the reason and retry only after fixing
            the cause.
          </p>
        )}
      </div>
    </div>
  )
}

function ReadinessItem({ done, label }: { done: boolean; label: string }) {
  return (
    <div className={`flex items-center gap-2 text-xs ${done ? "text-foreground" : "text-muted-foreground"}`}>
      {done ? (
        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Clock className="size-3.5 shrink-0 text-muted-foreground/60" />
      )}
      <span>{label}</span>
    </div>
  )
}
