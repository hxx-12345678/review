"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import QRCode from "qrcode"
import { Download, Copy, Link2, QrCode as QrIcon, Smartphone, Loader2, Send, Mail, Nfc, ArrowRight, CheckCircle2, AlertTriangle, MessageCircle } from "lucide-react"
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { api } from "@/lib/api"
import { ownPhoneReviewText, smsComposeHref } from "@/lib/own-phone-text"

type WaTemplate = {
  id: string
  name: string
  language: string
  category: string
  status: string
  useCase: string | null
  bodyText: string | null
  parameterCount: number
  headerParameterCount: number
}

type WaOverview = {
  connection: {
    displayPhoneNumber: string | null
    verifiedName: string | null
    status: string
    lastError?: string | null
  } | null
  templates: WaTemplate[]
  readiness: { connected: boolean; numberRegistered: boolean; approvedTemplate: boolean }
  platform?: { configured?: boolean }
}

type WaSendResult = { ok: boolean; status?: string; messageId?: string; error?: string }

/** Templates whose positional variables we can fill from real data. */
function isReviewTemplate(template: WaTemplate | undefined | null): boolean {
  if (!template) return false
  return (
    (template.useCase === "REVIEW_REQUEST" || template.useCase === "FEEDBACK") &&
    template.parameterCount <= 3 &&
    template.headerParameterCount === 0
  )
}

function fillTemplateBody(body: string | null, values: string[]): string {
  if (!body) return ""
  return body.replace(/\{\{\s*(\d+)\s*\}\}/g, (_m, index) => values[Number(index) - 1] ?? `{{${index}}}`)
}

