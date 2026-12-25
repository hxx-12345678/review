"use client"

import { useState } from "react"
import { Send, Smartphone, Mail, Loader2, Check, MessageCircle } from "lucide-react"
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon"
import { api } from "@/lib/api"
import { useBusiness } from "@/lib/business-context"
import { phonePlaceholder, samplePersonName } from "@/lib/locale-examples"
import { ownPhoneReviewText, smsComposeHref } from "@/lib/own-phone-text"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"

interface Props {
  businessId: string
  businessName: string
}

type Channel = "sms" | "whatsapp" | "email"

const channelMeta: Record<Channel, { label: string; icon: any }> = {
  sms: { label: "Text", icon: Smartphone },
  whatsapp: { label: "WhatsApp", icon: WhatsAppIcon },
  email: { label: "Email", icon: Mail },
}

/**
 * One review request, on one channel, to one customer who agreed to be
 * contacted. Asking the same person by text, WhatsApp and email (at once
 * or in a sequence) is what gets numbers reported as spam, so this screen
 * no longer offers it.
 */
export function MultiPlatformSender({ businessId, businessName }: Props) {
  const { currentBusiness } = useBusiness()
  const country = currentBusiness?.country
  const [channel, setChannel] = useState<Channel>("sms")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [email, setEmail] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customMessage, setCustomMessage] = useState("")
  const [consent, setConsent] = useState(false)
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState("")

  const needsPhone = channel !== "email"
  const contact = needsPhone ? phoneNumber.trim() : email.trim()

  function reviewUrl() {
    const origin = typeof window !== "undefined" ? window.location.origin : ""
    return `${origin}/r/${currentBusiness?.slug || ""}?touchpoint=sms`
  }

  async function send() {
    setNotice("")
    if (!contact) {
      toast.error(needsPhone ? "Add the customer's phone number" : "Add the customer's email")
      return
    }
    if (!consent) {
      toast.error("Confirm the customer agreed to be contacted first")
      return
    }
    setSending(true)
    try {
      const res = await api.v2.multiPlatform.send({
        businessId,
        channels: [channel],
        phoneNumber: needsPhone ? contact : undefined,
        email: needsPhone ? undefined : contact,
        customerName: customerName.trim() || undefined,
        customMessage: customMessage.trim() || undefined,
        consentConfirmed: true,
      })
      const r = res.results?.[channel]
      if (r?.success) {
        if (r.warning) toast.warning("Sent, but carrier registration is incomplete", { description: r.warning, duration: 12000 })
        else toast.success(`Review request sent by ${channelMeta[channel].label.toLowerCase()}`)
        setPhoneNumber("")
        setEmail("")
        setCustomerName("")
        setConsent(false)
      } else {
        // Cooldown, STOP and "texting not switched on" are explained, not hidden.
        setNotice(r?.error || "The request was not sent.")
      }
    } catch (err: any) {
      setNotice(err?.message || "Failed to send review request")
    } finally {
      setSending(false)
    }
  }

  const ownPhoneHref = smsComposeHref(
    phoneNumber,
    ownPhoneReviewText({ businessName, reviewUrl: reviewUrl(), customerName }),
  )

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">Send by</p>
          <div className="flex gap-2" role="radiogroup" aria-label="Channel">
            {(Object.keys(channelMeta) as Channel[]).map((key) => {
              const meta = channelMeta[key]
              const active = channel === key
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setChannel(key)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-border text-muted-foreground hover:border-muted-foreground/40"
                  }`}
                >
                  <meta.icon className="size-4" />
                  {meta.label}
                  {active && <Check className="size-3" />}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            One request per customer. We never send follow-ups, so your number stays out of spam filters.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {needsPhone ? (
            <div>
              <label htmlFor="mp-phone" className="text-xs text-muted-foreground mb-1 block">Phone number</label>
              <Input id="mp-phone" type="tel" inputMode="tel" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder={phonePlaceholder(country, true)} />
            </div>
          ) : (
            <div>
              <label htmlFor="mp-email" className="text-xs text-muted-foreground mb-1 block">Email</label>
              <Input id="mp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="customer@example.com" />
            </div>
          )}
          <div>
            <label htmlFor="mp-name" className="text-xs text-muted-foreground mb-1 block">Customer first name (optional)</label>
            <Input id="mp-name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={samplePersonName(country)} />
          </div>
        </div>

        {channel !== "whatsapp" && (
          <div>
            <label htmlFor="mp-msg" className="text-xs text-muted-foreground mb-1 block">
              Your own wording (optional, otherwise your saved template)
            </label>
            <Textarea
              id="mp-msg"
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder={`Thanks for visiting ${businessName}! Would you share how it went? {{review_url}}`}
              rows={2}
            />
          </div>
        )}

        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>This customer agreed to be contacted by {channelMeta[channel].label.toLowerCase()}.</span>
        </label>

        {notice && (
          <p className="rounded-lg border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            {notice}
          </p>
        )}

        <Button onClick={send} disabled={sending} className="w-full">
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Send review request
        </Button>

        {channel === "sms" && (
          <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground space-y-2">
            <p>
              <span className="font-medium text-foreground">On your phone?</span> Text it yourself instead. It opens your
              Messages app with the request written, arrives as an iMessage on iPhones, and needs no setup.
            </p>
            <Button variant="outline" size="sm" className="gap-1.5" render={<a href={ownPhoneHref} />} nativeButton={false}>
              <MessageCircle className="size-3.5" />
              Text from my phone
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
