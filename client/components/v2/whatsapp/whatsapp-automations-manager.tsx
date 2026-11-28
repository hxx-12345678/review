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
import { toast } from "sonner"
import { api } from "@/lib/api"

interface Template {
  id: string
  name: string
  status: string
  category: string
  parameterCount: number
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

interface Props {
  businessId: string
  businessName: string
  templates: Template[]
  rules: Rule[]
  onRefresh: () => Promise<void>
}

export function WhatsAppAutomationsManager({
  businessId,
  businessName,
  templates,
  rules,
  onRefresh,
}: Props) {
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [sectorFilter, setSectorFilter] = useState<string>("ALL")

  // Multi-domain turnkey recipes configuration
  const RECIPES = [
    {
      id: "RECIPE_REVIEW",
      sector: "UNIVERSAL",
      title: "Google Review Invite Auto-Pilot",
      subtitle: "The #1 driver of 5-star Google ratings",
      description: "When a customer visits or submits positive feedback, automatically follow up on WhatsApp asking for an honest Google review.",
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
      title: "Unhappy Customer Shield",
      subtitle: "Stop negative Google reviews before they happen",
      description: "When a customer rates 1–3 stars, instantly send an automated owner apology message with private resolution before they post publicly.",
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
      title: "Instant Welcome & Coupon Delivery",
      subtitle: "Instant engagement when customer scans QR or clicks link",
      description: "When a customer opts in on your 1-tap WhatsApp link or QR code, immediately deliver their welcome coupon or loyalty points.",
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
      title: "Clinic Consultation & Care Pilot",
      subtitle: "NMC & DPDP compliant patient experience feedback",
      description: "Automatically send post-consultation care follow-ups and request a private or public clinic rating from visiting patients.",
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
      title: "Dining Bill & Review Auto-Pilot",
      subtitle: "Follow up with guests after their meal",
      description: "Automatically message guests after their dining session, asking for feedback on dishes, ambiance, and a quick Google review.",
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
      title: "Retail Dispatch & Review Pilot",
      subtitle: "Prompt product review after delivery",
      description: "Engage retail and e-commerce shoppers right after order delivery to collect photo reviews and customer satisfaction scores.",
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

  // Quick 1-click activate for a turnkey recipe
  async function handleActivateRecipe(recipe: typeof RECIPES[0]) {
    const matchingTemplate =
      templates.find((t) => t.status === "APPROVED" && recipe.keywords.some((k) => t.name.toLowerCase().includes(k))) ||
      templates.find((t) => t.status === "APPROVED") ||
      templates[0]

    if (!matchingTemplate) {
      toast.error("Please create a template first in the Templates tab.")
      return
    }

    if (matchingTemplate.status !== "APPROVED") {
      toast.error(
        `Meta is still reviewing "${matchingTemplate.name}". As soon as it's approved, this automation can be activated.`,
      )
      return
    }

    setCreating(true)
    try {
      // Build standard variable mapping (Customer Name, Business Name, Review URL)
      const mapping = [
        { type: "TOKEN" as const, value: "CUSTOMER_NAME" },
        { type: "TOKEN" as const, value: "BUSINESS_NAME" },
        { type: "TOKEN" as const, value: "REVIEW_URL" },
        { type: "TOKEN" as const, value: "DATE" },
      ]

      await api.v2.whatsapp.createAutomationRule({
        businessId,
        name: recipe.title,
        trigger: recipe.trigger as any,
        templateId: matchingTemplate.id,
        delayMinutes: recipe.defaultDelayMinutes,
        variableMap: mapping.slice(0, matchingTemplate.parameterCount),
        headerVariableMap: [{ type: "TOKEN", value: "BUSINESS_NAME" }],
      })

      toast.success(`${recipe.title} is now ACTIVE! Messages will send automatically.`)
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

  return (
    <div className="space-y-6">
      {/* Intro Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground">Turnkey WhatsApp Automations</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Put review collection, prescription delivery, and guest follow-up on 100% autopilot.
          </p>
        </div>
      </div>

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
