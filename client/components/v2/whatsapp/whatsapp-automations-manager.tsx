"use client"

import { useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gift,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
  Stethoscope,
  Trash2,
  UtensilsCrossed,
  Zap,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { api } from "@/lib/api"

interface Template {
  id: string
  name: string
  status: string
  category: string
  parameterCount: number
  headerParameterCount?: number
  components?: unknown
}

interface Rule {
  id: string
  name: string
  trigger: string
  delayMinutes: number
  active: boolean
  template: {
    id: string
    name: string
    status: string
  }
}

interface QueueItem {
  id: string
  status: string
  attempts: number
  maxAttempts: number
  nextAttemptAt: string | null
  lastAttemptAt: string | null
  lastErrorCode: string | null
  lastErrorClass: string | null
  terminalReason: string | null
  error: string | null
  purpose: string | null
  scheduledAt: string
  contact: { id: string; name: string | null; phone: string } | null
  template: { id: string; name: string; status: string } | null
}

interface Props {
  businessId: string
  businessName: string
  templates: Template[]
  rules: Rule[]
  queue: QueueItem[]
  onRefresh: () => Promise<void>
}

function headerFormatOf(template: Template): string | null {
  if (!Array.isArray(template.components)) return null
  const header = (template.components as any[]).find(
    (c: any) => String(c?.type || "").toUpperCase() === "HEADER",
  )
  return header?.format ? String(header.format).toUpperCase() : null
}

export function WhatsAppAutomationsManager({
  businessId,
  businessName,
  templates,
  rules,
  queue,
  onRefresh,
}: Props) {
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [sectorFilter, setSectorFilter] = useState<string>("ALL")
  const [retryingId, setRetryingId] = useState<string | null>(null)

  // Static media follow-up form. Deliberately URL-based: a scheduled rule has
  // one file for every recipient. Per-customer bills need an order/EHR
  // integration that uploads a fresh file at send time.
  const [mediaTemplateId, setMediaTemplateId] = useState("")
  const [mediaTrigger, setMediaTrigger] = useState<"FEEDBACK_RECEIVED" | "OPT_IN_RECEIVED">(
    "FEEDBACK_RECEIVED",
  )
  const [mediaUrl, setMediaUrl] = useState("")
  const [mediaFilename, setMediaFilename] = useState("")
  const [mediaDelay, setMediaDelay] = useState(0)
  const [mediaBodyValues, setMediaBodyValues] = useState<string[]>([])
  const [creatingMedia, setCreatingMedia] = useState(false)

  const mediaTemplates = templates.filter((t) => {
    const format = headerFormatOf(t)
    return t.status === "APPROVED" && (format === "IMAGE" || format === "DOCUMENT")
  })
  const selectedMediaTemplate = templates.find((t) => t.id === mediaTemplateId)
  const selectedMediaFormat = selectedMediaTemplate ? headerFormatOf(selectedMediaTemplate) : null

  function handleMediaTemplateChange(templateId: string) {
    setMediaTemplateId(templateId)
    const template = templates.find((t) => t.id === templateId)
    setMediaBodyValues(Array.from({ length: template?.parameterCount || 0 }, () => ""))
  }

  async function handleCreateMediaAutomation() {
    if (!selectedMediaTemplate) {
      toast.error("Choose an approved PDF or image template.")
      return
    }
    if (!/^https:\/\//i.test(mediaUrl.trim())) {
      toast.error("Enter a public HTTPS link that Meta can download.")
      return
    }
    if (mediaBodyValues.some((value) => !value.trim())) {
      toast.error("Fill every template variable. This form sends the same values to every recipient.")
      return
    }
    if ((selectedMediaTemplate.headerParameterCount || 0) > 0) {
      toast.error("This media template has a variable header, which this static form cannot fill.")
      return
    }

    setCreatingMedia(true)
    try {
      await api.v2.whatsapp.createAutomationRule({
        businessId,
        name: `Media follow-up: ${selectedMediaTemplate.name}`,
        trigger: mediaTrigger,
        templateId: selectedMediaTemplate.id,
        delayMinutes: Math.max(0, Number(mediaDelay) || 0),
        variableMap: mediaBodyValues.map((value) => ({ type: "TEXT" as const, value: value.trim() })),
        headerVariableMap: [],
        mediaUrl: mediaUrl.trim(),
        mediaFilename: mediaFilename.trim() || undefined,
      })
      toast.success("Media follow-up created. It will send the same file to every recipient.")
      setMediaTemplateId("")
      setMediaUrl("")
      setMediaFilename("")
      setMediaBodyValues([])
      await onRefresh()
    } catch (err: any) {
      toast.error(err?.message || "Could not create the media follow-up")
    } finally {
      setCreatingMedia(false)
    }
  }

  // Multi-domain turnkey recipes configuration
  const RECIPES = [
    {
      id: "RECIPE_REVIEW",
      sector: "UNIVERSAL",
      title: "Google Review Invite Auto-Pilot",
      subtitle: "Follow up after a consented customer submits feedback",
      description: "When a customer submits feedback and consents to WhatsApp, queue an approved review-request template. It does not filter by rating or guarantee a review.",
      icon: Star,
      iconColor: "text-amber-500 bg-amber-50 dark:bg-amber-950/40 border-amber-200",
      trigger: "FEEDBACK_RECEIVED",
      defaultDelayMinutes: 60,
      badgeText: "Most Popular",
      keywords: ["review", "post_visit", "feedback"],
    },
    {
      id: "RECIPE_NEGATIVE_SHIELD",
      sector: "UNIVERSAL",
      title: "Private Feedback Follow-up",
      subtitle: "Invite an unhappy customer to resolve it privately",
      description: "When any customer submits feedback, queue an approved private follow-up template. This trigger does not filter by rating, so review the template text and never imply that negative reviews will be hidden.",
      icon: ShieldAlert,
      iconColor: "text-red-500 bg-red-50 dark:bg-red-950/40 border-red-200",
      trigger: "FEEDBACK_RECEIVED",
      defaultDelayMinutes: 0,
      badgeText: "Reputation Saver",
      keywords: ["feedback", "customer", "shield"],
    },
    {
      id: "RECIPE_OPT_IN_WELCOME",
      sector: "UNIVERSAL",
      title: "Instant Welcome Message",
      subtitle: "Respond when a customer opts in",
      description: "When a customer opts in on your WhatsApp link or QR code, queue an approved welcome template. A coupon or loyalty value must already exist in the approved template; this app does not generate one.",
      icon: Gift,
      iconColor: "text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200",
      trigger: "OPT_IN_RECEIVED",
      defaultDelayMinutes: 0,
      badgeText: "Engagement",
      keywords: ["offer", "welcome", "coupon"],
    },
    {
      id: "RECIPE_CLINIC_CARE",
      sector: "HEALTHCARE",
      title: "Clinic Feedback Follow-up",
      subtitle: "Patient experience feedback with consent",
      description: "When a patient opts in and submits feedback, queue an approved clinic follow-up template. You remain responsible for clinical, privacy, and consent compliance.",
      icon: Stethoscope,
      iconColor: "text-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-200",
      trigger: "FEEDBACK_RECEIVED",
      defaultDelayMinutes: 120,
      badgeText: "Healthcare",
      keywords: ["clinic", "doctor", "prescription", "health"],
    },
    {
      id: "RECIPE_RESTAURANT_PILOT",
      sector: "DINING",
      title: "Dining Feedback Follow-up",
      subtitle: "Follow up with guests who submit feedback",
      description: "When a guest submits feedback and opts in, queue an approved dining follow-up template. Bills and receipts must be attached individually from Send & Broadcast.",
      icon: UtensilsCrossed,
      iconColor: "text-orange-500 bg-orange-50 dark:bg-orange-950/40 border-orange-200",
      trigger: "FEEDBACK_RECEIVED",
      defaultDelayMinutes: 90,
      badgeText: "Dining",
      keywords: ["bill", "restaurant", "dining", "table"],
    },
    {
      id: "RECIPE_RETAIL_DELIVERY",
      sector: "RETAIL",
      title: "Retail Feedback Follow-up",
      subtitle: "Follow up after a consented customer submits feedback",
      description: "When a retail customer submits feedback and opts in, queue an approved follow-up template. This app does not receive delivery events or collect photo reviews by itself.",
      icon: ShoppingBag,
      iconColor: "text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200",
      trigger: "FEEDBACK_RECEIVED",
      defaultDelayMinutes: 180,
      badgeText: "Retail & D2C",
      keywords: ["order", "retail", "invoice", "delivered"],
    },
  ]

  const SECTOR_TABS = [
    { id: "ALL", label: "🌟 All Recipes" },
    { id: "UNIVERSAL", label: "⚡ Universal Core" },
    { id: "HEALTHCARE", label: "🏥 Clinics & Doctors" },
    { id: "DINING", label: "🍽️ Restaurants & Cafes" },
    { id: "RETAIL", label: "🛍️ Retail & D2C" },
  ]

  const filteredRecipes = RECIPES.filter((r) => {
    if (sectorFilter === "ALL") return true
    return r.sector === sectorFilter
  })

  // Find existing rule matching trigger and name
  function getExistingRule(recipe: typeof RECIPES[0]) {
    // 1. Precise name or recipe ID or keyword match
    const byName = rules.find(
      (r) =>
        r.trigger === recipe.trigger &&
        (r.name.toLowerCase().includes(recipe.title.toLowerCase()) ||
          r.name.toLowerCase().includes(recipe.id.toLowerCase()) ||
          recipe.keywords.some((kw) => r.name.toLowerCase().includes(kw))),
    )
    if (byName) return byName

    // 2. Only fallback to pure trigger match if this trigger is completely unique to this recipe
    const recipesWithSameTrigger = RECIPES.filter((r) => r.trigger === recipe.trigger)
    if (recipesWithSameTrigger.length === 1) {
      return rules.find((r) => r.trigger === recipe.trigger)
    }

    return undefined
  }

  // Toggle rule active status
  async function handleToggleRule(rule: Rule) {
    setTogglingId(rule.id)
    try {
      await api.v2.whatsapp.toggleAutomationRule(rule.id, businessId, !rule.active)
      toast.success(`Automation ${!rule.active ? "activated" : "paused"}`)
      await onRefresh()
    } catch (err: any) {
      toast.error(err?.message || "Failed to update automation")
    } finally {
      setTogglingId(null)
    }
  }

  // Quick 1-click activate for a turnkey recipe.
  //
  // We only match a template whose name contains one of the recipe keywords.
  // The old version silently fell back to "any approved template" (or even an
  // unapproved one), which could send a bill template for a review automation
  // or fill variables in the wrong order.
  async function handleActivateRecipe(recipe: typeof RECIPES[0]) {
    const matchingTemplate = templates.find(
      (t) =>
        t.status === "APPROVED" &&
        recipe.keywords.some((k) => t.name.toLowerCase().includes(k)),
    )

    if (!matchingTemplate) {
      toast.error(
        `No approved template matches this recipe. Create/approve a template whose name contains: ${recipe.keywords.join(", ")}.`,
      )
      return
    }

    const format = headerFormatOf(matchingTemplate)
    if (format === "IMAGE" || format === "DOCUMENT") {
      toast.error(
        `"${matchingTemplate.name}" has a ${format.toLowerCase()} header. Use the static PDF/image follow-up form above so you can supply the file.`,
      )
      return
    }
    if (
      Array.isArray(matchingTemplate.components) &&
      (matchingTemplate.components as any[]).some(
        (c: any) => String(c?.type || "").toUpperCase() === "CAROUSEL",
      )
    ) {
      toast.error("Carousel templates are not supported in automations yet.")
      return
    }

    // Variable maps are positional. Keep the same safe order for every recipe
    // and only send as many values as the approved template declares.
    const baseTokens =
      recipe.trigger === "OPT_IN_RECEIVED"
        ? ["CUSTOMER_NAME", "BUSINESS_NAME"]
        : ["CUSTOMER_NAME", "BUSINESS_NAME", "REVIEW_URL", "DATE"]

    const mapping = baseTokens
      .slice(0, matchingTemplate.parameterCount)
      .map((value) => ({ type: "TOKEN" as const, value }))

    const headerVariableMap =
      (matchingTemplate.headerParameterCount || 0) > 0
        ? [{ type: "TOKEN" as const, value: "BUSINESS_NAME" }]
        : []

    setCreating(true)
    try {
      await api.v2.whatsapp.createAutomationRule({
        businessId,
        name: recipe.title,
        trigger: recipe.trigger as any,
        templateId: matchingTemplate.id,
        delayMinutes: recipe.defaultDelayMinutes,
        variableMap: mapping,
        headerVariableMap,
      })

      toast.success(
        `${recipe.title} is active. It will use "${matchingTemplate.name}" after the trigger. Verify the template's variable order before relying on it.`,
      )
      await onRefresh()
    } catch (err: any) {
      toast.error(err?.message || "Could not activate automation")
    } finally {
      setCreating(false)
    }
  }

  // Delete rule
  async function handleDelete(ruleId: string) {
    try {
      await api.v2.whatsapp.deleteAutomationRule(ruleId, businessId)
      toast.success("Automation removed")
      await onRefresh()
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete automation")
    }
  }

  // Retry a terminal send only after the owner has fixed the cause. Consent,
  // template and recipient failures are shown as terminal and are not retried
  // automatically.
  async function handleRetry(item: QueueItem) {
    setRetryingId(item.id)
    try {
      await api.v2.whatsapp.retryAutomation(businessId, item.id)
      toast.success("Message re-queued. Meta will still decide whether it can be delivered.")
      await onRefresh()
    } catch (err: any) {
      toast.error(err?.message || "Could not retry this message")
    } finally {
      setRetryingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground">Turnkey WhatsApp Automations</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Follow up after feedback or opt-in. Automations use approved templates and run on a scheduler.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 dark:border-blue-900/50 dark:bg-blue-950/20 px-3.5 py-3 text-[11px] text-blue-900 dark:text-blue-200">
        <strong>What is actually wired:</strong> only <code>FEEDBACK_RECEIVED</code> and{" "}
        <code>OPT_IN_RECEIVED</code> start a rule. Appointment, order, prescription and festival
        triggers are not emitted by this app yet. Static PDFs and images can be automated below;
        per-customer bills still need an order/EHR integration.
      </div>

      {/* Static media follow-up */}
      <Card className="shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold">Static PDF / image follow-up</CardTitle>
          <CardDescription className="text-xs">
            Send the same approved document or image template after feedback or opt-in. The file
            must be a public HTTPS link. To send a different bill or prescription to each customer,
            connect the order/EHR system that generates that file.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {mediaTemplates.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No approved PDF or image templates yet. Create one in WhatsApp Manager with a media
              header, approve it there, then click Sync Status in the Templates tab.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Approved media template</label>
                  <select
                    value={mediaTemplateId}
                    onChange={(e) => handleMediaTemplateChange(e.target.value)}
                    className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                  >
                    <option value="">Choose a template…</option>
                    {mediaTemplates.map((template) => (
                      <option key={template.id} value={template.id}>
                        {template.name} ({headerFormatOf(template)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Start when</label>
                  <select
                    value={mediaTrigger}
                    onChange={(e) =>
                      setMediaTrigger(e.target.value as "FEEDBACK_RECEIVED" | "OPT_IN_RECEIVED")
                    }
                    className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
                  >
                    <option value="FEEDBACK_RECEIVED">Customer submits feedback</option>
                    <option value="OPT_IN_RECEIVED">Customer opts in</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Public HTTPS file link</label>
                  <Input
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder={
                      selectedMediaFormat === "DOCUMENT"
                        ? "https://cdn.example.com/menu.pdf"
                        : "https://cdn.example.com/offer.jpg"
                    }
                    className="h-10 rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">File name shown in WhatsApp</label>
                  <Input
                    value={mediaFilename}
                    onChange={(e) => setMediaFilename(e.target.value)}
                    placeholder={selectedMediaFormat === "DOCUMENT" ? "Menu.pdf" : "Optional"}
                    className="h-10 rounded-xl"
                  />
                </div>
              </div>

              {selectedMediaTemplate && selectedMediaTemplate.parameterCount > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {mediaBodyValues.map((value, index) => (
                    <div key={index} className="space-y-1.5">
                      <label className="text-xs font-medium">Variable {`{{${index + 1}}}`}</label>
                      <Input
                        value={value}
                        onChange={(e) => {
                          const next = [...mediaBodyValues]
                          next[index] = e.target.value
                          setMediaBodyValues(next)
                        }}
                        placeholder="Same value for every recipient"
                        className="h-10 rounded-xl"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Delay (minutes)</label>
                  <Input
                    type="number"
                    min={0}
                    value={mediaDelay}
                    onChange={(e) => setMediaDelay(Number(e.target.value))}
                    className="h-10 w-32 rounded-xl"
                  />
                </div>
                <Button
                  onClick={handleCreateMediaAutomation}
                  disabled={creatingMedia || !mediaTemplateId}
                  className="h-10 bg-[#25D366] hover:bg-[#20ba59] text-white font-semibold rounded-xl"
                >
                  {creatingMedia ? "Creating…" : "Create media follow-up"}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Sector Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b pb-3">
        {SECTOR_TABS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => setSectorFilter(sec.id)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              sectorFilter === sec.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground hover:bg-background"
            }`}
          >
            {sec.label}
          </button>
        ))}
      </div>

      {/* Recipe Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {filteredRecipes.map((recipe) => {
          const Icon = recipe.icon
          const existing = getExistingRule(recipe)
          const isActive = existing?.active === true

          return (
            <Card
              key={recipe.id}
              className={`relative flex flex-col justify-between overflow-hidden transition-all shadow-xs ${
                isActive
                  ? "border-emerald-500/60 bg-emerald-50/20 dark:bg-emerald-950/10 ring-1 ring-emerald-500/30"
                  : "hover:border-border/80"
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className={`size-10 rounded-xl flex items-center justify-center border ${recipe.iconColor}`}>
                    <Icon className="size-5" />
                  </div>
                  <Badge variant="outline" className="text-[10px] font-semibold tracking-wide">
                    {recipe.badgeText}
                  </Badge>
                </div>

                <CardTitle className="text-sm font-bold text-foreground mt-2 leading-tight">
                  {recipe.title}
                </CardTitle>
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {recipe.subtitle}
                </p>
              </CardHeader>

              <CardContent className="space-y-4 pt-0">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {recipe.description}
                </p>

                {/* Timing info */}
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-2 border-t border-border/50">
                  <Clock className="size-3.5 text-slate-400" />
                  <span>
                    Timing: {recipe.defaultDelayMinutes === 0 ? "Instant" : `${recipe.defaultDelayMinutes / 60} hour delay`}
                  </span>
                </div>

                {/* Status & CTA Button */}
                <div className="pt-1">
                  {existing ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <span
                            className={`size-2 rounded-full ${
                              isActive ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                            }`}
                          />
                          {isActive ? "Active & Running" : "Paused"}
                        </span>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {existing.template.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant={isActive ? "outline" : "default"}
                          disabled={togglingId === existing.id}
                          onClick={() => handleToggleRule(existing)}
                          className={`flex-1 h-8 text-xs font-semibold rounded-lg ${
                            !isActive
                              ? "bg-[#25D366] hover:bg-[#20ba59] text-white"
                              : ""
                          }`}
                        >
                          {togglingId === existing.id
                            ? "Updating…"
                            : isActive
                            ? "Pause Auto-Pilot"
                            : "Resume Auto-Pilot"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(existing.id)}
                          className="h-8 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      disabled={creating}
                      onClick={() => handleActivateRecipe(recipe)}
                      className="w-full h-8 text-xs font-semibold bg-[#25D366] hover:bg-[#20ba59] text-white rounded-lg shadow-2xs gap-1.5"
                    >
                      <Zap className="size-3.5 fill-white" />
                      1-Click Turn On Auto-Pilot
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Scheduled and failed sends. Terminal states are explicit; only FAILED
          can be manually re-queued after the owner fixes the cause. */}
      <div className="space-y-3 pt-4 border-t">
        <div>
          <h4 className="text-sm font-bold text-foreground">Scheduled &amp; failed sends</h4>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Retries are automatic only for transient transport or rate-limit failures. Consent,
            template, recipient and payment failures stay terminal until you fix the cause and
            retry manually.
          </p>
        </div>

        {queue.length === 0 ? (
          <p className="rounded-xl border bg-muted/20 px-3 py-4 text-xs text-muted-foreground">
            No scheduled or failed sends yet.
          </p>
        ) : (
          <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-b text-muted-foreground uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Recipient</th>
                    <th className="py-2.5 px-4">Template</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Attempts</th>
                    <th className="py-2.5 px-4">Next / reason</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {queue.map((item) => {
                    const isFailed = item.status === "FAILED"
                    const isPending = item.status === "SCHEDULED" || item.status === "RETRYING"
                    return (
                      <tr key={item.id} className="hover:bg-muted/30 transition">
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-foreground">
                            {item.contact?.name || (item.contact?.phone ? `+${item.contact.phone}` : "Customer")}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {new Date(item.scheduledAt).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground">
                          {item.template?.name || "—"}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.status === "SENT"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                : isFailed
                                  ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                  : item.status === "SKIPPED"
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                    : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-muted-foreground">
                          {item.attempts}/{item.maxAttempts}
                        </td>
                        <td className="py-2.5 px-4 max-w-[280px]">
                          {isPending && item.nextAttemptAt ? (
                            <span className="text-[11px] text-muted-foreground">
                              Next attempt{" "}
                              {new Date(item.nextAttemptAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          ) : item.error ? (
                            <span className="text-[11px] text-red-700 dark:text-red-300 break-words">
                              {item.terminalReason ? `${item.terminalReason}: ` : ""}
                              {item.error}
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {isFailed ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={retryingId === item.id}
                              onClick={() => handleRetry(item)}
                              className="h-7 text-[11px]"
                            >
                              {retryingId === item.id ? "Re-queuing…" : "Retry"}
                            </Button>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">
                              {isPending ? "Queued" : "No action"}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Active Rules List Table (if any custom rules exist) */}
      {rules.length > 0 && (
        <div className="space-y-3 pt-4 border-t">
          <h4 className="text-sm font-bold text-foreground">Active Automation Rules ({rules.length})</h4>
          <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 border-b text-muted-foreground uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Rule Name</th>
                  <th className="py-2.5 px-4">Trigger</th>
                  <th className="py-2.5 px-4">Template</th>
                  <th className="py-2.5 px-4">Delay</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-muted/30 transition">
                    <td className="py-2.5 px-4 font-semibold text-foreground">{rule.name}</td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground">
                      {rule.trigger}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-foreground">
                      {rule.template.name}
                    </td>
                    <td className="py-2.5 px-4 text-muted-foreground">
                      {rule.delayMinutes === 0 ? "Instant" : `${rule.delayMinutes} min`}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rule.active
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {rule.active ? "● Active" : "○ Paused"}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleToggleRule(rule)}
                          className="h-7 text-[11px]"
                        >
                          {rule.active ? "Pause" : "Resume"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(rule.id)}
                          className="h-7 px-1.5 text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
