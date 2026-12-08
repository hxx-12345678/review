"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Copy,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  Webhook,
} from "lucide-react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { Contact, Template } from "./whatsapp-send-composer"
import { WhatsAppEventImport } from "./whatsapp-event-import"

interface EventSource {
  id: string
  name: string
  active: boolean
  lastUsedAt: string | null
  createdAt: string
}

interface EventMapping {
  id: string
  name: string
  eventType: string
  delayMinutes: number
  active: boolean
  variableMap: Array<{ type: string; value: string }> | null
  headerVariableMap: Array<{ type: string; value: string }> | null
  mediaAssetId: string | null
  carouselMedia: Array<{ assetId: string }> | null
  template: {
    id: string
    name: string
    status: string
    category: string
    parameterCount: number
    headerParameterCount: number
    components: any
  }
}

interface EventLog {
  id: string
  eventId: string
  eventType: string
  status: string
  reason: string | null
  automationId: string | null
  receivedAt: string
  processedAt: string | null
}

interface MediaAsset {
  id: string
  kind: "IMAGE" | "DOCUMENT"
  filename: string
  mimeType: string
  sizeBytes: number
  contactId: string | null
  createdAt: string
}

function formatDate(value?: string | null) {
  if (!value) return "Never"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Never"
  return date.toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB"
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function carouselCardCount(components: any): number {
  if (!Array.isArray(components)) return 0
  const carousel = components.find(
    (component: any) => String(component?.type || "").toUpperCase() === "CAROUSEL",
  )
  return Array.isArray(carousel?.cards) ? carousel.cards.length : 0
}

function headerFormat(components: any): string | null {
  if (!Array.isArray(components)) return null
  const header = components.find(
    (component: any) => String(component?.type || "").toUpperCase() === "HEADER",
  )
  return header?.format ? String(header.format).toUpperCase() : null
}

const VARIABLE_TYPE_LABELS: Record<string, string> = {
  EVENT: "Event field",
  TEXT: "Fixed text",
  TOKEN: "Contact / business",
}

const TOKEN_LABELS: Record<string, string> = {
  CUSTOMER_NAME: "Customer name",
  BUSINESS_NAME: "Business name",
  REVIEW_URL: "Review link",
  DATE: "Today's date",
}

function emptyVariable(type = "EVENT") {
  return { type, value: type === "EVENT" ? "data.value" : "" }
}

export function WhatsAppIntegrations({
  businessId,
  templates,
  contacts,
}: {
  businessId: string
  templates: Template[]
  contacts: Contact[]
}) {
  const [loading, setLoading] = useState(true)
  const [sources, setSources] = useState<EventSource[]>([])
  const [mappings, setMappings] = useState<EventMapping[]>([])
  const [events, setEvents] = useState<EventLog[]>([])
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [storageNote, setStorageNote] = useState<string>("")
  const [newSourceName, setNewSourceName] = useState("")
  const [creatingSource, setCreatingSource] = useState(false)
  const [newSecret, setNewSecret] = useState<{ id: string; secret: string } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadContactId, setUploadContactId] = useState("")

  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState("")
  const [eventType, setEventType] = useState("")
  const [templateId, setTemplateId] = useState("")
  const [delayMinutes, setDelayMinutes] = useState("0")
  const [variableMap, setVariableMap] = useState<Array<{ type: string; value: string }>>([])
  const [headerVariableMap, setHeaderVariableMap] = useState<
    Array<{ type: string; value: string }>
  >([])
  const [mediaAssetId, setMediaAssetId] = useState("")
  const [carouselMedia, setCarouselMedia] = useState<string[]>([])
  const [savingMapping, setSavingMapping] = useState(false)

  const [testSourceId, setTestSourceId] = useState("")
  const [testEventType, setTestEventType] = useState("")
  const [testPhone, setTestPhone] = useState("")
  const [testData, setTestData] = useState('{\n  "value": "example"\n}')
  const [sendingTest, setSendingTest] = useState(false)

  const approvedTemplates = useMemo(
    () => templates.filter((template) => template.status === "APPROVED"),
    [templates],
  )
  const selectedTemplate = useMemo(
    () => approvedTemplates.find((template) => template.id === templateId) || null,
    [approvedTemplates, templateId],
  )
  const imageAssets = useMemo(
    () => assets.filter((asset) => asset.kind === "IMAGE"),
    [assets],
  )
  const documentAssets = useMemo(
    () => assets.filter((asset) => asset.kind === "DOCUMENT"),
    [assets],
  )

  const fetchAll = useCallback(async () => {
    const [sourceData, mappingData, logData, assetData] = await Promise.all([
      api.v2.whatsapp.eventSources(businessId),
      api.v2.whatsapp.eventMappings(businessId),
      api.v2.whatsapp.eventLogs(businessId, 25),
      api.v2.whatsapp.listMediaAssets(businessId),
    ])
    setSources(sourceData.sources || [])
    setMappings((mappingData.mappings || []) as EventMapping[])
    setEvents((logData.events || []) as EventLog[])
    setAssets((assetData.assets || []) as MediaAsset[])
    setStorageNote(assetData.storage?.note || "")
    setTestSourceId(
      (current) =>
        current || (sourceData.sources || []).find((source) => source.active)?.id || "",
    )
  }, [businessId])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      await fetchAll()
    } catch (err: any) {
      toast.error(err?.message || "Could not load integrations")
    } finally {
      setLoading(false)
    }
  }, [fetchAll])

  useEffect(() => {
    load()
  }, [load])

  function resetMappingForm() {
    setEditingId(null)
    setName("")
    setEventType("")
    setTemplateId("")
    setDelayMinutes("0")
    setVariableMap([])
    setHeaderVariableMap([])
    setMediaAssetId("")
    setCarouselMedia([])
  }

  function applyTemplate(nextTemplateId: string) {
    setTemplateId(nextTemplateId)
    const template = approvedTemplates.find((entry) => entry.id === nextTemplateId)
    if (!template) {
      setVariableMap([])
      setHeaderVariableMap([])
      setCarouselMedia([])
      setMediaAssetId("")
      return
    }
    setVariableMap(
      Array.from({ length: Math.max(0, template.parameterCount || 0) }, () =>
        emptyVariable("EVENT"),
      ),
    )
    setHeaderVariableMap(
      Array.from({ length: Math.max(0, template.headerParameterCount || 0) }, () =>
        emptyVariable("EVENT"),
      ),
    )
    const cards = carouselCardCount(template.components)
    setCarouselMedia(Array.from({ length: cards }, () => ""))
    setMediaAssetId("")
  }

  async function createSource() {
    if (!newSourceName.trim()) {
      toast.error("Name the integration first.")
      return
    }
    setCreatingSource(true)
    try {
      const result = await api.v2.whatsapp.createEventSource({
        businessId,
        name: newSourceName.trim(),
      })
      setNewSecret({ id: result.source.id, secret: result.secret })
      setNewSourceName("")
      toast.success("Integration created. Copy the secret now.")
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not create integration")
    } finally {
      setCreatingSource(false)
    }
  }

  async function copySecret() {
    if (!newSecret) return
    try {
      await navigator.clipboard.writeText(newSecret.secret)
      toast.success("Secret copied.")
    } catch {
      toast.error("Could not copy. Select the secret and copy it manually.")
    }
  }

  async function rotateSecret(sourceId: string) {
    if (!window.confirm("Rotate this signing secret? The old secret stops working immediately.")) {
      return
    }
    try {
      const result = await api.v2.whatsapp.rotateEventSource(businessId, sourceId)
      setNewSecret({ id: sourceId, secret: result.secret })
      toast.success("Secret rotated. Copy the new secret now.")
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not rotate the secret")
    }
  }

  async function toggleSource(source: EventSource) {
    try {
      await api.v2.whatsapp.setEventSourceActive(businessId, source.id, !source.active)
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not update this integration")
    }
  }

  async function deleteSource(source: EventSource) {
    if (
      !window.confirm(
        `Delete "${source.name}"? Its event log will be removed. Mappings stay but will not receive events.`,
      )
    ) {
      return
    }
    try {
      await api.v2.whatsapp.deleteEventSource(businessId, source.id)
      toast.success("Integration deleted.")
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not delete this integration")
    }
  }

  async function uploadAsset(file: File | null) {
    if (!file) return
    setUploading(true)
    try {
      await api.v2.whatsapp.uploadMediaAsset(
        businessId,
        file,
        uploadContactId || undefined,
      )
      toast.success("File stored. Meta gets a fresh media ID at send time.")
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not upload this file")
    } finally {
      setUploading(false)
    }
  }

  async function copyAssetId(asset: MediaAsset) {
    try {
      await navigator.clipboard.writeText(asset.id)
      toast.success("Asset ID copied.")
    } catch {
      toast.error("Could not copy the asset ID.")
    }
  }

  async function deleteAsset(asset: MediaAsset) {
    if (!window.confirm(`Delete "${asset.filename}"? Mappings using it will stop sending.`)) {
      return
    }
    try {
      await api.v2.whatsapp.deleteMediaAsset(businessId, asset.id)
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not delete this file")
    }
  }

  function editMapping(mapping: EventMapping) {
    setEditingId(mapping.id)
    setName(mapping.name)
    setEventType(mapping.eventType)
    setTemplateId(mapping.template.id)
    setDelayMinutes(String(mapping.delayMinutes || 0))
    setVariableMap(
      Array.isArray(mapping.variableMap) && mapping.variableMap.length
        ? mapping.variableMap
        : Array.from({ length: mapping.template.parameterCount || 0 }, () =>
            emptyVariable("EVENT"),
          ),
    )
    setHeaderVariableMap(
      Array.isArray(mapping.headerVariableMap) && mapping.headerVariableMap.length
        ? mapping.headerVariableMap
        : Array.from({ length: mapping.template.headerParameterCount || 0 }, () =>
            emptyVariable("EVENT"),
          ),
    )
    setMediaAssetId(mapping.mediaAssetId || "")
    setCarouselMedia(
      Array.isArray(mapping.carouselMedia) && mapping.carouselMedia.length
        ? mapping.carouselMedia.map((entry) => entry.assetId)
        : Array.from({ length: carouselCardCount(mapping.template.components) }, () => ""),
    )
  }

  async function saveMapping() {
    if (!name.trim() || !eventType.trim() || !templateId) {
      toast.error("Add a name, event type, and template.")
      return
    }
    setSavingMapping(true)
    try {
      const payload = {
        name: name.trim(),
        eventType: eventType.trim().toLowerCase(),
        templateId,
        delayMinutes: Number(delayMinutes) || 0,
        variableMap: variableMap
          .filter((entry) => entry.value.trim())
          .map((entry) => ({ type: entry.type as any, value: entry.value.trim() })),
        headerVariableMap: headerVariableMap
          .filter((entry) => entry.value.trim())
          .map((entry) => ({ type: entry.type as any, value: entry.value.trim() })),
        mediaAssetId: mediaAssetId || null,
        carouselMedia: carouselMedia.filter(Boolean).map((assetId) => ({ assetId })),
      }
      if (editingId) {
        await api.v2.whatsapp.updateEventMapping(businessId, editingId, payload)
        toast.success("Mapping updated.")
      } else {
        await api.v2.whatsapp.createEventMapping({ businessId, ...payload })
        toast.success("Mapping created.")
      }
      resetMappingForm()
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not save this mapping")
    } finally {
      setSavingMapping(false)
    }
  }

  async function deleteMapping(mapping: EventMapping) {
    if (!window.confirm(`Delete the mapping for "${mapping.eventType}"?`)) return
    try {
      await api.v2.whatsapp.deleteEventMapping(businessId, mapping.id)
      toast.success("Mapping deleted.")
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not delete this mapping")
    }
  }

  async function sendTestEvent() {
    if (!testSourceId || !testEventType.trim() || !testPhone.trim()) {
      toast.error("Choose a source, event type, and phone number.")
      return
    }
    let parsedData: Record<string, unknown> = {}
    try {
      parsedData = testData.trim() ? JSON.parse(testData) : {}
    } catch {
      toast.error("Test data must be valid JSON.")
      return
    }
    if (
      !window.confirm(
        "This can send a real WhatsApp message if the phone belongs to an opted-in contact with a matching mapping. Continue?",
      )
    ) {
      return
    }
    setSendingTest(true)
    try {
      const result = await api.v2.whatsapp.testEvent(businessId, testSourceId, {
        eventType: testEventType.trim().toLowerCase(),
        phone: testPhone.trim(),
        data: parsedData,
      })
      const outcome = result.result
      if (outcome?.accepted) {
        toast.success(
          outcome.duplicate
            ? "Duplicate event: nothing was sent twice."
            : "Test event queued. Check the event log and delivery status.",
        )
      } else {
        toast.warning(
          `Event not queued: ${outcome?.reason || "unknown reason"}. Nothing was sent.`,
        )
      }
      await load()
    } catch (err: any) {
      toast.error(err?.message || "Could not send the test event")
    } finally {
      setSendingTest(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[240px] gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-[#25D366]" />
        Loading integrations…
      </div>
    )
  }

  const selectedHeaderFormat = headerFormat(selectedTemplate?.components)
  const selectedCardCount = carouselCardCount(selectedTemplate?.components)

  return (
    <div className="space-y-4">
      <WhatsAppEventImport businessId={businessId} onImported={fetchAll} />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Webhook className="size-4 text-[#25D366]" />
            Signed event integrations
          </CardTitle>
          <CardDescription className="text-xs max-w-3xl">
            Your booking, POS, CRM, or e-commerce system sends one signed event. A mapping
            selects one approved template. Every event carries an idempotency key, so a
            retried delivery never sends the same message twice. This is not a general
            workflow builder, and it does not grant consent on the customer's behalf.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg border border-border/70 bg-muted/30 p-3 text-[11px] text-muted-foreground space-y-1">
            <p className="font-semibold text-foreground">Endpoint</p>
            <code className="block break-all rounded bg-background px-2 py-1 font-mono text-[10px]">
              POST /api/v2/whatsapp/events
            </code>
            <p>
              Headers: <code>x-beyondvyu-source</code>, <code>x-beyondvyu-event-id</code>,{" "}
              <code>x-beyondvyu-timestamp</code> (Unix seconds),{" "}
              <code>x-beyondvyu-signature</code> = HMAC-SHA256 of{" "}
              <code>{"${timestamp}.${rawBody}"}</code>. Timestamps older than 5 minutes are
              rejected.
            </p>
          </div>

          {newSecret && (
            <div className="rounded-lg border border-emerald-400/60 bg-emerald-50/70 p-3 dark:border-emerald-700/50 dark:bg-emerald-950/30 space-y-2">
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">
                Copy this signing secret now. It is not shown again.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[220px] break-all rounded bg-white/80 px-2 py-1.5 font-mono text-[10px] dark:bg-black/30">
                  {newSecret.secret}
                </code>
                <Button size="sm" variant="outline" onClick={copySecret} className="gap-1.5">
                  <Copy className="size-3.5" />
                  Copy
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setNewSecret(null)}>
                  Hide
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="event-source-name" className="text-xs">
                New integration name
              </Label>
              <Input
                id="event-source-name"
                value={newSourceName}
                onChange={(event) => setNewSourceName(event.target.value)}
                placeholder="Petpooja POS, Calendly, Shopify…"
                className="h-9 text-xs"
              />
            </div>
            <Button onClick={createSource} disabled={creatingSource} className="gap-1.5">
              {creatingSource ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Create integration
            </Button>
          </div>

          <div className="space-y-2">
            {sources.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No integrations yet. Create one to get a signing secret.
              </p>
            ) : (
              sources.map((source) => {
                const isImportSource = source.name === "CSV / Excel import"
                return (
                  <div
                    key={source.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold truncate">{source.name}</p>
                        <Badge
                          variant={source.active ? "default" : "secondary"}
                          className="text-[10px]"
                        >
                          {source.active ? "Active" : "Paused"}
                        </Badge>
                        {isImportSource && (
                          <Badge variant="outline" className="text-[10px]">
                            Spreadsheet
                          </Badge>
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {isImportSource
                          ? "Created automatically for CSV / Excel imports. No signing secret is needed."
                          : `Last used: ${formatDate(source.lastUsedAt)}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isImportSource && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => rotateSecret(source.id)}
                          >
                            Rotate secret
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleSource(source)}
                          >
                            {source.active ? "Pause" : "Activate"}
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8 text-red-600 dark:text-red-400"
                            onClick={() => deleteSource(source)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Event → template mappings</CardTitle>
          <CardDescription className="text-xs">
            One active mapping per event type. If a contact has not opted in, the event is
            logged as skipped and nothing is sent.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {mappings.length === 0 ? (
            <p className="text-xs text-muted-foreground">No mappings yet.</p>
          ) : (
            mappings.map((mapping) => (
              <div
                key={mapping.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold">
                      {mapping.eventType}
                    </code>
                    <p className="text-xs font-semibold truncate">{mapping.name}</p>
                    <Badge
                      variant={mapping.active ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {mapping.active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Template: {mapping.template.name} · delay {mapping.delayMinutes} min
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => editMapping(mapping)}>
                    Edit
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 text-red-600 dark:text-red-400"
                    onClick={() => deleteMapping(mapping)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}

          <div className="rounded-xl border border-dashed p-3 space-y-3">
            <p className="text-xs font-semibold">
              {editingId ? "Edit mapping" : "New mapping"}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Mapping name</Label>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Order delivered review request"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Event type</Label>
                <Input
                  value={eventType}
                  onChange={(event) => setEventType(event.target.value)}
                  placeholder="order.delivered"
                  className="h-9 text-xs font-mono"
                  disabled={Boolean(editingId)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Approved template</Label>
                <Select value={templateId} onValueChange={(value) => applyTemplate(value || "")}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Choose a template" />
                  </SelectTrigger>
                  <SelectContent>
                    {approvedTemplates.map((template) => (
                      <SelectItem key={template.id} value={template.id}>
                        {template.name} · {template.category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Delay (minutes)</Label>
                <Input
                  type="number"
                  min={0}
                  max={60 * 24 * 30}
                  value={delayMinutes}
                  onChange={(event) => setDelayMinutes(event.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {selectedTemplate && (
              <div className="space-y-3">
                {variableMap.map((entry, index) => (
                  <div key={`body-${index}`} className="grid gap-2 sm:grid-cols-[160px_140px_1fr]">
                    <div className="flex items-center text-[11px] font-medium text-muted-foreground">
                      Body {"{{"}
                      {index + 1}
                      {"}}"}
                    </div>
                    <Select
                      value={entry.type}
                      onValueChange={(value) =>
                        setVariableMap((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { type: value || "EVENT", value: value === "EVENT" ? "data.value" : "" }
                              : item,
                          ),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(VARIABLE_TYPE_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {entry.type === "TOKEN" ? (
                      <Select
                        value={entry.value}
                        onValueChange={(value) =>
                          setVariableMap((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, value: value || "" } : item,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Choose a value" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(TOKEN_LABELS).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={entry.value}
                        onChange={(event) =>
                          setVariableMap((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, value: event.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder={
                          entry.type === "EVENT" ? "data.orderId" : "Fixed text"
                        }
                        className="h-8 text-xs"
                      />
                    )}
                  </div>
                ))}

                {headerVariableMap.map((entry, index) => (
                  <div key={`header-${index}`} className="grid gap-2 sm:grid-cols-[160px_140px_1fr]">
                    <div className="flex items-center text-[11px] font-medium text-muted-foreground">
                      Header {"{{"}
                      {index + 1}
                      {"}}"}
                    </div>
                    <Select
                      value={entry.type}
                      onValueChange={(value) =>
                        setHeaderVariableMap((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { type: value || "EVENT", value: value === "EVENT" ? "data.value" : "" }
                              : item,
                          ),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(VARIABLE_TYPE_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {entry.type === "TOKEN" ? (
                      <Select
                        value={entry.value}
                        onValueChange={(value) =>
                          setHeaderVariableMap((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, value: value || "" } : item,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Choose a value" />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(TOKEN_LABELS).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={entry.value}
                        onChange={(event) =>
                          setHeaderVariableMap((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, value: event.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder={
                          entry.type === "EVENT" ? "data.orderId" : "Fixed text"
                        }
                        className="h-8 text-xs"
                      />
                    )}
                  </div>
                ))}

                {selectedCardCount > 0 ? (
                  <div className="space-y-2">
                    <Label className="text-xs">Carousel card images</Label>
                    {Array.from({ length: selectedCardCount }).map((_, index) => (
                      <div key={`card-${index}`} className="flex items-center gap-2">
                        <span className="text-[11px] text-muted-foreground w-16">
                          Card {index + 1}
                        </span>
                        <Select
                          value={carouselMedia[index] || ""}
                          onValueChange={(value) =>
                            setCarouselMedia((current) =>
                              current.map((item, itemIndex) =>
                                itemIndex === index ? value || "" : item,
                              ),
                            )
                          }
                        >
                          <SelectTrigger className="h-8 text-xs flex-1">
                            <SelectValue placeholder="Choose a stored image" />
                          </SelectTrigger>
                          <SelectContent>
                            {imageAssets.map((asset) => (
                              <SelectItem key={asset.id} value={asset.id}>
                                {asset.filename}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                ) : selectedHeaderFormat === "IMAGE" || selectedHeaderFormat === "DOCUMENT" ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {selectedHeaderFormat === "IMAGE" ? "Header image" : "Header PDF"}
                    </Label>
                    <Select value={mediaAssetId} onValueChange={(value) => setMediaAssetId(value || "")}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Choose a stored file" />
                      </SelectTrigger>
                      <SelectContent>
                        {(selectedHeaderFormat === "IMAGE" ? imageAssets : documentAssets).map(
                          (asset) => (
                            <SelectItem key={asset.id} value={asset.id}>
                              {asset.filename}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={saveMapping} disabled={savingMapping} className="gap-1.5">
                {savingMapping ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Plus className="size-4" />
                )}
                {editingId ? "Save mapping" : "Create mapping"}
              </Button>
              {editingId && (
                <Button variant="ghost" onClick={resetMappingForm}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Test event</CardTitle>
          <CardDescription className="text-xs">
            Sends a signed test through the same checks. This can send a real WhatsApp
            message if the phone belongs to an opted-in contact with a matching mapping.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Integration</Label>
              <Select value={testSourceId} onValueChange={(value) => setTestSourceId(value || "")}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Choose an integration" />
                </SelectTrigger>
                <SelectContent>
                  {sources
                    .filter((source) => source.active)
                    .map((source) => (
                      <SelectItem key={source.id} value={source.id}>
                        {source.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Event type</Label>
              <Input
                value={testEventType}
                onChange={(event) => setTestEventType(event.target.value)}
                placeholder="order.delivered"
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Customer phone</Label>
              <Input
                value={testPhone}
                onChange={(event) => setTestPhone(event.target.value)}
                placeholder="+91 98765 43210"
                className="h-9 text-xs"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Event data (JSON)</Label>
            <Textarea
              value={testData}
              onChange={(event) => setTestData(event.target.value)}
              rows={4}
              className="font-mono text-[11px]"
            />
          </div>
          <Button onClick={sendTestEvent} disabled={sendingTest} className="gap-1.5">
            {sendingTest ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            Send test event
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Recent events</CardTitle>
              <CardDescription className="text-xs">
                Skipped means nothing was sent. A queued event still needs a delivery
                webhook before it counts as delivered.
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={load} className="gap-1.5">
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-xs text-muted-foreground">No events received yet.</p>
          ) : (
            <div className="space-y-1.5">
              {events.map((event) => (
                <div
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                      {event.eventType}
                    </code>
                    <Badge
                      variant={
                        event.status === "QUEUED"
                          ? "default"
                          : event.status === "SKIPPED" || event.status === "FAILED"
                            ? "destructive"
                            : "secondary"
                      }
                      className="text-[10px]"
                    >
                      {event.status}
                    </Badge>
                    {event.reason && (
                      <span className="text-muted-foreground">{event.reason}</span>
                    )}
                  </div>
                  <span className="text-muted-foreground">{formatDate(event.receivedAt)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="size-4" />
            Media library
          </CardTitle>
          <CardDescription className="text-xs">
            Files are stored durably and re-uploaded to Meta at send time. Meta media IDs
            expire after 30 days, so we never cache them. {storageNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[240px_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label className="text-[11px]">Link to customer (optional)</Label>
              <Select
                value={uploadContactId}
                onValueChange={(value) => setUploadContactId(value || "")}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Shared file (no customer)" />
                </SelectTrigger>
                <SelectContent>
                  {contacts.map((contact) => (
                    <SelectItem key={contact.id} value={contact.id}>
                      {contact.name || `+${contact.phone}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs font-medium hover:bg-muted/50">
              {uploading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Upload JPG, PNG, or PDF
              <input
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                className="hidden"
                onChange={(event) => {
                  uploadAsset(event.target.files?.[0] || null)
                  event.target.value = ""
                }}
              />
            </label>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Linking a file to a customer makes per-customer PDFs easier to find. An external
            integration still needs the asset ID shown below to reference it in an event.
          </p>

          {assets.length === 0 ? (
            <p className="text-xs text-muted-foreground">No stored files yet.</p>
          ) : (
            <div className="space-y-1.5">
              {assets.map((asset) => {
                const linkedContact = asset.contactId
                  ? contacts.find((contact) => contact.id === asset.contactId)
                  : null
                return (
                  <div
                    key={asset.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {asset.kind === "IMAGE" ? (
                          <ImageIcon className="size-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <FileText className="size-3.5 shrink-0 text-amber-600" />
                        )}
                        <span className="truncate text-xs">{asset.filename}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {asset.kind} · {formatBytes(asset.sizeBytes)}
                        </span>
                        {linkedContact && (
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-300">
                            Linked: {linkedContact.name || `+${linkedContact.phone}`}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <code className="max-w-[260px] truncate rounded bg-muted px-1.5 py-0.5 text-[10px]">
                          {asset.id}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyAssetId(asset)}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-100"
                        >
                          <Copy className="size-3" />
                          Copy asset ID
                        </button>
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 text-red-600 dark:text-red-400"
                      onClick={() => deleteAsset(asset)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 p-3 text-[11px] text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200 flex items-start gap-2">
        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
        <p>
          Event integrations only message contacts who already opted in. Marketing templates
          also require separate marketing consent. Never send a purchased list through this
          endpoint.
        </p>
      </div>
    </div>
  )
}
