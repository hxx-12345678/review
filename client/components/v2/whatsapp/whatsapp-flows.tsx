"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Radio,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Users,
  Webhook,
  Zap,
} from "lucide-react"
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { api } from "@/lib/api"
import { META_SIGNUP_HTTPS_MESSAGE, canUseMetaSignup } from "@/lib/meta-signup"
import { toast } from "sonner"
import { WhatsAppHeader } from "./whatsapp-header"
import { WhatsAppSendComposer, type Template, type Contact } from "./whatsapp-send-composer"
import { WhatsAppInbox } from "./whatsapp-inbox"
import { WhatsAppTemplateManager } from "./whatsapp-template-manager"
import { WhatsAppAutomationsManager } from "./whatsapp-automations-manager"
import { WhatsAppAutoReplySettings } from "./whatsapp-auto-reply-settings"
import { WhatsAppIntegrations } from "./whatsapp-integrations"
import { WhatsAppContactsManager } from "./whatsapp-contacts-manager"
import { WhatsAppAnalytics } from "./whatsapp-analytics"

declare global {
  interface Window {
    FB?: any
    fbAsyncInit?: () => void
  }
}

interface Props {
  businessId: string
  businessName: string
}

interface Overview {
  business: { id: string; name: string; slug: string; country: string; currency: string }
  platform: {
    configured: boolean
    appId: string
    configId: string
    esVersion: string
    esFeatureType?: string
    graphVersion: string
    billingUrl?: string
    managerUrl?: string
  }
  connection: any
  templates: Template[]
  contacts: { total: number; optedIn: number; marketingOptedIn: number; list: Contact[] }
  messages: any[]
  automations: any[]
  automationRules: any[]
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
  stats: {
    outboundSent: number
    delivered: number
    deliveredOnly: number
    read: number
    failed: number
    inbound: number
    pendingRetries: number
  }
}

type Tab =
  | "send"
  | "inbox"
  | "templates"
  | "automations"
  | "auto-reply"
  | "integrations"
  | "contacts"
  | "analytics"
  | "activity"

const TABS: { id: Tab; label: string; icon: any; count?: (ov: Overview) => number }[] = [
  { id: "send", label: "Send message", icon: Send },
  { id: "inbox", label: "Replies", icon: WhatsAppIcon },
  {
    id: "templates",
    label: "Templates",
    icon: Sparkles,
    count: (ov) => ov.templates.filter((t) => t.status === "APPROVED").length,
  },
  {
    id: "automations",
    label: "Automations",
    icon: Zap,
    count: (ov) => ov.automationRules.filter((a) => a.active !== false).length,
  },
  { id: "auto-reply", label: "Auto-replies", icon: Bot },
  { id: "integrations", label: "Integrations", icon: Webhook },
  {
    id: "contacts",
    label: "Customers",
    icon: Users,
    count: (ov) => ov.contacts.optedIn,
  },
  { id: "analytics", label: "Results", icon: Radio },
  { id: "activity", label: "Delivery log", icon: Clock },
]

function loadFacebookSdk(appId: string, version: string): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("Meta SDK is browser-only"))
  if (!canUseMetaSignup(window.location.protocol)) {
    return Promise.reject(new Error(META_SIGNUP_HTTPS_MESSAGE))
  }
  if (window.FB) {
    window.FB.init({ appId, version, xfbml: false, cookie: false })
    return Promise.resolve(window.FB)
  }

  return new Promise((resolve, reject) => {
    if (!document.getElementById("facebook-jssdk")) {
      const script = document.createElement("script")
      script.id = "facebook-jssdk"
      script.src = "https://connect.facebook.net/en_US/sdk.js"
      script.async = true
      script.defer = true
      script.crossOrigin = "anonymous"
      document.body.appendChild(script)
    }

    const started = Date.now()
    const timer = window.setInterval(() => {
      if (window.FB) {
        window.clearInterval(timer)
        window.FB.init({ appId, version, xfbml: false, cookie: false })
        resolve(window.FB)
      } else if (Date.now() - started > 15000) {
        window.clearInterval(timer)
        reject(new Error("Meta's signup script did not load. Check your connection and try again."))
      }
    }, 100)
  })
}

