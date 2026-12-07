"use client"

import { useCallback, useEffect, useState } from "react"
import { Bot, Info, Loader2, Save, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

interface AutoReplyIntent {
  intent: string
  keywords: string[]
  reply: string
  includeEscalationHint: boolean
  enabled: boolean
}

interface AutoReplySettings {
  enabled: boolean
  configured: boolean
  intents: AutoReplyIntent[]
  maxPerDay: number
  escalationPhone: string | null
  escalationEmail: string | null
}

const INTENT_LABELS: Record<string, string> = {
  GREETING: "Greeting",
  HOURS: "Opening hours",
  LOCATION: "Location / directions",
  BOOKING: "Booking / appointment",
  PRICING: "Pricing",
  THANKS: "Thanks",
  CUSTOM: "Custom",
}

export function WhatsAppAutoReplySettings({ businessId }: { businessId: string }) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [intents, setIntents] = useState<AutoReplyIntent[]>([])
  const [maxPerDay, setMaxPerDay] = useState("3")
  const [escalationPhone, setEscalationPhone] = useState("")
  const [escalationEmail, setEscalationEmail] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.v2.whatsapp.autoReply(businessId)
      const settings = data.settings as AutoReplySettings
      setEnabled(Boolean(settings?.enabled))
      setIntents(
        (settings?.intents || []).map((entry) => ({
          intent: entry.intent,
          keywords: Array.isArray(entry.keywords) ? entry.keywords : [],
          reply: entry.reply || "",
          includeEscalationHint: entry.includeEscalationHint !== false,
          enabled: Boolean(entry.enabled),
        })),
      )
      setMaxPerDay(String(settings?.maxPerDay || 3))
      setEscalationPhone(settings?.escalationPhone || "")
      setEscalationEmail(settings?.escalationEmail || "")
    } catch (err: any) {
      toast.error(err?.message || "Could not load auto-reply settings")
    } finally {
      setLoading(false)
    }
  }, [businessId])

  useEffect(() => {
    load()
  }, [load])

  function updateIntent(index: number, patch: Partial<AutoReplyIntent>) {
    setIntents((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...patch } : entry,
      ),
    )
  }

  async function save() {
    setSaving(true)
    try {
      await api.v2.whatsapp.updateAutoReply({
        businessId,
        enabled,
        intents: intents.map((entry) => ({
          ...entry,
          keywords: entry.keywords.map((keyword) => keyword.trim()).filter(Boolean),
          reply: entry.reply.trim(),
        })),
        maxPerDay: Number(maxPerDay) || 3,
        escalationPhone: escalationPhone.trim() || null,
        escalationEmail: escalationEmail.trim() || null,
      })
      toast.success("Auto-reply settings saved.")
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not save auto-reply settings")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[240px] gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-[#25D366]" />
        Loading auto-reply settings…
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <Bot className="size-4 text-[#25D366]" />
                Constrained auto-replies
                <Badge variant={enabled ? "default" : "secondary"} className="text-[10px]">
                  {enabled ? "On" : "Off by default"}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs max-w-2xl">
                Your team writes every reply. We only match an exact keyword, inside the
                24-hour customer service window, and never for STOP, marketing opt-outs,
                complaints, refunds, payments, medical, legal, or emergency messages.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {enabled ? "Enabled" : "Disabled"}
              </span>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 p-3 text-[11px] text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert className="size-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Meta requires a clear path to a human.</p>
              <p>
                Every reply includes a “Reply HUMAN” line unless you add a support email
                or phone below. Someone must watch the Replies tab for those handoffs.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="auto-reply-max" className="text-xs">
                Max auto-replies per contact / 24h
              </Label>
              <Input
                id="auto-reply-max"
                type="number"
                min={1}
                max={20}
                value={maxPerDay}
                onChange={(event) => setMaxPerDay(event.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auto-reply-phone" className="text-xs">
                Escalation phone (optional)
              </Label>
              <Input
                id="auto-reply-phone"
                value={escalationPhone}
                onChange={(event) => setEscalationPhone(event.target.value)}
                placeholder="+91 98765 43210"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auto-reply-email" className="text-xs">
                Escalation email (optional)
              </Label>
              <Input
                id="auto-reply-email"
                type="email"
                value={escalationEmail}
                onChange={(event) => setEscalationEmail(event.target.value)}
                placeholder="support@yourbusiness.com"
                className="h-9 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {intents.map((entry, index) => (
          <Card key={entry.intent} className="border-dashed">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">
                  {INTENT_LABELS[entry.intent] || entry.intent}
                </CardTitle>
                <Switch
                  checked={entry.enabled}
                  onCheckedChange={(checked) => updateIntent(index, { enabled: checked })}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="space-y-1">
                <Label className="text-[11px]">
                  Keywords (comma separated, exact words or phrases)
                </Label>
                <Input
                  value={entry.keywords.join(", ")}
                  onChange={(event) =>
                    updateIntent(index, {
                      keywords: event.target.value.split(",").map((value) => value.trim()),
                    })
                  }
                  placeholder="hours, open, timing"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">
                  Your reply. Use {"{business_name}"} and {"{customer_name}"}.
                </Label>
                <Textarea
                  value={entry.reply}
                  onChange={(event) => updateIntent(index, { reply: event.target.value })}
                  placeholder="We are open Monday to Saturday, 10am to 8pm."
                  rows={3}
                  className="text-xs"
                  maxLength={1000}
                />
              </div>
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={entry.includeEscalationHint}
                  onChange={(event) =>
                    updateIntent(index, { includeEscalationHint: event.target.checked })
                  }
                />
                Add the “Reply HUMAN” handoff line
              </label>
              {entry.enabled && !entry.reply.trim() && (
                <p className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  Add a reply before enabling this intent.
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-muted-foreground flex items-start gap-1.5 max-w-2xl">
          <Info className="size-3.5 shrink-0 mt-0.5" />
          Auto-replies are service messages. They do not grant marketing consent and are
          never used outside the 24-hour window.
        </p>
        <Button onClick={save} disabled={saving} className="gap-1.5">
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save auto-replies
        </Button>
      </div>
    </div>
  )
}
