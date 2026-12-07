"use client"

import { useMemo, useState, useEffect, useRef } from "react"
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Image as ImageIcon,
  Info,
  Link as LinkIcon,
  Phone,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  Users,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { api } from "@/lib/api"
import { WhatsAppPhonePreview } from "./whatsapp-phone-preview"

export interface Template {
  id: string
  metaTemplateId: string | null
  name: string
  language: string
  category: string
  status: string
  useCase: string | null
  headerText: string | null
  bodyText: string | null
  footerText: string | null
  parameterCount: number
  headerParameterCount: number
  components?: unknown
}

export interface Contact {
  id: string
  phone: string
  name: string | null
  consentStatus: string
  marketingOptIn: boolean
  marketingOptOut?: boolean
  tags?: string[]
  createdAt?: string
}

interface Props {
  businessId: string
  businessName: string
  businessSlug: string
  templates: Template[]
  contacts: Contact[]
  onSendSingle: (data: {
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
  }) => Promise<void>
  onSendBroadcast: (data: {
    templateId: string
    audience: "ALL_OPTED_IN" | "MARKETING_OPT_IN"
    tags: string[]
    scheduledAt: string
    variables: string[]
    headerVariables: string[]
  }) => Promise<{
    queued: number
    requestedRecipients: number
    capped: boolean
    warning: string | null
  }>
  initialTemplateId?: string
  initialContactId?: string
  onSwitchToTemplates: () => void
}