export function WhatsAppFlows({ businessId, businessName }: Props) {
  const [overview, setOverview] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>("send")
  const [connecting, setConnecting] = useState(false)
  const [sendTemplateId, setSendTemplateId] = useState<string | undefined>()
  const [sendContactId, setSendContactId] = useState<string | undefined>()

  // Deep links from the QR page and review-request emails:
  // /dashboard/whatsapp?tab=automations, ?tab=templates, ?template=<id>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requestedTab = params.get("tab")
    if (requestedTab && TABS.some((item) => item.id === requestedTab)) {
      setTab(requestedTab as Tab)
    }
    const requestedTemplate = params.get("template")
    if (requestedTemplate) {
      setSendTemplateId(requestedTemplate)
      setTab("send")
    }
  }, [])

  const pendingCodeRef = useRef<string | null>(null)
  const pendingDataRef = useRef<{
    wabaId?: string
    phoneNumberId?: string
    businessId?: string
    coexistence?: boolean
  } | null>(null)
  const connectingRef = useRef(false)
  const connectAttemptRef = useRef(false)
  const connectTimeoutRef = useRef<number | null>(null)

  const clearConnectTimeout = useCallback(() => {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current)
      connectTimeoutRef.current = null
    }
  }, [])

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.v2.whatsapp.overview(businessId)
      setOverview(data)
      setLoadError(null)
    } catch (err: any) {
      setLoadError(err?.message || "Could not load WhatsApp settings")
    } finally {
      setLoading(false)
    }
  }, [businessId])

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  useEffect(() => {
    return () => clearConnectTimeout()
  }, [clearConnectTimeout])

  const finishConnect = useCallback(async () => {
    const code = pendingCodeRef.current
    const data = pendingDataRef.current
    if (!code || !data?.wabaId || connectingRef.current) return
    if (!data.phoneNumberId && !data.coexistence) return

    connectingRef.current = true
    setConnecting(true)
    clearConnectTimeout()
    try {
      const result = await api.v2.whatsapp.connect({
        businessId,
        code,
        wabaId: data.wabaId,
        phoneNumberId: data.phoneNumberId,
        businessPortfolioId: data.businessId || null,
        coexistence: data.coexistence,
      })
      toast.success("WhatsApp connected successfully.")
      await loadOverview()
    } catch (err: any) {
      toast.error(err?.message || "Could not finish WhatsApp connection.")
    } finally {
      clearConnectTimeout()
      pendingCodeRef.current = null
      pendingDataRef.current = null
      connectingRef.current = false
      connectAttemptRef.current = false
      setConnecting(false)
    }
  }, [businessId, clearConnectTimeout, loadOverview])

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      // Only accept the real Meta origin. A suffix check like
      // endsWith("facebook.com") would also accept evilfacebook.com.
      try {
        const origin = new URL(event.origin)
        if (origin.protocol !== "https:") return
        if (origin.hostname !== "facebook.com" && !origin.hostname.endsWith(".facebook.com")) return
      } catch {
        return
      }
      let data: any
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data
      } catch {
        return
      }
      if (data?.type !== "WA_EMBEDDED_SIGNUP") return

      if (data.event === "CANCEL") {
        clearConnectTimeout()
        setConnecting(false)
        return
      }
      if (data.event === "ERROR") {
        clearConnectTimeout()
        setConnecting(false)
        toast.error(data?.data?.error_message || "Meta reported an error during signup.")
        return
      }

      const payload = data?.data || {}
      pendingDataRef.current = {
        wabaId: payload.waba_id ? String(payload.waba_id) : undefined,
        phoneNumberId: payload.phone_number_id ? String(payload.phone_number_id) : undefined,
        businessId: payload.business_id ? String(payload.business_id) : undefined,
        coexistence: data?.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
      }
      finishConnect()
    }

    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [clearConnectTimeout, finishConnect])

  async function handleConnect() {
    if (!overview?.platform.configured) return
    clearConnectTimeout()
    setConnecting(true)
    try {
      const FB = await loadFacebookSdk(overview.platform.appId, overview.platform.graphVersion)
      FB.login(
        (response: any) => {
          const code = response?.authResponse?.code
          if (!code) {
            setConnecting(false)
            return
          }
          pendingCodeRef.current = code
          finishConnect()
        },
        {
          config_id: overview.platform.configId,
          response_type: "code",
          override_default_response_type: true,
          // Embedded Signup v4 (v2/v3 deprecated Oct 15, 2026). v4 sends
          // session info for every flow, so no sessionInfoVersion is needed.
          // featureType lets an existing WhatsApp Business app number onboard
          // through coexistence; a new number can still be chosen.
          extras: {
            setup: {},
            featureType:
              overview.platform.esFeatureType || "whatsapp_business_app_onboarding",
          },
        },
      )
    } catch (err: any) {
      toast.error(err?.message || "Failed to initialize Meta signup")
      setConnecting(false)
    }
  }

  // Action: Single Send
  async function handleSendSingle(data: {
    contactId?: string
    phone?: string
    name?: string
    templateId: string
    variables: string[]
    headerVariables: string[]
    mediaId?: string
    mediaType?: "DOCUMENT" | "IMAGE"
    mediaUrl?: string
    documentFilename?: string
    carouselMediaIds?: string[]
    consentConfirmed?: boolean
    marketingConsent?: boolean
  }) {
    await api.v2.whatsapp.send({
      businessId,
      contactId: data.contactId,
      phone: data.phone,
      name: data.name,
      templateId: data.templateId,
      variables: data.variables,
      headerVariables: data.headerVariables,
      mediaId: data.mediaId,
      mediaType: data.mediaType,
      mediaUrl: data.mediaUrl,
      documentFilename: data.documentFilename,
      carouselMediaIds: data.carouselMediaIds,
      consentConfirmed: data.consentConfirmed === true,
      marketingConsent: data.marketingConsent,
    })
    await loadOverview()
  }

  // Action: Broadcast
  async function handleSendBroadcast(data: {
    templateId: string
    audience: "ALL_OPTED_IN" | "MARKETING_OPT_IN"
    tags: string[]
    scheduledAt: string
    variables: string[]
    headerVariables: string[]
  }) {
    const response = await api.v2.whatsapp.createCampaign({
      businessId,
      templateId: data.templateId,
      audience: data.audience,
      tags: data.tags,
      scheduledAt: data.scheduledAt,
      variableMap: data.variables.map((v) => ({ type: "TEXT", value: v })),
      headerVariableMap: data.headerVariables.map((v) => ({ type: "TEXT", value: v })),
    })
    await loadOverview()
    return response.campaign
  }

  // Action: Sync Templates with Meta
  async function handleSyncTemplates() {
    try {
      const res = await api.v2.whatsapp.syncTemplates(businessId)
      toast.success(`Synced with Meta! ${(res as any)?.templates?.length || 0} templates found.`)
      await loadOverview()
    } catch (err: any) {
      toast.error(err?.message || "Could not sync templates from Meta")
    }
  }

  // Action: Create Template
  async function handleCreateTemplate(data: {
    name: string
    language: string
    category: "MARKETING" | "UTILITY"
    useCase: string
    headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT"
    headerText?: string
    bodyText: string
    footerText?: string
    bodyExamples?: string[]
  }) {
    await api.v2.whatsapp.createTemplate({
      businessId,
      name: data.name,
      language: data.language,
      category: data.category,
      useCase: data.useCase as any,
      headerFormat: data.headerFormat,
      headerText: data.headerText,
      bodyText: data.bodyText,
      footerText: data.footerText,
      bodyExamples: data.bodyExamples,
    })
    await loadOverview()
  }

  // Action: Add Contact
  async function handleAddContact(data: {
    phone: string
    name?: string
    marketingConsent?: boolean
    tags?: string[]
  }) {
    await api.v2.whatsapp.addContact({
      businessId,
      phone: data.phone,
      name: data.name,
      consentSource: "owner_manual",
      consentConfirmed: true,
      marketingConsent: data.marketingConsent,
      tags: data.tags,
    })
    await loadOverview()
  }

  // Action: Bulk Add Contacts
  async function handleBulkAddContacts(contacts: Array<{
    phone: string
    name?: string
    marketingConsent?: boolean
    tags?: string[]
  }>) {
    const res = await api.v2.whatsapp.bulkAddContacts({
      businessId,
      contacts: contacts.map((c) => ({
        ...c,
        marketingConsent: c.marketingConsent !== false,
      })),
      consentConfirmed: true,
    })
    await loadOverview()
    return { added: res.added || 0, skipped: res.skipped || 0 }
  }

  // Action: Update contact tags
  async function handleUpdateContactTags(contactId: string, tags: string[]) {
    await api.v2.whatsapp.updateContactTags(businessId, contactId, tags)
    await loadOverview()
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[380px] gap-3">
        <Loader2 className="size-8 animate-spin text-[#25D366]" />
        <p className="text-xs text-muted-foreground font-medium">Loading WhatsApp Hub…</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <Card className="border-destructive/30">
        <CardContent className="py-8 text-center space-y-3">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button variant="outline" size="sm" onClick={loadOverview}>
            Try again
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (!overview) return null

  const isConnected = overview.connection && overview.connection.status === "CONNECTED"

  // One task at a time. The owner should never have to read the whole setup
  // checklist to know what to do next.
  const nextStep: {
    tone: "amber" | "red" | "blue" | "green"
    title: string
    description: string
    label: string
    onClick?: () => void
    href?: string
  } = !overview.readiness.numberRegistered
    ? {
        tone: "amber",
        title: "Finish connecting your WhatsApp number",
        description:
          "Meta has not confirmed the number registration yet. Sync the status; if it still fails, reconnect the number.",
        label: "Sync status",
        onClick: handleSyncTemplates,
      }
    : !overview.readiness.webhookSubscribed
      ? {
          tone: "amber",
          title: "Turn on delivery updates",
          description:
            "Without the webhook, the app cannot show DELIVERED or READ. Sync once to subscribe it.",
          label: "Sync status",
          onClick: handleSyncTemplates,
        }
      : !overview.readiness.approvedTemplate
        ? {
            tone: "amber",
            title: "Get one message template approved",
            description:
              "Pick a ready-made template. Meta usually reviews it in 15–60 minutes. You cannot send until one is approved.",
            label: "Choose a template",
            onClick: () => setTab("templates"),
          }
        : !overview.readiness.optedInContact
          ? {
              tone: "amber",
              title: "Add your first customer",
              description:
                "Add one customer who has agreed to receive WhatsApp messages. Consent is required before any send.",
              label: "Add a customer",
              onClick: () => setTab("contacts"),
            }
          : !overview.readiness.billingHealthy
            ? {
                tone: "red",
                title: "Fix Meta billing",
                description:
                  "Meta is rejecting sends for a payment or eligibility reason. Top up your own WABA billing, then send one approved Utility template.",
                label: "Open Meta Billing",
                href:
                  overview.platform.billingUrl ||
                  "https://business.facebook.com/billing_hub/accounts/",
              }
            : !overview.readiness.deliveryProof
              ? {
                  tone: "blue",
                  title: "Send one test message",
                  description:
                    "Send an approved Utility template to yourself or a consented customer. Delivery is proven only when Meta reports DELIVERED or READ.",
                  label: "Send a test",
                  onClick: () => setTab("send"),
                }
              : {
                  tone: "green",
                  title: "Ready to send",
                  description:
                    "Your number, template, consent and delivery loop are working. Send a review request or reply to a customer.",
                  label: "Send a message",
                  onClick: () => setTab("send"),
                }

  const nextStepTone =
    nextStep.tone === "red"
      ? "border-red-200 bg-red-50/70 text-red-950 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-100"
      : nextStep.tone === "green"
        ? "border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-100"
        : nextStep.tone === "blue"
          ? "border-blue-200 bg-blue-50/70 text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/20 dark:text-blue-100"
          : "border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-100"

  return (
    <div className="space-y-6">
      {/* 1. Sleek Command Header (Identity, Live Status & Stats) */}
      <WhatsAppHeader
        businessName={businessName}
        connection={overview.connection}
        stats={{
          optedIn: overview.contacts.optedIn,
          delivered: overview.stats.delivered,
          approvedTemplates: overview.templates.filter((t) => t.status === "APPROVED").length,
          pendingRetries: overview.stats.pendingRetries,
        }}
        readiness={overview.readiness}
        deliveryProof={overview.deliveryProof}
        platformBillingUrl={overview.platform.billingUrl}
        onSync={handleSyncTemplates}
      />

      {/* If Not Connected: Clean Connect Call-to-Action */}
      {!isConnected ? (
        <Card className="border-dashed border-2 shadow-xs">
          <CardContent className="py-12 text-center space-y-4 max-w-md mx-auto">
            <div className="size-14 rounded-3xl bg-[#25D366] text-white flex items-center justify-center mx-auto shadow-sm">
              <WhatsAppIcon className="size-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Connect your WhatsApp Business Account
              </h3>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                Send approved WhatsApp templates and customer updates from your own Meta WABA.
                Meta bills your business directly; BEYONDVYU adds no message-fee markup.
              </p>
            </div>
            <Button
              size="lg"
              className="bg-[#25D366] hover:bg-[#20ba59] text-white font-bold text-xs rounded-xl shadow-xs gap-2"
              disabled={connecting}
              onClick={handleConnect}
            >
              {connecting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {connecting ? "Connecting Meta…" : "Connect WhatsApp with Meta"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* One clear next action. This is deliberately a single task, not a
              dashboard of everything the owner could do. */}
          <div className={`rounded-xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${nextStepTone}`}>
            <div className="flex items-start gap-2.5">
              {nextStep.tone === "green" ? (
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
                  Next step
                </p>
                <p className="text-sm font-semibold">{nextStep.title}</p>
                <p className="text-[11px] leading-relaxed opacity-90">{nextStep.description}</p>
              </div>
            </div>
            {nextStep.href ? (
              <a
                href={nextStep.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-current/30 bg-white/70 px-3 py-2 text-xs font-semibold hover:bg-white dark:bg-black/20 dark:hover:bg-black/30"
              >
                {nextStep.label}
                <ExternalLink className="size-3.5" />
              </a>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5 border-current/30 bg-white/70 text-current hover:bg-white dark:bg-black/20 dark:hover:bg-black/30"
                onClick={nextStep.onClick}
              >
                {nextStep.label}
                <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>

          {/* 2. Modern Navigation Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b">
            {TABS.map((item) => {
              const Icon = item.icon
              const count = item.count ? item.count(overview) : undefined
              const isActive = tab === item.id

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition ${
                    isActive
                      ? "bg-[#25D366] text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                  {typeof count === "number" && count > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive
                          ? "bg-white/25 text-white"
                          : "bg-muted-foreground/15 text-muted-foreground"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* 3. Tab Contents */}
          <div className="pt-1">
            {/* Tab: Send & Broadcast */}
            {tab === "send" && (
              <WhatsAppSendComposer
                businessId={businessId}
                businessName={businessName}
                businessSlug={overview.business.slug}
                templates={overview.templates}
                contacts={overview.contacts.list}
                initialTemplateId={sendTemplateId}
                initialContactId={sendContactId}
                onSendSingle={handleSendSingle}
                onSendBroadcast={handleSendBroadcast}
                onSwitchToTemplates={() => setTab("templates")}
              />
            )}

            {/* Tab: Live Inbox */}
            {tab === "inbox" && <WhatsAppInbox businessId={businessId} />}

            {/* Tab: Templates */}
            {tab === "templates" && (
              <WhatsAppTemplateManager
                businessName={businessName}
                businessSlug={overview.business.slug}
                templates={overview.templates}
                onCreateTemplate={handleCreateTemplate}
                onSelectForSend={(tplId) => {
                  setSendTemplateId(tplId)
                  setTab("send")
                }}
                onSync={handleSyncTemplates}
              />
            )}

            {/* Tab: Automations */}
            {tab === "automations" && (
              <WhatsAppAutomationsManager
                businessId={businessId}
                businessName={businessName}
                templates={overview.templates}
                rules={overview.automationRules}
                queue={overview.automations}
                onRefresh={loadOverview}
              />
            )}

            {/* Tab: Constrained auto-replies */}
            {tab === "auto-reply" && <WhatsAppAutoReplySettings businessId={businessId} />}

            {/* Tab: Signed event integrations */}
            {tab === "integrations" && (
              <WhatsAppIntegrations
                businessId={businessId}
                templates={overview.templates}
                contacts={overview.contacts.list}
              />
            )}

            {/* Tab: Audience & Contacts */}
            {tab === "contacts" && (
              <WhatsAppContactsManager
                businessName={businessName}
                businessSlug={overview.business.slug}
                contacts={overview.contacts.list}
                onAddContact={handleAddContact}
                onBulkAddContacts={handleBulkAddContacts}
                onUpdateTags={handleUpdateContactTags}
                onSelectForSend={(contactId) => {
                  setSendContactId(contactId)
                  setTab("send")
                }}
              />
            )}

            {/* Tab: Analytics */}
            {tab === "analytics" && <WhatsAppAnalytics businessId={businessId} />}

            {/* Tab: Message Activity History */}
            {tab === "activity" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-foreground">Message Activity Log</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Live status of every WhatsApp message sent from your business.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={loadOverview} className="h-8 gap-1.5 text-xs">
                    <RefreshCw className="size-3.5" /> Refresh Log
                  </Button>
                </div>

                <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted/50 border-b text-muted-foreground uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Recipient</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Message Preview</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {overview.messages.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-muted-foreground">
                            No messages sent yet. Head to "Send &amp; Broadcast" to send your first message.
                          </td>
                        </tr>
                      ) : (
                        overview.messages.map((msg: any) => (
                          <tr key={msg.id} className="hover:bg-muted/30 transition">
                            <td className="py-3 px-4 font-mono font-medium text-foreground">
                              {msg.contact?.phone ? `+${msg.contact.phone}` : "Customer"}
                            </td>
                            <td className="py-3 px-4">
                              <Badge variant="outline" className="text-[10px] uppercase font-mono">
                                {msg.messageType}
                              </Badge>
                            </td>
                            <td className="py-3 px-4 text-muted-foreground max-w-xs truncate">
                              {msg.bodyPreview || "—"}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  msg.status === "DELIVERED" || msg.status === "READ"
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300"
                                    : msg.status === "FAILED"
                                    ? "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-300"
                                    : "bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300"
                                }`}
                              >
                                {msg.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-muted-foreground">
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                                month: "short",
                                day: "numeric",
                              })}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