export function QrGenerator({ slug, businessName, businessId }: { slug: string; businessName: string; businessId?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [origin, setOrigin] = useState("")
  const [pngDataUrl, setPngDataUrl] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  // Custom text triggers for multi-channel collection
  const [smsPhone, setSmsPhone] = useState("")
  const [contactConsent, setContactConsent] = useState(false)
  const [waPhone, setWaPhone] = useState("")
  const [emailAddr, setEmailAddr] = useState("")
  const [sendingSms, setSendingSms] = useState(false)
  const [sendingEmail, setSendingEmail] = useState(false)
  // Server-reported texting readiness: which provider handles this country,
  // whether US/CA carrier registration is done, and how many numbers opted out.
  const [smsReady, setSmsReady] = useState<{
    country: string
    provider: "dlt" | "twilio"
    providerConfigured: boolean
    requiresA2p: boolean
    a2pApproved: boolean
    a2pStatus: string
    optedOutCount: number
  } | null>(null)
  const [smsBlocked, setSmsBlocked] = useState<string>("")

  // WhatsApp Business (WABA) sending. This is the tracked path: the message is
  // sent from the business's own number through Meta, consent is enforced
  // server-side, and delivery only appears after Meta's webhook reports it.
  const [waOverview, setWaOverview] = useState<WaOverview | null>(null)
  const [waLoading, setWaLoading] = useState(false)
  const [waLoadError, setWaLoadError] = useState<string | null>(null)
  const [waTemplateId, setWaTemplateId] = useState("")
  const [waName, setWaName] = useState("")
  const [waVars, setWaVars] = useState<string[]>([])
  const [waHeaderVars, setWaHeaderVars] = useState<string[]>([])
  const [waSending, setWaSending] = useState(false)
  const [waResult, setWaResult] = useState<WaSendResult | null>(null)

  // Sub-QR attribution (Table or Waiter/Staff tracking)
  const [attributionType, setAttributionType] = useState<"general" | "table" | "staff">("general")
  const [attributionValue, setAttributionValue] = useState("")

  // Physical/digital placement. This is what the digest reports, separately
  // from the table/staff attribution above.
  const [touchpoint, setTouchpoint] = useState<
    "general" | "table" | "bill" | "packaging" | "reception" | "takeaway"
  >("general")

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const params = new URLSearchParams()
  if (touchpoint !== "general") params.set("touchpoint", touchpoint)
  if (attributionType === "table" && attributionValue.trim()) {
    params.set("table", attributionValue.trim())
  }
  if (attributionType === "staff" && attributionValue.trim()) {
    params.set("staff", attributionValue.trim())
  }
  const paramString = params.toString() ? `?${params.toString()}` : ""

  const reviewUrl = origin ? `${origin}/r/${slug}${paramString}` : `/r/${slug}${paramString}`

  useEffect(() => {
    if (!businessId) return
    let cancelled = false
    setWaLoading(true)
    api.v2.whatsapp
      .overview(businessId)
      .then((data: any) => {
        if (cancelled) return
        setWaOverview(data as WaOverview)
        setWaLoadError(null)
      })
      .catch((err: any) => {
        if (cancelled) return
        setWaLoadError(err?.message || "Could not load WhatsApp status")
      })
      .finally(() => {
        if (!cancelled) setWaLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [businessId])

  useEffect(() => {
    const template = waOverview?.templates.find((t) => t.id === waTemplateId)
    setWaVars(Array.from({ length: template?.parameterCount ?? 0 }, () => ""))
    setWaHeaderVars(Array.from({ length: template?.headerParameterCount ?? 0 }, () => ""))
    setWaResult(null)
  }, [waTemplateId, waOverview])

  function channelUrl(channel: "whatsapp" | "sms" | "email") {
    const channelParams = new URLSearchParams(params)
    channelParams.set("touchpoint", channel)
    const query = channelParams.toString()
    return origin ? `${origin}/r/${slug}?${query}` : `/r/${slug}?${query}`
  }

  const approvedWaTemplates = (waOverview?.templates || [])
    .filter((template) => template.status === "APPROVED")
    .sort((a, b) => {
      const rank = (t: WaTemplate) => (t.useCase === "REVIEW_REQUEST" ? 0 : t.useCase === "FEEDBACK" ? 1 : 2)
      return rank(a) - rank(b) || a.name.localeCompare(b.name)
    })
  const waConnected = Boolean(
    waOverview?.readiness?.connected && waOverview?.readiness?.numberRegistered,
  )
  const selectedWaTemplate = approvedWaTemplates.find((t) => t.id === waTemplateId)
  const waAutoVars = isReviewTemplate(selectedWaTemplate)
    ? [waName.trim() || "there", businessName, channelUrl("whatsapp")].slice(
        0,
        selectedWaTemplate?.parameterCount ?? 0,
      )
    : waVars
  const waPreviewBody = selectedWaTemplate
    ? fillTemplateBody(selectedWaTemplate.bodyText, waAutoVars)
    : ""

  useEffect(() => {
    if (canvasRef.current && origin) {
      QRCode.toCanvas(canvasRef.current, reviewUrl, {
        width: 240,
        margin: 2,
        color: { dark: "#1c3a35", light: "#ffffff" },
        errorCorrectionLevel: "H",
      }).catch(() => {})
    }
  }, [reviewUrl, origin])

  async function handleGenerate() {
    if (!businessId) return
    setGenerating(true)
    try {
      const res = await api.qr.generate(businessId, {
        touchpoint: touchpoint !== "general" ? touchpoint : undefined,
        table:
          attributionType === "table" && attributionValue.trim()
            ? attributionValue.trim()
            : undefined,
        staff:
          attributionType === "staff" && attributionValue.trim()
            ? attributionValue.trim()
            : undefined,
      })
      setPngDataUrl(res.pngDataUrl)
      toast.success("QR code saved to your account")
    } catch {
      toast.error("Failed to save QR code")
    } finally {
      setGenerating(false)
    }
  }

  function download() {
    const canvas = canvasRef.current
    if (!canvas) return
    const link = document.createElement("a")
    link.download = `${slug}-review-qr.png`
    link.href = canvas.toDataURL("image/png")
    link.click()
    toast.success("QR code downloaded")
  }

  function copyLink() {
    try {
      const p = navigator.clipboard?.writeText(reviewUrl)
      if (p && typeof p.catch === "function") {
        p.then(() => toast.success("Review link copied")).catch(() => toast.error("Copy failed — long-press the link to copy manually"))
        return
      }
      toast.success("Review link copied")
    } catch {
      toast.error("Copy failed — long-press the link to copy manually")
    }
  }

  // Multi-channel trigger functions (SMS, WA, Email, NFC)
  useEffect(() => {
    if (!businessId) return
    let cancelled = false
    api.communications
      .smsReadiness(businessId)
      .then((r) => {
        if (!cancelled) setSmsReady(r)
      })
      // A readiness probe must never block the QR the owner came here for.
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [businessId])

  async function triggerSmsLink() {
    if (!smsPhone.trim()) {
      toast.error("Please enter a valid phone number")
      return
    }
    if (!businessId) {
      toast.error("Business not found")
      return
    }
    if (!contactConsent) {
      toast.error("Confirm the customer agreed to be contacted first")
      return
    }
    setSendingSms(true)
    setSmsBlocked("")
    try {
      const res = await api.communications.sendSms({
        businessId,
        // Keep a leading "+" so international numbers (UK, Canada, Australia, UAE…) parse correctly.
        toPhone: smsPhone.trim().startsWith("+") ? `+${smsPhone.replace(/\D/g, "")}` : smsPhone.replace(/\D/g, ""),
        consentConfirmed: true,
      })
      if (res.warning) {
        // Sent, but the carrier may filter it. Say so instead of claiming success.
        toast.warning("Request sent — but carrier registration is incomplete", {
          description: res.warning,
          duration: 12000,
        })
      } else {
        toast.success(`Review request SMS sent to ${smsPhone}`)
      }
      setSmsPhone("")
    } catch (err: any) {
      if (err?.code === "RECIPIENT_OPTED_OUT") {
        // A STOP reply is permanent until they text START. Show it in the card,
        // not a toast that disappears, and point at a channel that still works.
        setSmsBlocked(err.message || "This number replied STOP and has opted out of texts.")
      } else if (err?.code === "REVIEW_REQUEST_COOLDOWN") {
        setSmsBlocked(err.message || "You already texted this customer recently.")
      } else {
        toast.error(err?.message || "Failed to send SMS")
      }
    } finally {
      setSendingSms(false)
    }
  }

  async function sendWhatsAppTemplate() {
    if (!businessId) {
      toast.error("Business not found")
      return
    }
    if (!waConnected) {
      toast.error("Connect a WhatsApp Business number first")
      return
    }
    if (!selectedWaTemplate) {
      toast.error("Choose an approved template")
      return
    }
    if (!waPhone.trim()) {
      toast.error("Enter the customer's WhatsApp number")
      return
    }
    if (!contactConsent) {
      toast.error("Confirm the customer agreed to receive WhatsApp messages first")
      return
    }
    if (waAutoVars.some((value) => !value.trim())) {
      toast.error("Fill in every template variable before sending")
      return
    }
    if (waHeaderVars.some((value) => !value.trim())) {
      toast.error("Fill in the template header variable before sending")
      return
    }

    setWaSending(true)
    setWaResult(null)
    try {
      const res = await api.v2.whatsapp.send({
        businessId,
        phone: waPhone.trim(),
        name: waName.trim() || undefined,
        consentConfirmed: true,
        consentSource: "qr_page",
        consentNote: "Owner confirmed the customer agreed to a review request",
        templateId: selectedWaTemplate.id,
        variables: waAutoVars,
        headerVariables: waHeaderVars,
      })
      const message = (res as any)?.message
      setWaResult({
        ok: true,
        status: message?.status || "SENT",
        messageId: message?.metaMessageId || undefined,
      })
      toast.success("Accepted by Meta — delivery shows after the webhook confirms it")
      setWaPhone("")
    } catch (err: any) {
      setWaResult({ ok: false, error: err.message || "Failed to send WhatsApp message" })
      toast.error(err.message || "Failed to send WhatsApp message")
    } finally {
      setWaSending(false)
    }
  }

  function openWhatsAppFallback() {
    if (!waPhone.trim()) {
      toast.error("Please enter a phone number")
      return
    }
    // Fallback only: this opens WhatsApp from whatever number is signed in on
    // this device. Nothing is sent from the business WABA, consent is not
    // recorded, and there is no delivery tracking.
    const cleanedPhone = waPhone.replace(/\D/g, "")
    const whatsappUrl = channelUrl("whatsapp")
    const text = encodeURIComponent(`Hi! We would love to hear your feedback on your recent visit to ${businessName}. Please take 1 minute to share it here: ${whatsappUrl}`)
    window.open(`https://wa.me/${cleanedPhone}?text=${text}`, "_blank", "noopener,noreferrer")
    toast.info("Opened WhatsApp on this device — this chat is not logged or tracked by BEYONDVYU")
  }

  async function triggerEmailLink() {
    if (!emailAddr.trim() || !emailAddr.includes("@")) {
      toast.error("Please enter a valid email address")
      return
    }
    if (!businessId) {
      toast.error("Business not found")
      return
    }
    if (!contactConsent) {
      toast.error("Confirm the customer agreed to be contacted first")
      return
    }
    setSendingEmail(true)
    try {
      await api.communications.sendEmail({
        businessId,
        toEmail: emailAddr,
        consentConfirmed: true,
      })
      toast.success(`Review request email sent to ${emailAddr}`)
      setEmailAddr("")
    } catch (err: any) {
      toast.error(err.message || "Failed to send email")
    } finally {
      setSendingEmail(false)
    }
  }

  function programNfcInstructions() {
    toast.info("Program this link into any NTAG213 NFC chip using standard mobile apps like NFC Tools.", {
      description: reviewUrl,
      duration: 10000,
    })
  }

  return (
    <div className="grid gap-6 p-4 sm:p-8 lg:grid-cols-2">
      {/* QR & NFC card */}
      <Card className="flex flex-col items-center justify-between p-5 text-center sm:p-6">
        <div className="w-full text-center">
          <h2 className="font-semibold text-lg text-foreground">In-Store QR & NFC</h2>
          <p className="text-sm text-muted-foreground">For table stands, checkouts, staff badges, or programmable NFC tags</p>

          {/* Touchpoint placement — drives the digest's per-touchpoint funnel */}
          <div className="mt-4 flex flex-col gap-2 rounded-xl bg-muted/40 p-3 text-left border">
            <span className="text-xs font-semibold text-foreground">Where will this QR live?</span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "general", label: "General" },
                { id: "table", label: "Table stand" },
                { id: "bill", label: "Bill / checkout" },
                { id: "packaging", label: "Packaging" },
                { id: "reception", label: "Reception" },
                { id: "takeaway", label: "Takeaway" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTouchpoint(opt.id as any)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-all ${
                    touchpoint === opt.id
                      ? "border-primary bg-primary text-primary-foreground font-semibold shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-muted-foreground">
              We report feedback and Google-post taps per touchpoint, so you can see which placement works.
            </span>
          </div>

          {/* Quick Staff / Table Attribution Selector */}
          <div className="mt-4 flex flex-col gap-2 rounded-xl bg-muted/40 p-3 text-left border">
            <span className="text-xs font-semibold text-foreground">Target Attribution:</span>
            <div className="flex gap-2">
              {[
                { id: "general", label: "General" },
                { id: "table", label: "Table Specific" },
                { id: "staff", label: "Staff / Waiter" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setAttributionType(opt.id as any)
                    if (opt.id === "general") setAttributionValue("")
                  }}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition-all ${
                    attributionType === opt.id
                      ? "border-primary bg-primary text-primary-foreground font-semibold shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {attributionType !== "general" && (
              <div className="mt-1 flex gap-2">
                <Input
                  placeholder={attributionType === "table" ? "e.g. Table 4, Booth A" : "e.g. Rahul, Sarah"}
                  value={attributionValue}
                  onChange={(e) => setAttributionValue(e.target.value)}
                  maxLength={attributionType === "table" ? 40 : 80}
                  className="h-8 text-xs bg-card"
                />
              </div>
            )}
            <span className="text-[10px] text-muted-foreground truncate">
              Preview URL: <span className="font-mono text-foreground font-medium">{reviewUrl}</span>
            </span>
          </div>
        </div>
        <div className="my-5 rounded-2xl border border-border bg-white p-4">
          <canvas ref={canvasRef} aria-label={`QR code for ${businessName} reviews`} />
        </div>
        <div className="mt-5 flex w-full flex-col gap-2 sm:mt-auto">
          <div className="flex gap-2">
            <Button className="flex-1" onClick={download}>
              <Download className="size-4" />
              <span className="hidden sm:inline">Download PNG</span>
              <span className="sm:hidden">Download</span>
            </Button>
            <Button variant="outline" className="flex-1" onClick={copyLink}>
              <Copy className="size-4" />
              Copy link
            </Button>
          </div>
          <Button variant="secondary" onClick={handleGenerate} disabled={generating} className="flex w-full items-center justify-center gap-2">
            {generating ? <Loader2 className="size-4 animate-spin" /> : <QrIcon className="size-4" />}
            {generating ? "Saving…" : "Save QR code to account"}
          </Button>
          <Button variant="ghost" className="flex w-full items-center justify-center gap-2" onClick={programNfcInstructions}>
            <Nfc className="size-4 text-emerald-600" />
            NFC Write Instructions
          </Button>
        </div>
      </Card>

      {/* Multi-channel Customer Triggers */}
      <div className="space-y-6">
        <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-primary"
            checked={contactConsent}
            onChange={(e) => setContactConsent(e.target.checked)}
          />
          <span className="text-muted-foreground">
            <span className="font-medium text-foreground">This customer agreed to hear from us.</span>{" "}
            Texts and emails are only for customers who gave you their number or email and agreed to be contacted.
            Texts to the US, Canada, UK and other countries outside India include &ldquo;Reply STOP to opt out&rdquo;, and each customer gets at most one request every 30 days.
            WhatsApp messages are sent only with consent, use an approved template, and are blocked for anyone who opted out.
          </span>
        </label>
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="size-5 text-indigo-500" />
            <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Send SMS review request</h2>
          </div>

          {smsReady && smsReady.provider === "twilio" && !smsReady.providerConfigured && (
            <div className="rounded-xl border border-red-300/70 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              <div className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div>
                  <span className="font-medium">Texting to {smsReady.country} isn&apos;t switched on yet.</span> No
                  SMS sender is set up for your region, so sends will fail. Use the QR code or email instead, or ask
                  us to enable texting for your account.
                </div>
              </div>
            </div>
          )}

          {smsReady && smsReady.requiresA2p && !smsReady.a2pApproved && smsReady.providerConfigured && (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div>
                  <span className="font-medium">US/Canada carrier registration is {smsReady.a2pApproved ? "approved" : smsReady.a2pStatus}.</span>{" "}
                  Carriers require an A2P 10DLC Brand + Campaign before 10-digit numbers can reliably reach US
                  phones. Messages still go out, but they may be filtered or billed extra carrier fees. QR, email and
                  WhatsApp are unaffected.
                </div>
              </div>
            </div>
          )}

          {smsReady && smsReady.provider === "twilio" && smsReady.a2pApproved && (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-3.5" />
              A2P 10DLC registered — messages to US/Canada numbers are sent on a verified sender.
            </p>
          )}

          {smsBlocked && (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-1">
                  <p>{smsBlocked}</p>
                  <p className="text-amber-800 dark:text-amber-300">
                    They must reply START before we can text them again. Meanwhile, show them the QR code or send the
                    request by email.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="sms-phone">Customer Phone (with country code)</Label>
            <div className="flex gap-2">
              <Input
                id="sms-phone"
                placeholder="+1 512 555 0199"
                value={smsPhone}
                onChange={(e) => setSmsPhone(e.target.value)}
              />
              <Button onClick={triggerSmsLink} disabled={sendingSms} size="icon" className="shrink-0">
                {sendingSms ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              STOP replies are honoured automatically — anyone who replies STOP is never texted again until they reply
              START.
              {smsReady && smsReady.optedOutCount > 0
                ? ` ${smsReady.optedOutCount} number${smsReady.optedOutCount === 1 ? "" : "s"} currently opted out.`
                : ""}
            </p>
          </div>

          {/* Works today with no keys: the owner texts from their own phone, so
              iPhone guests get an iMessage from a number they recognise. */}
          <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground space-y-2">
            <p>
              <span className="font-medium text-foreground">On your phone?</span> Text the guest yourself. It opens your
              Messages app with the request written, arrives as an iMessage on iPhones, and needs no setup or carrier
              registration.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              render={<a href={smsComposeHref(smsPhone, ownPhoneReviewText({ businessName, reviewUrl: channelUrl("sms") }))} />}
              nativeButton={false}
            >
              <MessageCircle className="size-3.5" />
              Text from my phone
            </Button>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <WhatsAppIcon className="size-5 text-[#25D366]" />
              <div>
                <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">WhatsApp review request</h2>
                <p className="text-xs text-muted-foreground">Sent from your own WhatsApp Business number</p>
              </div>
            </div>
            <Link
              href="/dashboard/whatsapp"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              WhatsApp hub
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {waLoading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              Checking your WhatsApp connection…
            </div>
          )}

          {!waLoading && !waConnected && (
            <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-1.5">
                  <p className="font-medium">
                    {waLoadError ? "Could not check your WhatsApp status" : "No WhatsApp Business number connected"}
                  </p>
                  <p>
                    {waLoadError ||
                      "Connect your own WhatsApp Business Account and get a review-request template approved to send tracked review requests. Meta bills message fees directly to you."}
                  </p>
                  <Link href="/dashboard/whatsapp" className="inline-flex items-center gap-1 font-semibold text-amber-900 underline dark:text-amber-100">
                    {waLoadError ? "Open WhatsApp hub" : "Connect WhatsApp"}
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {waConnected && (
            <>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <p className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="size-4" />
                  Sending from {waOverview?.connection?.displayPhoneNumber || waOverview?.connection?.verifiedName || "your connected number"}
                </p>
                <p className="mt-1">
                  Consent is checked before every send. Meta charges message fees directly to your account — BEYONDVYU never marks them up.
                </p>
              </div>

              {approvedWaTemplates.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No approved templates yet.{" "}
                  <Link href="/dashboard/whatsapp?tab=templates" className="font-medium text-primary hover:underline">
                    Sync your Meta templates
                  </Link>{" "}
                  — you need one APPROVED Utility template before a review request can be sent outside the 24-hour service window.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="wa-template">Approved template</Label>
                    <select
                      id="wa-template"
                      value={waTemplateId}
                      onChange={(e) => setWaTemplateId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                    >
                      <option value="">Choose a template</option>
                      {approvedWaTemplates.map((template) => (
                        <option key={template.id} value={template.id}>
                          {template.name} · {template.category}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-muted-foreground">
                      Only templates Meta has approved are listed. Review-request templates are filled with the customer name, business name, and your tracked review link.
                    </p>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Customer name (optional)"
                      value={waName}
                      maxLength={100}
                      onChange={(e) => setWaName(e.target.value)}
                    />
                    <Input
                      id="wa-phone"
                      placeholder="WhatsApp number, with country code"
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                    />
                  </div>

                  {waHeaderVars.map((value, index) => (
                    <Input
                      key={`wa-header-${index}`}
                      placeholder={`Header text {{${index + 1}}}`}
                      value={value}
                      maxLength={300}
                      onChange={(e) =>
                        setWaHeaderVars((current) => current.map((v, i) => (i === index ? e.target.value : v)))
                      }
                    />
                  ))}

                  {selectedWaTemplate && !isReviewTemplate(selectedWaTemplate) &&
                    waAutoVars.map((value, index) => (
                      <Input
                        key={`wa-var-${index}`}
                        placeholder={`Variable {{${index + 1}}}`}
                        value={value}
                        maxLength={1000}
                        onChange={(e) =>
                          setWaVars((current) => current.map((v, i) => (i === index ? e.target.value : v)))
                        }
                      />
                    ))}

                  {waPreviewBody && (
                    <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                      <p className="font-medium text-foreground">Message preview</p>
                      <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{waPreviewBody}</p>
                    </div>
                  )}

                  {waResult && (
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        waResult.ok
                          ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
                          : "border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
                      }`}
                    >
                      {waResult.ok ? (
                        <>
                          <p className="font-medium">
                            Accepted by Meta{waResult.status ? ` — status ${waResult.status}` : ""}.
                          </p>
                          <p className="mt-1">
                            Delivery and read status appear only after Meta&apos;s webhook reports DELIVERED or READ. An accepted request is not proof of delivery.
                          </p>
                          {waResult.messageId && (
                            <p className="mt-1 break-all font-mono text-[10px] opacity-80">Message id: {waResult.messageId}</p>
                          )}
                        </>
                      ) : (
                        <p>{waResult.error}</p>
                      )}
                    </div>
                  )}

                  <Button
                    onClick={sendWhatsAppTemplate}
                    disabled={waSending || !selectedWaTemplate}
                    className="w-full"
                  >
                    {waSending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    {waSending ? "Sending…" : "Send WhatsApp template"}
                  </Button>
                </div>
              )}
            </>
          )}

          <details className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <summary className="cursor-pointer font-medium text-foreground">
              No WhatsApp API access? Open a WhatsApp chat instead
            </summary>
            <p className="mt-2 text-muted-foreground">
              This opens WhatsApp on this device with a pre-filled message. It uses whatever number is signed in here, not
              your business WABA. Consent is not recorded, the message is not logged in WhatsApp automation, and no delivery
              status is available.
            </p>
            <Button onClick={openWhatsAppFallback} variant="outline" size="sm" className="mt-2">
              Open WhatsApp chat
            </Button>
          </details>

          <Link
            href="/dashboard/whatsapp?tab=automations"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Automate review requests after every visit
            <ArrowRight className="size-3.5" />
          </Link>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Mail className="size-5 text-amber-500" />
            <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Send Email review request</h2>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email-addr">Customer Email address</Label>
            <div className="flex gap-2">
              <Input
                id="email-addr"
                type="email"
                placeholder="customer@example.com"
                value={emailAddr}
                onChange={(e) => setEmailAddr(e.target.value)}
              />
              <Button onClick={triggerEmailLink} disabled={sendingEmail} size="icon" className="shrink-0">
                {sendingEmail ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
