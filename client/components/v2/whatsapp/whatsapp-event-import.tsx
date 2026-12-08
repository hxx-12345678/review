"use client"

import { useRef, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type ImportPreview = Awaited<ReturnType<typeof api.v2.whatsapp.validateEventImport>>
type ImportResult = Awaited<ReturnType<typeof api.v2.whatsapp.importEvents>>

const TEMPLATE_CSV = "event_type,phone,event_id,order_id,amount\n"

function statusVariant(value: string): "default" | "secondary" | "destructive" | "outline" {
  if (value === "QUEUED" || value === "OPTED_IN") return "default"
  if (value === "SKIPPED" || value === "FAILED" || value === "ERROR") return "destructive"
  if (value === "OPTED_OUT" || value === "NOT_FOUND") return "outline"
  return "secondary"
}

export function WhatsAppEventImport({
  businessId,
  onImported,
}: {
  businessId: string
  onImported: () => void | Promise<void>
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [validating, setValidating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  function downloadTemplate() {
    const blob = new Blob([TEMPLATE_CSV], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "whatsapp-events-template.csv"
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  async function chooseFile(nextFile: File | null) {
    setFile(nextFile)
    setPreview(null)
    setResult(null)
    if (!nextFile) return
    if (!/\.(csv|tsv|xlsx)$/i.test(nextFile.name)) {
      toast.error(
        "Upload a .csv, .tsv, or .xlsx file. For old .xls files, save as .xlsx or CSV first.",
      )
      setFile(null)
      return
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      toast.error("The file is larger than 5 MB.")
      setFile(null)
      return
    }
    setValidating(true)
    try {
      const data = await api.v2.whatsapp.validateEventImport(businessId, nextFile)
      setPreview(data)
      toast.success(
        `Validated ${data.summary.validRows} of ${data.summary.totalRows} data rows.`,
      )
    } catch (err: any) {
      toast.error(err?.message || "Could not validate this file")
      setFile(null)
    } finally {
      setValidating(false)
    }
  }

  async function runImport() {
    if (!file || !preview) return
    if (preview.summary.validRows === 0) {
      toast.error("There are no valid rows to import.")
      return
    }
    if (
      !window.confirm(
        `Import ${preview.summary.validRows} events? This can send real WhatsApp messages to opted-in contacts.`,
      )
    ) {
      return
    }
    setImporting(true)
    try {
      const data = await api.v2.whatsapp.importEvents(businessId, file)
      setResult(data)
      toast.success(
        `Import finished: ${data.summary.queued} queued, ${data.summary.duplicates} duplicate, ${data.summary.skipped} skipped, ${data.summary.failed} failed.`,
      )
      try {
        await onImported()
      } catch {
        toast.error("Import finished, but the event list could not refresh.")
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not import this file")
    } finally {
      setImporting(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileSpreadsheet className="size-4 text-[#25D366]" />
          CSV / Excel event import
        </CardTitle>
        <CardDescription className="text-xs max-w-3xl">
          No booking, POS, or store integration yet? Upload a spreadsheet instead. Every row
          becomes one event and goes through the same opt-in, mapping, and idempotency checks.
          Up to 200 data rows per file.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-lg border border-border/70 bg-muted/30 p-3 text-[11px] text-muted-foreground space-y-1">
          <p className="font-semibold text-foreground">Required columns</p>
          <p>
            <code>event_type</code> and <code>phone</code>. Add <code>event_id</code> when you
            need to send the same logical event more than once. Every other column becomes a{" "}
            <code>data.&lt;column&gt;</code> value, so a column named <code>order_id</code> is{" "}
            <code>data.order_id</code> in the mapping.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={downloadTemplate} className="gap-1.5">
            <Download className="size-4" />
            Download CSV template
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(event) => {
              chooseFile(event.target.files?.[0] || null)
              event.target.value = ""
            }}
          />
          <Button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={validating}
            className="gap-1.5"
          >
            {validating ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Upload className="size-4" />
            )}
            {file ? "Choose another file" : "Choose CSV or Excel"}
          </Button>
          {file && (
            <span className="text-[11px] text-muted-foreground truncate max-w-[240px]">
              {file.name}
            </span>
          )}
        </div>

        {validating && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            Checking headers, phone numbers, mappings and consent…
          </p>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border p-2">
                <p className="text-[10px] text-muted-foreground">Valid rows</p>
                <p className="text-sm font-semibold">{preview.summary.validRows}</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-[10px] text-muted-foreground">Invalid rows</p>
                <p className="text-sm font-semibold">{preview.summary.invalidRows}</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-[10px] text-muted-foreground">Contacts found</p>
                <p className="text-sm font-semibold">{preview.summary.contactsFound}</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-[10px] text-muted-foreground">Event types</p>
                <p className="text-sm font-semibold">{preview.summary.eventTypes.length}</p>
              </div>
            </div>

            {preview.summary.whatsappConnectionStatus !== "CONNECTED" && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50/70 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                <p>
                  {preview.summary.whatsappConnectionStatus === "NEEDS_ATTENTION"
                    ? "The WhatsApp connection needs attention. Events can be queued, but sends may fail until the connection issue is resolved."
                    : "WhatsApp is not connected. Events can be queued, but no message can be sent until the WABA connection is active."}
                </p>
              </div>
            )}

            {preview.summary.missingMappings.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50/70 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                <p>
                  No active mapping for: {preview.summary.missingMappings.join(", ")}. Create
                  the mapping in this tab before importing, or those rows will be skipped.
                </p>
              </div>
            )}

            {preview.errors.length > 0 && (
              <div className="rounded-lg border border-red-300/60 bg-red-50/60 p-2.5 text-[11px] text-red-900 dark:border-red-800/50 dark:bg-red-950/30 dark:text-red-200 space-y-1">
                <p className="font-semibold">Rows that will not be imported</p>
                {preview.errors.slice(0, 8).map((error) => (
                  <p key={`${error.rowNumber}-${error.message}`}>
                    Row {error.rowNumber}: {error.message}
                  </p>
                ))}
                {preview.errors.length > 8 && (
                  <p>…and {preview.errors.length - 8} more.</p>
                )}
              </div>
            )}

            {preview.preview.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] text-muted-foreground">
                  Showing {preview.preview.length} of {preview.summary.validRows} valid row
                  {preview.summary.validRows === 1 ? "" : "s"}.
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-[10px]">Row</TableHead>
                        <TableHead className="text-[10px]">Event</TableHead>
                        <TableHead className="text-[10px]">Phone</TableHead>
                        <TableHead className="text-[10px]">Contact</TableHead>
                        <TableHead className="text-[10px]">Mapping</TableHead>
                        <TableHead className="text-[10px]">Data</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.preview.map((row) => (
                        <TableRow key={row.rowNumber}>
                          <TableCell className="text-[11px] text-muted-foreground">
                            {row.rowNumber}
                          </TableCell>
                          <TableCell className="text-[11px] font-mono">
                            {row.eventType}
                          </TableCell>
                          <TableCell className="text-[11px]">{row.phone}</TableCell>
                          <TableCell className="text-[11px]">
                            {row.contact ? (
                              <div className="flex flex-col gap-0.5">
                                <span>{row.contact.name || "Saved contact"}</span>
                                <Badge
                                  variant={statusVariant(row.contact.consentStatus)}
                                  className="w-fit text-[9px]"
                                >
                                  {row.contact.consentStatus}
                                </Badge>
                              </div>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-300">
                                Not found
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={row.mapping ? "default" : "destructive"}
                              className="text-[9px]"
                            >
                              {row.mapping ? "Mapped" : "Missing"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-[10px] font-mono text-muted-foreground max-w-[220px] truncate">
                            {row.dataKeys.length
                              ? row.dataKeys.map((key) => `data.${key}`).join(", ")
                              : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <Button
              type="button"
              onClick={runImport}
              disabled={importing || Boolean(result) || preview.summary.validRows === 0}
              className="gap-1.5"
            >
              {importing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {result
                ? "Imported"
                : `Import ${preview.summary.validRows} event${
                    preview.summary.validRows === 1 ? "" : "s"
                  }`}
            </Button>
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-lg border border-emerald-300/60 bg-emerald-50/60 p-3 dark:border-emerald-800/50 dark:bg-emerald-950/30">
            <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-100">
              Import finished
              {result.source ? ` under “${result.source.name}”` : ""}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="default" className="text-[10px]">
                {result.summary.queued} queued
              </Badge>
              <Badge variant="secondary" className="text-[10px]">
                {result.summary.duplicates} duplicate
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {result.summary.skipped} skipped
              </Badge>
              <Badge variant="destructive" className="text-[10px]">
                {result.summary.failed} failed
              </Badge>
              {result.summary.invalidRows > 0 && (
                <Badge variant="outline" className="text-[10px]">
                  {result.summary.invalidRows} invalid row
                  {result.summary.invalidRows === 1 ? "" : "s"}
                </Badge>
              )}
            </div>
            {result.results.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-1">
                {result.results.slice(0, 12).map((row) => (
                  <div
                    key={`${row.rowNumber}-${row.eventId}`}
                    className="flex flex-wrap items-center gap-2 text-[10px]"
                  >
                    <span className="text-muted-foreground">Row {row.rowNumber}</span>
                    <Badge variant={statusVariant(row.status)} className="text-[9px]">
                      {row.status}
                    </Badge>
                    {row.reason && (
                      <span className="text-muted-foreground truncate max-w-[360px]">
                        {row.reason}
                      </span>
                    )}
                  </div>
                ))}
                {result.results.length > 12 && (
                  <p className="text-[10px] text-muted-foreground">
                    Showing the first 12 of {result.results.length} returned rows.
                  </p>
                )}
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">
              Queued events are sent by the worker and still need a delivery webhook before they
              count as delivered. Re-importing the same file will not send duplicates.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
