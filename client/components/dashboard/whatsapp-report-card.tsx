"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { AlertTriangle, CheckCircle2, ExternalLink, Eye, Loader2, Mail, Send, XCircle } from "lucide-react"
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { useBusiness } from "@/lib/business-context"
import { phonePlaceholder } from "@/lib/locale-examples"
import { toast } from "sonner"

interface Props {
  businessId: string
}

/**
 * Owner-facing reputation report. Nothing here is ever sent to customers:
 * the WhatsApp message goes to the owner's own number, and the email digest
 * goes to the account address. Automatic scheduled delivery does not exist
 * yet, so the card only offers actions that really do something today.
 */
export function WhatsAppReportCard({ businessId }: Props) {
  const { currentBusiness } = useBusiness()
  const [period, setPeriod] = useState<"weekly" | "monthly">("weekly")
  const [ownerPhone, setOwnerPhone] = useState("")
  const [ownerConsent, setOwnerConsent] = useState(false)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [connected, setConnected] = useState(false)
  const [templateApproved, setTemplateApproved] = useState(false)
  const [configuredReason, setConfiguredReason] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<"preview" | "send" | "email" | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [deliveredVia, setDeliveredVia] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const s = await api.communications.whatsappReportStatus(businessId)
        if (cancelled) return
        setConfigured(s.whatsappConfigured)
        setConnected(Boolean(s.whatsappConnected))
        setTemplateApproved(Boolean(s.ownerTemplateApproved))
        setConfiguredReason(s.whatsappReason ?? null)
        setDeliveredVia(s.deliveredVia)
        if (s.ownerPhone) setOwnerPhone(s.ownerPhone)
      } catch {
        if (!cancelled) setConfigured(false)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [businessId])

  function validPhone(v: string) {
    const d = v.replace(/\D/g, "")
    return (
      d.length === 10 ||
      (d.length === 11 && (d.startsWith("0") || d.startsWith("1"))) ||
      (d.length === 12 && d.startsWith("91"))
    )
  }

  async function handlePreview() {
    setBusy("preview")
    setPreview(null)
    try {
      const res = await api.communications.whatsappReport({ businessId, frequency: period, test: true })
      setPreview(res.report ?? null)
      setDeliveredVia(res.deliveredVia ?? "preview")
      setConfigured(res.whatsappConfigured ?? null)
    } catch (err: any) {
      toast.error(err.message || "Could not build the report")
    } finally {
      setBusy(null)
    }
  }

  async function handleSend() {
    if (!validPhone(ownerPhone)) {
      toast.error("Enter a valid WhatsApp number with country code.")
      return
    }
    if (!ownerConsent) {
      toast.error("Confirm the number is yours and that you agree to receive the report.")
      return
    }
    setBusy("send")
    try {
      const res = await api.communications.whatsappReport({
        businessId,
        frequency: period,
        test: true,
        ownerPhone: ownerPhone.trim(),
        ownerConsent: true,
      })
      setPreview(res.report ?? null)
      setDeliveredVia(res.deliveredVia ?? null)
      setConfigured(res.whatsappConfigured ?? null)
      if (res.deliveredVia === "whatsapp") toast.success("Report sent to your WhatsApp.")
      else toast.error(res.message || "Preview only - WhatsApp delivery did not run.")
    } catch (err: any) {
      toast.error(err.message || "Could not send the report")
    } finally {
      setBusy(null)
    }
  }

  async function handleEmail() {
    setBusy("email")
    try {
      const res = await api.v2.tasks.digest(businessId, period === "weekly" ? 7 : 30)
      toast.success(`Emailed "${res.subject}" to your account address.`)
    } catch (err: any) {
      toast.error(err.message || "Could not send the email digest")
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <WhatsAppIcon className="size-5 text-[#25D366]" />
          <CardTitle>Owner report by WhatsApp</CardTitle>
        </div>
        <CardDescription>
          A performance summary for you, the owner: feedback volume, rating change, review
          velocity, top praise/issues and follow-ups. It is never sent to customers.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading report settings…
          </div>
        ) : (
          <>
            <ul className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <li className="flex items-center gap-2">
                {connected ? (
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className={connected ? "text-foreground" : "text-muted-foreground"}>
                  Business WhatsApp number connected
                </span>
              </li>
              <li className="flex items-center gap-2">
                {templateApproved ? (
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className={templateApproved ? "text-foreground" : "text-muted-foreground"}>
                  Owner report template approved by Meta
                </span>
              </li>
            </ul>

            {configured === false && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>
                  {configuredReason ||
                    "Connect a WhatsApp number and get an Owner report template approved to send by WhatsApp."}{" "}
                  <Link href="/dashboard/whatsapp" className="underline underline-offset-2">
                    Open WhatsApp automation
                  </Link>
                </p>
              </div>
            )}
            {configured === true && (
              <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="size-4 shrink-0" /> Ready to send by WhatsApp.
              </p>
            )}

            <fieldset>
              <legend className="text-sm font-medium">Report period</legend>
              <div className="mt-1.5 flex gap-5">
                {(["weekly", "monthly"] as const).map((p) => (
                  <label key={p} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="report-period"
                      value={p}
                      checked={period === p}
                      onChange={() => setPeriod(p)}
                      className="size-4 text-primary focus:ring-primary"
                    />
                    {p === "weekly" ? "Last 7 days" : "Last 30 days"}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor="wa-owner-phone" className="text-sm font-medium">
                Your WhatsApp number
              </label>
              <Input
                id="wa-owner-phone"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder={phonePlaceholder(currentBusiness?.country)}
                inputMode="tel"
                autoComplete="tel"
              />
              <p className="text-[11px] text-muted-foreground">
                Used only to send this report to you. Reply STOP to opt out.
              </p>
            </div>

            <label className="flex items-start gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={ownerConsent}
                onChange={(e) => setOwnerConsent(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-gray-300 text-primary focus:ring-primary"
              />
              I confirm this WhatsApp number is mine and I agree to receive reputation reports
              from this business.
            </label>

            <div className="flex flex-wrap gap-2">
              <Button onClick={handlePreview} disabled={busy !== null} size="sm" variant="outline">
                {busy === "preview" ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />}
                Preview report
              </Button>
              <Button onClick={handleSend} disabled={busy !== null} size="sm">
                {busy === "send" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                Send to my WhatsApp
              </Button>
              <Button onClick={handleEmail} disabled={busy !== null} size="sm" variant="ghost">
                {busy === "email" ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
                Email it to me
              </Button>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Automatic weekly/monthly delivery is not available yet - nothing is sent on a
              schedule. Meta bills your business for delivered template messages (your own
              payment method in Meta Billing); BEYONDVYU adds no markup.
            </p>

            {preview && (
              <div className="rounded-lg border bg-muted/40 p-3">
                <p className="text-xs font-semibold text-foreground">
                  {deliveredVia === "whatsapp" ? "Delivered to WhatsApp:" : "Preview (not sent):"}
                </p>
                <pre className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                  {preview}
                </pre>
              </div>
            )}
          </>
        )}

        <Link
          href="/dashboard/whatsapp"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary underline"
        >
          Manage WhatsApp connection and templates <ExternalLink className="size-3" />
        </Link>
      </CardContent>
    </Card>
  )
}