export function WhatsAppSendComposer({
  businessId,
  businessName,
  businessSlug,
  templates,
  contacts,
  initialTemplateId,
  initialContactId,
  onSendSingle,
  onSendBroadcast,
  onSwitchToTemplates,
}: Props) {
  // Mode: single 1-on-1 vs group broadcast
  const [mode, setMode] = useState<"SINGLE" | "BROADCAST">("SINGLE")

  // Selected contact or custom phone
  const optedInContacts = useMemo(
    () => contacts.filter((c) => c.consentStatus === "OPTED_IN"),
    [contacts],
  )
  const [selectedContactId, setSelectedContactId] = useState<string>(
    initialContactId || optedInContacts[0]?.id || "",
  )
  const [manualPhone, setManualPhone] = useState("")
  const [manualName, setManualName] = useState("")
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [marketingConsentConfirmed, setMarketingConsentConfirmed] = useState(false)

  // Sync initialContactId if prop changes
  useEffect(() => {
    if (initialContactId) {
      setSelectedContactId(initialContactId)
    }
  }, [initialContactId])

  // Template filter & selection
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<string>("ALL")

  // Available templates (filter out disabled/orphaned ones, show approved first, keep pending visible with clear indicator)
  const sortedTemplates = useMemo(() => {
    return templates
      .filter((t) => t.status !== "DISABLED" && t.status !== "REJECTED")
      .sort((a, b) => {
        if (a.status === "APPROVED" && b.status !== "APPROVED") return -1
        if (b.status === "APPROVED" && a.status !== "APPROVED") return 1
        return 0
      })
  }, [templates])

  const filteredTemplates = useMemo(() => {
    if (templateCategoryFilter === "ALL") return sortedTemplates
    return sortedTemplates.filter((t) => t.category === templateCategoryFilter)
  }, [sortedTemplates, templateCategoryFilter])

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplateId || sortedTemplates[0]?.id || "",
  )

  // Sync initialTemplateId if prop changes
  useEffect(() => {
    if (initialTemplateId) {
      setSelectedTemplateId(initialTemplateId)
    }
  }, [initialTemplateId])

  const currentTemplate = useMemo(() => {
    return templates.find((t) => t.id === selectedTemplateId) || sortedTemplates[0] || null
  }, [templates, selectedTemplateId, sortedTemplates])

  const broadcastAudience: "ALL_OPTED_IN" | "MARKETING_OPT_IN" =
    currentTemplate?.category === "MARKETING" ? "MARKETING_OPT_IN" : "ALL_OPTED_IN"

  const availableTags = useMemo(() => {
    const tags = new Set<string>()
    for (const contact of optedInContacts) {
      for (const tag of contact.tags || []) tags.add(tag)
    }
    return Array.from(tags).sort()
  }, [optedInContacts])

  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [estimate, setEstimate] = useState<{
    templateName: string
    category: string
    recipientCount: number
    willQueue: number
    capped: boolean
    capReason: "META_24H_LIMIT" | "BATCH_LIMIT" | null
    messagingLimitTier: string | null
    messagingLimit: number | null
    usedLast24h: number
    remainingLast24h: number | null
    batchLimit: number
    queueCapacity: number
    warning: string | null
    currency: string | null
    ratePerDeliveredMessage: number | null
    estimatedMaximum: number | null
    disclaimer: string
  } | null>(null)
  const [estimateLoading, setEstimateLoading] = useState(false)
  const [estimateError, setEstimateError] = useState("")

  const segmentContacts = useMemo(() => {
    return optedInContacts.filter((contact) => {
      if (broadcastAudience === "MARKETING_OPT_IN" && (!contact.marketingOptIn || contact.marketingOptOut)) {
        return false
      }
      if (selectedTags.length === 0) return true
      const tags = new Set(contact.tags || [])
      return selectedTags.every((tag) => tags.has(tag))
    })
  }, [optedInContacts, broadcastAudience, selectedTags])

  useEffect(() => {
    if (mode !== "BROADCAST" || !currentTemplate) {
      setEstimate(null)
      setEstimateError("")
      return
    }
    let cancelled = false
    setEstimateLoading(true)
    setEstimateError("")
    api.v2.whatsapp
      .estimateCampaign({
        businessId,
        templateId: currentTemplate.id,
        audience: broadcastAudience,
        tags: selectedTags,
      })
      .then((response) => {
        if (!cancelled) setEstimate(response.estimate as any)
      })
      .catch((err: any) => {
        if (!cancelled) {
          setEstimate(null)
          setEstimateError(err?.message || "Could not estimate this audience")
        }
      })
      .finally(() => {
        if (!cancelled) setEstimateLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [mode, businessId, currentTemplate?.id, broadcastAudience, selectedTags.join("|")])

  // Variables state
  const [bodyVars, setBodyVars] = useState<string[]>([])
  const [headerVars, setHeaderVars] = useState<string[]>([])
  const [sending, setSending] = useState(false)

  // Attachment & Media Header state (local file upload or hosted URL)
  const [mediaAttachmentMode, setMediaAttachmentMode] = useState<"LOCAL_FILE" | "HOSTED_URL" | "NONE">("LOCAL_FILE")
  const [localFile, setLocalFile] = useState<File | null>(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null)
  const [hostedMediaUrl, setHostedMediaUrl] = useState<string>("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  // One image per carousel card. Video cards are rejected by the server; the UI
  // also refuses them before upload.
  const [carouselFiles, setCarouselFiles] = useState<Array<File | null>>([])

  // Meta's template components are the only source of truth. Guessing a
  // document/image header from words like "bill" or "offer" caused the app to
  // attach media to text templates (and Meta rejected the send).
  const headerTypeFromComponents = useMemo((): "DOCUMENT" | "IMAGE" | "TEXT" | null => {
    if (!currentTemplate?.components) return null
    try {
      const comps = currentTemplate.components as any[]
      if (!Array.isArray(comps)) return null
      const header = comps.find((c: any) => String(c?.type || "").toUpperCase() === "HEADER")
      if (!header) return null
      const fmt = String(header.format || "").toUpperCase()
      if (fmt === "DOCUMENT") return "DOCUMENT"
      if (fmt === "IMAGE") return "IMAGE"
      if (fmt === "TEXT") return "TEXT"
    } catch { /* ignore malformed legacy JSON */ }
    return null
  }, [currentTemplate])

  const isDocumentTemplate = headerTypeFromComponents === "DOCUMENT"
  const isImageTemplate = headerTypeFromComponents === "IMAGE"
  const needsMediaAttachment = isDocumentTemplate || isImageTemplate

  const carouselTemplate = useMemo(() => {
    if (!currentTemplate?.components) return null
    try {
      const comps = currentTemplate.components as any[]
      if (!Array.isArray(comps)) return null
      const carousel = comps.find((c: any) => String(c?.type || "").toUpperCase() === "CAROUSEL")
      if (!carousel || !Array.isArray(carousel.cards)) return null
      const cards: Array<{
        headerFormat: "IMAGE" | "VIDEO"
        bodyText: string
        bodyVariableCount: number
      }> = carousel.cards.map((card: any) => {
        const cardComps = Array.isArray(card?.components) ? card.components : []
        const header = cardComps.find((c: any) => String(c?.type || "").toUpperCase() === "HEADER")
        const body = cardComps.find((c: any) => String(c?.type || "").toUpperCase() === "BODY")
        return {
          headerFormat: String(header?.format || "IMAGE").toUpperCase() as "IMAGE" | "VIDEO",
          bodyText: typeof body?.text === "string" ? body.text : "",
          bodyVariableCount: typeof body?.text === "string"
            ? [...body.text.matchAll(/\{\{\s*\d+\s*\}\}/g)].length
            : 0,
        }
      })
      return { cards }
    } catch {
      return null
    }
  }, [currentTemplate])

  const isCarouselTemplate = Boolean(carouselTemplate)
  const canBroadcast = !needsMediaAttachment && !isCarouselTemplate

  useEffect(() => {
    if (!canBroadcast && mode === "BROADCAST") setMode("SINGLE")
  }, [canBroadcast, mode])

  // Handle local file selection
  function handleFileSelect(file: File) {
    if (isDocumentTemplate && file.type !== "application/pdf") {
      toast.error("This template needs a PDF document.")
      return
    }
    if (isImageTemplate && !["image/jpeg", "image/png"].includes(file.type)) {
      toast.error("This template needs a JPG or PNG image.")
      return
    }
    const maxBytes = isImageTemplate ? 5 * 1024 * 1024 : 100 * 1024 * 1024
    if (file.size > maxBytes) {
      toast.error(isImageTemplate ? "Images must be 5 MB or smaller." : "PDFs must be 100 MB or smaller.")
      return
    }
    setLocalFile(file)
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    const url = URL.createObjectURL(file)
    setLocalPreviewUrl(url)
    toast.success(`Attached "${file.name}" (${(file.size / 1024).toFixed(1)} KB)`)
  }

  function handleFileDrop(e: React.DragEvent) {
    e.preventDefault()
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0])
    }
  }

  function handleRemoveFile() {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    setLocalFile(null)
    setLocalPreviewUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  function handleCarouselFileSelect(index: number, file: File) {
    const card = carouselTemplate?.cards[index]
    if (!card) return
    if (card.headerFormat === "VIDEO") {
      toast.error("Video carousel cards are not supported yet. Use an image carousel.")
      return
    }
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      toast.error(`Card ${index + 1} needs a JPG or PNG image.`)
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(`Card ${index + 1} must be 5 MB or smaller.`)
      return
    }
    setCarouselFiles((current) => {
      const next = [...current]
      next[index] = file
      return next
    })
  }

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    }
  }, [localPreviewUrl])

  // Start every variable blank. The old version silently filled "Special
  // Offer", a review URL, or a fake order ID into any template, which could
  // send false information to a real customer. Use "Autofill sample" only
  // when the values are clearly samples, then review every field.
  useEffect(() => {
    if (currentTemplate) {
      setBodyVars(Array.from({ length: currentTemplate.parameterCount || 0 }, () => ""))
      setHeaderVars(Array.from({ length: currentTemplate.headerParameterCount || 0 }, () => ""))
      setLocalFile(null)
      setLocalPreviewUrl(null)
      setHostedMediaUrl("")
      setMediaAttachmentMode("LOCAL_FILE")
      const components = Array.isArray(currentTemplate.components)
        ? (currentTemplate.components as any[])
        : []
      const carousel = components.find(
        (component: any) => String(component?.type || "").toUpperCase() === "CAROUSEL",
      )
      const cardCount = Array.isArray(carousel?.cards) ? carousel.cards.length : 0
      setCarouselFiles(Array.from({ length: cardCount }, () => null))
    }
  }, [currentTemplate?.id])

  // 1-Click Intelligent Domain-Aware Autofill
  function handleAutofillSample() {
    if (!currentTemplate) return
    const contactObj = optedInContacts.find((c) => c.id === selectedContactId)
    const recipientName = contactObj?.name || manualName || "Het"
    const tName = currentTemplate.name.toLowerCase()

    // Bracketed values are deliberately not realistic. They force the sender
    // to replace them instead of accidentally sending a fake order, bill, or
    // appointment to a real customer.
    let sampleVals: string[] = []
    if (tName.includes("prescription") || tName.includes("doctor") || tName.includes("clinic")) {
      sampleVals = [recipientName, "[Doctor Name]", businessName, "[Clinic Phone]"]
    } else if (tName.includes("bill") || tName.includes("restaurant") || tName.includes("dining")) {
      sampleVals = [businessName, recipientName, "[Table Number]", `https://beyondvyu.com/r/${businessSlug}`]
    } else if (tName.includes("invoice") || tName.includes("order") || tName.includes("retail")) {
      sampleVals = [recipientName, "[Order ID]", businessName, "[Tracking URL]"]
    } else if (tName.includes("salon") || tName.includes("hair") || tName.includes("spa")) {
      sampleVals = [recipientName, businessName, `https://beyondvyu.com/r/${businessSlug}`]
    } else if (tName.includes("fee") || tName.includes("tuition") || tName.includes("education")) {
      sampleVals = ["[Guardian Name]", "[Amount]", "[Student Name]", businessName]
    } else if (tName.includes("diwali") || tName.includes("wishes") || tName.includes("festival")) {
      sampleVals = [recipientName, businessName]
    } else {
      sampleVals = [recipientName, businessName, `https://beyondvyu.com/r/${businessSlug}`, "[Order ID]", "[Amount]"]
    }

    setBodyVars(Array.from({ length: currentTemplate.parameterCount || 0 }, (_, i) => sampleVals[i] || `[Value ${i + 1}]`))
    toast.info("Sample values inserted. Replace every [bracketed] value before sending.")
  }

  // Submit Handler
  async function handleSend() {
    if (!currentTemplate) {
      toast.error("Please choose a message template.")
      return
    }

    if (currentTemplate.status !== "APPROVED") {
      toast.error(
        `Template "${currentTemplate.name}" is currently ${currentTemplate.status.toLowerCase()} at Meta. Only approved templates can be sent.`,
      )
      return
    }

    if (isCarouselTemplate) {
      const cards = carouselTemplate?.cards || []
      if (cards.some((card) => card.headerFormat === "VIDEO")) {
        toast.error(
          "Video carousel cards are not supported yet. Use an approved image carousel, or send it from WhatsApp Manager.",
        )
        return
      }
      if (
        carouselFiles.length !== cards.length ||
        carouselFiles.some((file) => !file)
      ) {
        toast.error(`Attach one image for each of the ${cards.length} carousel cards.`)
        return
      }
    }

    if (!selectedContactId && mode === "SINGLE" && !consentConfirmed) {
      toast.error("Confirm that this customer consented to receive WhatsApp messages.")
      return
    }
    if (
      !selectedContactId &&
      mode === "SINGLE" &&
      currentTemplate.category === "MARKETING" &&
      !marketingConsentConfirmed
    ) {
      toast.error("Confirm separate marketing consent before sending a marketing template.")
      return
    }

    // Validate the attachment against the template's real header before
    // uploading, so we never attach a PDF to an image template (or vice versa).
    if (needsMediaAttachment && !localFile && !hostedMediaUrl.trim()) {
      toast.error(
        isDocumentTemplate
          ? "Attach the PDF for this template before sending."
          : "Attach a JPG or PNG image for this template before sending.",
      )
      return
    }
    if (localFile) {
      if (isDocumentTemplate && localFile.type !== "application/pdf") {
        toast.error("This template needs a PDF document.")
        return
      }
      if (isImageTemplate && !["image/jpeg", "image/png"].includes(localFile.type)) {
        toast.error("This template needs a JPG or PNG image.")
        return
      }
      const maxBytes = isImageTemplate ? 5 * 1024 * 1024 : 100 * 1024 * 1024;
      if (localFile.size > maxBytes) {
        toast.error(isImageTemplate ? "Images must be 5 MB or smaller." : "PDFs must be 100 MB or smaller.");
        return
      }
    } else if (hostedMediaUrl.trim() && !/^https:\/\//i.test(hostedMediaUrl.trim())) {
      toast.error("Hosted media must be a public HTTPS link.")
      return
    }

    setSending(true)
    try {
      let uploadedMediaId: string | undefined
      let effectiveFilename: string | undefined
      let carouselMediaIds: string[] | undefined

      // Upload only when this template actually has a media header.
      if (needsMediaAttachment && localFile) {
        toast.info("Uploading " + localFile.name + " to WhatsApp Cloud API…")
        const uploadRes = await api.v2.whatsapp.uploadMedia(businessId, localFile)
        uploadedMediaId = uploadRes.mediaId
        effectiveFilename = uploadRes.filename
      }

      if (isCarouselTemplate) {
        carouselMediaIds = []
        for (let cardIndex = 0; cardIndex < carouselFiles.length; cardIndex += 1) {
          const cardFile = carouselFiles[cardIndex]
          if (!cardFile) continue
          toast.info(
            `Uploading carousel card ${cardIndex + 1} of ${carouselFiles.length}…`,
          )
          const uploadRes = await api.v2.whatsapp.uploadMedia(businessId, cardFile)
          carouselMediaIds.push(uploadRes.mediaId)
        }
      }

      if (mode === "SINGLE") {
        if (!selectedContactId && !manualPhone.trim()) {
          toast.error("Select a customer or enter a WhatsApp phone number.")
          return
        }

        await onSendSingle({
          contactId: selectedContactId || undefined,
          phone: !selectedContactId ? manualPhone.trim() : undefined,
          name: !selectedContactId ? manualName.trim() : undefined,
          templateId: currentTemplate.id,
          variables: bodyVars,
          headerVariables: headerVars,
          mediaId: needsMediaAttachment ? uploadedMediaId : undefined,
          mediaType: needsMediaAttachment ? (isDocumentTemplate ? "DOCUMENT" : "IMAGE") : undefined,
          mediaUrl: needsMediaAttachment ? hostedMediaUrl.trim() || undefined : undefined,
          documentFilename: needsMediaAttachment
            ? effectiveFilename || localFile?.name || (isDocumentTemplate ? "Document.pdf" : undefined)
            : undefined,
          carouselMediaIds,
          consentConfirmed: selectedContactId ? true : consentConfirmed,
          marketingConsent:
            !selectedContactId && currentTemplate.category === "MARKETING"
              ? marketingConsentConfirmed
              : undefined,
        })
        // Meta accepting the request is not proof of delivery. The webhook/
        // Message Activity page is the source of truth.
        toast.success("Message submitted to Meta. Delivery status will update in Message Activity.")
      } else {
        // Broadcast mode
        const campaign = await onSendBroadcast({
          templateId: currentTemplate.id,
          audience: broadcastAudience,
          tags: selectedTags,
          scheduledAt: new Date().toISOString(),
          variables: bodyVars,
          headerVariables: headerVars,
        })
        if (campaign?.capped) {
          toast.warning(
            campaign.warning ||
              `Only ${campaign.queued} of ${campaign.requestedRecipients} eligible customers were queued.`,
          )
        } else {
          toast.success(
            `Broadcast queued for ${campaign?.queued ?? estimate?.willQueue ?? segmentContacts.length} consented contacts. Delivery is not guaranteed.`,
          )
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to send WhatsApp message")
    } finally {
      setSending(false)
    }
  }

  const isApproved = currentTemplate?.status === "APPROVED"

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      {/* Left: Configuration Steps */}
      <div className="space-y-5">
        {/* Step 0: Single vs Broadcast Mode Selector */}
        <div className="flex p-1 bg-muted/60 rounded-xl max-w-md border">
          <button
            type="button"
            onClick={() => setMode("SINGLE")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition ${
              mode === "SINGLE"
                ? "bg-background text-foreground shadow-xs border"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <User className="size-3.5" />
            Send to One Customer
          </button>
          <button
            type="button"
            disabled={!canBroadcast}
            title={
              canBroadcast
                ? "Send this template to your opted-in audience"
                : "Media and carousel templates need a separate file for each recipient. Broadcast is not supported yet — send individually."
            }
            onClick={() => setMode("BROADCAST")}
            className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition ${
              mode === "BROADCAST"
                ? "bg-background text-foreground shadow-xs border"
                : "text-muted-foreground hover:text-foreground"
            } ${!canBroadcast ? "opacity-45 cursor-not-allowed" : ""}`}
          >
            <Radio className="size-3.5" />
            Broadcast to Audience ({segmentContacts.length})
          </button>
        </div>

        {!canBroadcast && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 dark:bg-amber-950/20 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200">
            <strong>Single-recipient template.</strong> This template has a media or carousel header.
            Broadcast needs a separate file for every recipient, so send it one customer at a time for now.
          </div>
        )}

        {/* Step 1: Recipient Selection */}
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 text-xs font-bold">
                1
              </span>
              <CardTitle className="text-base font-semibold">
                {mode === "SINGLE" ? "Who are you sending to?" : "Target Audience"}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {mode === "SINGLE" ? (
              <div className="space-y-3">
                {/* Two-way toggle: pick from list OR enter manually */}
                <div className="flex p-0.5 bg-muted/50 rounded-lg border w-full max-w-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedContactId(optedInContacts[0]?.id || "")
                      setManualPhone("")
                    }}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition ${
                      selectedContactId !== "" || optedInContacts.length === 0
                        ? "bg-background text-foreground shadow-xs border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Users className="size-3.5" />
                    From Contacts
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedContactId("")}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-md transition ${
                      selectedContactId === ""
                        ? "bg-background text-foreground shadow-xs border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Phone className="size-3.5" />
                    New Number
                  </button>
                </div>

                {selectedContactId !== "" ? (
                  optedInContacts.length === 0 ? (
                    <div className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">No opted-in contacts yet.</p>
                      <p className="mt-1">Switch to "New Number" to type a phone number directly.</p>
                    </div>
                  ) : (
                    <select
                      value={selectedContactId}
                      onChange={(e) => setSelectedContactId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {optedInContacts.map((contact) => (
                        <option key={contact.id} value={contact.id}>
                          {contact.name ? `${contact.name} · ` : ""}+{contact.phone}
                        </option>
                      ))}
                    </select>
                  )
                ) : (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-800/40 p-3 text-xs text-blue-900 dark:text-blue-200">
                      <p className="font-semibold">📋 Sending to a customer not in your contact list?</p>
                      <p className="mt-0.5 text-blue-700 dark:text-blue-300">
                        Enter their WhatsApp number below. By sending, you confirm they have consented to receive WhatsApp messages from {businessName}.
                      </p>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">WhatsApp Number (with country code)</label>
                        <Input
                          value={manualPhone}
                          onChange={(e) => setManualPhone(e.target.value)}
                          placeholder="e.g. 919737779007"
                          className="h-10 rounded-xl"
                        />
                        <p className="text-[10px] text-muted-foreground">No + or spaces. US: 1XXXXXXXXXX · India: 91XXXXXXXXXX</p>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Customer Name (optional)</label>
                        <Input
                          value={manualName}
                          onChange={(e) => setManualName(e.target.value)}
                          placeholder="e.g. Alex Morgan"
                          className="h-10 rounded-xl"
                        />
                      </div>
                    </div>
                    <label className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-amber-50/60 dark:bg-amber-950/20 p-2.5 text-[11px] text-amber-950 dark:text-amber-100">
                      <input
                        type="checkbox"
                        checked={consentConfirmed}
                        onChange={(e) => setConsentConfirmed(e.target.checked)}
                        className="mt-0.5 size-3.5 accent-emerald-600"
                      />
                      <span>
                        I confirm this person gave this business permission to receive WhatsApp
                        messages, and I can show how that consent was collected.
                      </span>
                    </label>

                    {currentTemplate?.category === "MARKETING" && (
                      <label className="flex items-start gap-2 rounded-lg border border-amber-200/70 bg-amber-50/60 dark:bg-amber-950/20 p-2.5 text-[11px] text-amber-950 dark:text-amber-100">
                        <input
                          type="checkbox"
                          checked={marketingConsentConfirmed}
                          onChange={(e) => setMarketingConsentConfirmed(e.target.checked)}
                          className="mt-0.5 size-3.5 accent-emerald-600"
                        />
                        <span>
                          This person also gave <strong>separate marketing consent</strong>. A
                          general WhatsApp opt-in is not enough for offers or promotions.
                        </span>
                      </label>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
                      {broadcastAudience === "MARKETING_OPT_IN"
                        ? "Marketing-opted-in customers only"
                        : "All opted-in customers"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {estimate?.capped
                        ? `${estimate.willQueue} of ${estimate.recipientCount} eligible customers will be queued now. Meta can still reject, fail or not deliver individual sends.`
                        : `Queues for ${estimate?.willQueue ?? segmentContacts.length} consented contacts. Meta can still reject, fail or not deliver individual sends.`}
                    </p>
                  </div>
                  <Badge variant="outline" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900 border-emerald-300">
                    {estimate?.capped
                      ? `${estimate.willQueue} of ${estimate.recipientCount}`
                      : `${estimate?.willQueue ?? segmentContacts.length} Recipients`}
                  </Badge>
                </div>

                <div className="rounded-xl border bg-muted/25 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">Narrow this segment by tag (optional)</p>
                    {selectedTags.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedTags([])}
                        className="text-[10px] text-muted-foreground underline"
                      >
                        Clear tags
                      </button>
                    )}
                  </div>
                  {availableTags.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      No contact tags yet. Add tags in Audience &amp; Contacts to build consented segments.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {availableTags.map((tag) => {
                        const active = selectedTags.includes(tag)
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setSelectedTags((current) =>
                                active ? current.filter((item) => item !== tag) : [...current, tag],
                              )
                            }
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                              active
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-border bg-background text-muted-foreground hover:bg-muted"
                            }`}
                          >
                            #{tag}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  <p className="text-[10px] text-muted-foreground">
                    A customer must have every selected tag. Tags only narrow customers who already
                    opted in; they never grant consent.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200/70 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20 p-3 text-xs text-amber-950 dark:text-amber-100">
                  <p className="font-semibold">Estimated Meta charge before you send</p>
                  {estimateLoading ? (
                    <p className="mt-1 text-[11px]">Calculating from the current consented segment…</p>
                  ) : estimateError ? (
                    <p className="mt-1 text-[11px] text-red-700 dark:text-red-300">{estimateError}</p>
                  ) : estimate ? (
                    <>
                      <p className="mt-1 text-[11px]">
                        {estimate.capped
                          ? `${estimate.willQueue} of ${estimate.recipientCount} eligible customers will be queued`
                          : `${estimate.recipientCount} recipients`}{" "}
                        · {estimate.category} ·{" "}
                        {estimate.estimatedMaximum == null || !estimate.currency ? (
                          <strong>No published Meta rate configured for this country.</strong>
                        ) : (
                          <>
                            about{" "}
                            <strong>
                              {estimate.currency === "INR" ? "₹" : "$"}
                              {estimate.estimatedMaximum.toFixed(2)}
                            </strong>{" "}
                            if every queued message is delivered at your country's published rate.
                          </>
                        )}
                      </p>
                      {estimate.messagingLimit != null && (
                        <p className="mt-1 text-[10px] text-amber-800 dark:text-amber-300">
                          Meta 24-hour limit: {estimate.messagingLimit} unique customers · about{" "}
                          {estimate.remainingLast24h ?? estimate.queueCapacity} left today.
                        </p>
                      )}
                      {estimate.warning && (
                        <p className="mt-1 text-[10px] font-medium text-amber-900 dark:text-amber-200">
                          {estimate.warning}
                        </p>
                      )}
                      <p className="mt-1 text-[10px] text-amber-800 dark:text-amber-300">
                        {estimate.disclaimer}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-[11px]">Choose an approved template and audience to estimate.</p>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Choose Template */}
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 text-xs font-bold">
                  2
                </span>
                <CardTitle className="text-base font-semibold">Select Message Template</CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={onSwitchToTemplates}
                className="text-xs text-emerald-600 dark:text-emerald-400 h-8 gap-1"
              >
                <Sparkles className="size-3.5" />
                Browse 40+ Library
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Category Filter Pills */}
            <div className="flex gap-1.5 flex-wrap">
              {(["ALL", "MARKETING", "UTILITY"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTemplateCategoryFilter(cat)}
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                    templateCategoryFilter === cat
                      ? "bg-foreground text-background border-foreground font-semibold"
                      : "bg-background text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {cat === "ALL" ? "All Templates" : cat === "MARKETING" ? "📢 Marketing" : "⚙️ Utility / Service"}
                </button>
              ))}
            </div>

            {/* Template Selector Dropdown */}
            {filteredTemplates.length === 0 ? (
              <div className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">No templates in this category.</p>
                <p className="mt-1">
                  Click <strong>"Browse 40+ Library"</strong> above to pick ready-to-use templates.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                >
                  {filteredTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.status === "APPROVED" ? "✅" : "⏳"} {t.name.replaceAll("_", " ")} ({t.category})
                    </option>
                  ))}
                </select>

                {currentTemplate && (
                  <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                    <span className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-foreground">{currentTemplate.name}</span>
                      <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                        {currentTemplate.category}
                      </Badge>
                      {isDocumentTemplate && (
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-red-50 text-red-700 border-red-200">
                          📄 PDF Attachment
                        </Badge>
                      )}
                      {isImageTemplate && (
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-amber-50 text-amber-700 border-amber-200">
                          🖼️ Image Banner
                        </Badge>
                      )}
                    </span>
                    <span
                      className={`font-semibold flex items-center gap-1 ${
                        currentTemplate.status === "APPROVED"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {currentTemplate.status === "APPROVED" ? (
                        <>
                          <CheckCircle2 className="size-3" /> Meta Approved
                        </>
                      ) : (
                        <>
                          <Clock className="size-3" /> Under Review
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Local file attachment / media header (single mode only).
            Media only appears for templates that actually declare a media header. */}
        {mode === "SINGLE" && needsMediaAttachment && (
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 text-xs font-bold">
                  3
                </span>
                <CardTitle className="text-base font-semibold">
                  {isDocumentTemplate ? "Attach PDF Document" : "Attach Image Banner"}
                </CardTitle>
              </div>
              <div className="flex p-0.5 bg-muted/60 rounded-lg border text-xs">
                <button
                  type="button"
                  onClick={() => setMediaAttachmentMode("LOCAL_FILE")}
                  className={`px-2.5 py-1 rounded-md font-medium transition ${
                    mediaAttachmentMode === "LOCAL_FILE"
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  💻 From Device
                </button>
                <button
                  type="button"
                  onClick={() => setMediaAttachmentMode("HOSTED_URL")}
                  className={`px-2.5 py-1 rounded-md font-medium transition ${
                    mediaAttachmentMode === "HOSTED_URL"
                      ? "bg-background text-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  🔗 URL Link
                </button>
              </div>
            </div>
            <CardDescription className="text-xs">
              {isDocumentTemplate
                ? "Attach a PDF up to 100 MB, or enter a public HTTPS link. The file is uploaded to Meta when you send."
                : "Attach a JPG or PNG up to 5 MB, or enter a public HTTPS link."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {mediaAttachmentMode === "LOCAL_FILE" ? (
              <div className="space-y-3">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept={isDocumentTemplate ? ".pdf,application/pdf" : "image/jpeg,image/png"}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileSelect(e.target.files[0])
                    }
                  }}
                />

                {!localFile ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleFileDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-emerald-500/30 hover:border-emerald-500/60 rounded-2xl p-6 text-center cursor-pointer bg-emerald-50/20 dark:bg-emerald-950/10 hover:bg-emerald-50/40 transition space-y-2"
                  >
                    <div className="size-10 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto shadow-2xs">
                      <UploadCloud className="size-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        Drag and drop your file here, or <span className="text-emerald-600 dark:text-emerald-400 underline">browse device</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Supports PDF up to 100 MB or JPG/PNG banners up to 5 MB.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="size-9 rounded-lg bg-emerald-600 text-white flex flex-col items-center justify-center shrink-0 shadow-xs">
                        {localFile.type === "application/pdf" ? (
                          <>
                            <FileText className="size-4" />
                            <span className="text-[7px] font-black uppercase tracking-tight -mt-0.5">PDF</span>
                          </>
                        ) : (
                          <ImageIcon className="size-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate text-foreground leading-tight">
                          {localFile.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {(localFile.size / 1024).toFixed(1)} KB · Ready to send via WhatsApp
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleRemoveFile}
                      className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 gap-1 shrink-0"
                    >
                      <Trash2 className="size-3.5" /> Remove
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Public Media URL (HTTPS link)</label>
                <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
                  <Input
                    value={hostedMediaUrl}
                    onChange={(e) => setHostedMediaUrl(e.target.value)}
                    placeholder="https://example.com/invoices/INV-8492.pdf"
                    className="pl-9 h-10 rounded-xl text-xs"
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Must be a publicly accessible direct link to a PDF document or image file.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        )}

        {/* Step 3b: Carousel card images (single mode). Meta requires one
            image for every card in the approved carousel. */}
        {mode === "SINGLE" && isCarouselTemplate && (
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 text-xs font-bold">
                  3
                </span>
                <CardTitle className="text-base font-semibold">
                  Carousel card images
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Attach one JPG or PNG (5 MB max) per card, in order. The images are
                uploaded to Meta when you send.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(carouselTemplate?.cards || []).map((card, index) => (
                <div
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">Card {index + 1}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {card.headerFormat === "VIDEO"
                        ? "Video card: not supported in-app yet"
                        : "Image card"}
                      {card.bodyVariableCount > 0
                        ? " · card body has variables, so this template cannot be sent here"
                        : ""}
                    </p>
                  </div>
                  {card.headerFormat === "VIDEO" ? (
                    <Badge variant="destructive" className="text-[10px]">
                      Send from WhatsApp Manager
                    </Badge>
                  ) : card.bodyVariableCount > 0 ? (
                    <Badge variant="destructive" className="text-[10px]">
                      Unsupported card
                    </Badge>
                  ) : (
                    <div className="flex items-center gap-2">
                      {carouselFiles[index] && (
                        <span className="max-w-[160px] truncate text-[10px] text-emerald-700 dark:text-emerald-300">
                          {carouselFiles[index]?.name}
                        </span>
                      )}
                      <label className="cursor-pointer rounded-lg border border-dashed px-2.5 py-1.5 text-[10px] font-medium hover:bg-muted/50">
                        {carouselFiles[index] ? "Replace" : "Choose image"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0]
                            if (file) handleCarouselFileSelect(index, file)
                            event.target.value = ""
                          }}
                        />
                      </label>
                      {carouselFiles[index] && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7 text-red-600 dark:text-red-400"
                          onClick={() =>
                            setCarouselFiles((current) =>
                              current.map((file, fileIndex) =>
                                fileIndex === index ? null : file,
                              ),
                            )
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Step 4: Variable Bindings */}
        {currentTemplate && currentTemplate.parameterCount > 0 && (
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 text-xs font-bold">
                    4
                  </span>
                  <CardTitle className="text-base font-semibold">Personalize Message Details</CardTitle>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleAutofillSample}
                  className="h-7 text-xs font-semibold gap-1.5 rounded-lg border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  <Sparkles className="size-3 text-emerald-600 dark:text-emerald-400" />
                  Autofill Realistic Sample
                </Button>
              </div>
              <CardDescription className="text-xs">
                Provide custom values for each placeholder. Tap Autofill to populate standard variables instantly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: currentTemplate.parameterCount }).map((_, idx) => {
                  const tName = currentTemplate.name.toLowerCase()
                  // Context-aware variable labels based on template type
                  let label: string
                  if (tName.includes("prescription") || tName.includes("doctor") || tName.includes("clinic") || tName.includes("appointment") || tName.includes("lab")) {
                    const clinicLabels = ["Patient Name ({{1}})", "Doctor / Specialist Name ({{2}})", "Clinic / Hospital Name ({{3}})", "Date & Time ({{4}})", "Contact / Phone ({{5}})"]
                    label = clinicLabels[idx] || `Variable {{${idx + 1}}}`
                  } else if (tName.includes("bill") || tName.includes("restaurant") || tName.includes("dining") || tName.includes("table")) {
                    const diningLabels = ["Customer Name ({{1}})", "Restaurant Name ({{2}})", "Order / Table No ({{3}})", "Order Total ({{4}})", "Review Link ({{5}})"]
                    label = diningLabels[idx] || `Variable {{${idx + 1}}}`
                  } else if (tName.includes("invoice") || tName.includes("order") || tName.includes("retail") || tName.includes("dispatch")) {
                    const retailLabels = ["Customer Name ({{1}})", "Order ID ({{2}})", "Business Name ({{3}})", "Tracking / Pay Link ({{4}})", "Order Total ({{5}})"]
                    label = retailLabels[idx] || `Variable {{${idx + 1}}}`
                  } else if (tName.includes("salon") || tName.includes("spa") || tName.includes("hair") || tName.includes("beauty")) {
                    const salonLabels = ["Client Name ({{1}})", "Salon Name ({{2}})", "Stylist / Service ({{3}})", "Appointment Time ({{4}})", "Review Link ({{5}})"]
                    label = salonLabels[idx] || `Variable {{${idx + 1}}}`
                  } else if (tName.includes("fee") || tName.includes("coaching") || tName.includes("education") || tName.includes("tuition")) {
                    const eduLabels = ["Parent / Student Name ({{1}})", "Student Name ({{2}})", "Month / Course ({{3}})", "Amount ({{4}})", "Institute Name ({{5}})"]
                    label = eduLabels[idx] || `Variable {{${idx + 1}}}`
                  } else if (tName.includes("property") || tName.includes("real_estate") || tName.includes("site_visit") || tName.includes("brochure")) {
                    const reLabels = ["Prospect Name ({{1}})", "Project Name ({{2}})", "Developer Name ({{3}})", "Visit Date & Time ({{4}})", "Advisor Name ({{5}})"]
                    label = reLabels[idx] || `Variable {{${idx + 1}}}`
                  } else if (tName.includes("diwali") || tName.includes("wishes") || tName.includes("festival") || tName.includes("new_year") || tName.includes("christmas")) {
                    const festiveLabels = ["Customer Name ({{1}})", "Business Name ({{2}})", "Promo Code ({{3}})", "Valid Till ({{4}})"]
                    label = festiveLabels[idx] || `Variable {{${idx + 1}}}`
                  } else {
                    const defaultLabels = ["Customer / Patient Name ({{1}})", "Business / Doctor Name ({{2}})", "Link / Token / Details ({{3}})", "Phone / Address / Code ({{4}})", `Variable {{${idx + 1}}}`]
                    label = defaultLabels[idx] || `Variable {{${idx + 1}}}`
                  }

                  return (
                    <div key={idx} className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">{label}</label>
                      <Input
                        value={bodyVars[idx] || ""}
                        onChange={(e) => {
                          const updated = [...bodyVars]
                          updated[idx] = e.target.value
                          setBodyVars(updated)
                        }}
                        placeholder={`Enter ${label}`}
                        className="h-9 text-xs rounded-xl"
                      />
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Action Button & Status */}
        <div className="pt-2 space-y-3">
          {/* Template pending state — clear, helpful banner */}
          {currentTemplate && !isApproved && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/20 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Clock className="size-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-bold text-amber-950 dark:text-amber-100">Template under Meta review</p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-300 leading-relaxed">
                    WhatsApp requires all outbound templates to be approved by Meta before sending. This usually takes <strong>15–60 minutes</strong> for clean templates — but can take up to 24 hours.
                  </p>
                </div>
              </div>
              <div className="rounded-lg bg-amber-100 dark:bg-amber-900/30 p-2.5 space-y-1">
                <p className="font-semibold text-amber-900 dark:text-amber-200">What to do while waiting:</p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-800 dark:text-amber-300">
                  <li>Add customers to your contact list (Audience tab)</li>
                  <li>Click <strong>"Sync Status"</strong> (top-right) every 15–20 min to check if approved</li>
                  <li>Once approved, the green Send button activates immediately</li>
                </ul>
              </div>
            </div>
          )}

          {/* No templates at all */}
          {!currentTemplate && (
            <div className="rounded-xl border border-dashed p-5 text-center space-y-2 text-muted-foreground text-xs">
              <p className="font-semibold text-foreground">No templates yet</p>
              <p>Go to the <strong>Templates tab</strong> and pick from our 40+ starter library. Meta reviews them in 15–60 min.</p>
            </div>
          )}

          {/* Main Send Button */}
          <Button
            size="lg"
            className={`w-full h-12 font-bold text-sm shadow-md rounded-xl transition gap-2 ${
              isApproved
                ? "bg-[#25D366] hover:bg-[#20ba59] text-white"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
            disabled={sending || !isApproved}
            onClick={handleSend}
          >
            <Send className="size-4" />
            {sending
              ? "Sending via WhatsApp Cloud API…"
              : !currentTemplate
              ? "Select a Template First"
              : !isApproved
              ? `⏳ Waiting for Meta to Approve "${currentTemplate.name.replaceAll("_", " ")}"`
              : mode === "SINGLE"
              ? "✅ Send WhatsApp Message Now"
              : `📢 Send Broadcast to ${optedInContacts.length} Customers`}
          </Button>

          {isApproved && (
            <p className="text-[10px] text-center text-muted-foreground">
              Sent through Meta&apos;s WhatsApp Cloud API. Meta controls delivery and bills your WABA
              directly; this app does not guarantee delivery.
            </p>
          )}
        </div>
      </div>

      {/* Right: The Live WhatsApp Mobile Mockup */}
      <div className="lg:sticky lg:top-20 self-start space-y-2">
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            📱 Illustrative Preview
          </p>
          <span className="text-[10px] text-muted-foreground font-medium">Not a delivery receipt</span>
        </div>

        <WhatsAppPhonePreview
          businessName={businessName}
          headerType={isDocumentTemplate ? "DOCUMENT" : isImageTemplate ? "IMAGE" : "TEXT"}
          headerText={currentTemplate?.headerText}
          headerMediaUrl={localPreviewUrl || (hostedMediaUrl.trim() || null)}
          headerDocumentFilename={localFile?.name || "Document.pdf"}
          bodyText={currentTemplate?.bodyText || "Select a template on the left to see live preview…"}
          footerText={currentTemplate?.footerText}
          variables={bodyVars}
        />
      </div>
    </div>
  )
}
