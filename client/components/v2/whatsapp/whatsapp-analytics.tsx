"use client"

import { useCallback, useEffect, useState } from "react"
import { BarChart3, Loader2, RefreshCw } from "lucide-react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

interface GroupRow {
  key: string
  kind: "CAMPAIGN" | "AUTOMATION"
  id: string
  name: string
  templateName: string | null
  submitted: number
  sent: number
  delivered: number
  deliveredOnly: number
  read: number
  failed: number
  pending: number
  recipients: number
  responders: number
  responses: number
  deliveryRate: number | null
  readRate: number | null
  responseRate: number | null
  firstSendAt: string | null
  lastSendAt: string | null
}

interface Analytics {
  range: { days: number; from: string; to: string }
  definition: { delivered: string; read: string; response: string; attribution: string }
  summary: {
    submitted: number
    sent: number
    delivered: number
    read: number
    failed: number
    pending: number
    recipients: number
    responders: number
    responses: number
    deliveryRate: number | null
    readRate: number | null
    responseRate: number | null
  }
  campaigns: GroupRow[]
  automations: GroupRow[]
}

function pct(value: number | null) {
  if (value == null) return "—"
  return `${Math.round(value * 1000) / 10}%`
}

function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card px-3.5 py-3 shadow-xs">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

function GroupTable({
  title,
  description,
  rows,
}: {
  title: string
  description: string
  rows: GroupRow[]
}) {
  return (
    <Card className="shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="rounded-lg border bg-muted/20 px-3 py-4 text-xs text-muted-foreground">
            No attributed sends in this period.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 border-b text-muted-foreground uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">{title.includes("Campaign") ? "Campaign" : "Automation"}</th>
                  <th className="py-2.5 px-3">Submitted</th>
                  <th className="py-2.5 px-3">Delivered</th>
                  <th className="py-2.5 px-3">Read</th>
                  <th className="py-2.5 px-3">Replies</th>
                  <th className="py-2.5 px-3">Failed</th>
                  <th className="py-2.5 px-3">Delivery</th>
                  <th className="py-2.5 px-3">Read</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.key} className="hover:bg-muted/30 transition">
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-foreground">{row.name}</p>
                      <p className="text-[10px] font-mono text-muted-foreground">
                        {row.templateName || row.id.slice(0, 10)}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">{row.submitted}</td>
                    <td className="py-2.5 px-3 text-muted-foreground">{row.delivered}</td>
                    <td className="py-2.5 px-3 text-muted-foreground">{row.read}</td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {row.responders}
                      <span className="text-[10px] text-muted-foreground/70"> ({row.responses} msgs)</span>
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">{row.failed}</td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className="text-[10px]">
                        {pct(row.deliveryRate)}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className="text-[10px]">
                        {pct(row.readRate)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function WhatsAppAnalytics({ businessId }: { businessId: string }) {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await api.v2.whatsapp.analytics(businessId, days)
      setData(response.analytics as Analytics)
    } catch (err: any) {
      setError(err?.message || "Could not load WhatsApp analytics")
    } finally {
      setLoading(false)
    }
  }, [businessId, days])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="size-4 text-[#25D366]" />
            Campaign &amp; automation analytics
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Delivery and read rates come only from Meta status webhooks. A “reply” is a WhatsApp
            message, not a review, order, appointment or revenue.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-8 rounded-lg border bg-background px-2 text-xs"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={365}>Last 365 days</option>
          </select>
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={load}>
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center min-h-[220px] gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-[#25D366]" />
          Loading analytics…
        </div>
      ) : error ? (
        <Card className="border-destructive/30">
          <CardContent className="py-6 text-center space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={load}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Metric label="Submitted" value={data.summary.submitted} hint="Attributed sends" />
            <Metric label="Delivered" value={data.summary.delivered} hint="Meta-confirmed" />
            <Metric label="Read" value={data.summary.read} hint="Meta-confirmed" />
            <Metric
              label="Unique replies"
              value={data.summary.responders}
              hint={`${pct(data.summary.responseRate)} of recipients`}
            />
            <Metric label="Failed" value={data.summary.failed} hint="Terminal or retrying" />
            <Metric label="Pending" value={data.summary.pending} hint="Queued / sent, not delivered" />
          </div>

          <div className="rounded-xl border border-blue-200/70 bg-blue-50/60 px-3.5 py-3 text-[11px] text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/20 dark:text-blue-200">
            <p>
              <strong>Delivered:</strong> {data.definition.delivered}{" "}
              <strong>Read:</strong> {data.definition.read}
            </p>
            <p className="mt-1">
              <strong>Reply:</strong> {data.definition.response}
            </p>
            <p className="mt-1">
              <strong>Attribution:</strong> {data.definition.attribution}
            </p>
          </div>

          <GroupTable
            title="Campaigns"
            description="One row per broadcast batch. Rates use submitted sends as the denominator."
            rows={data.campaigns}
          />
          <GroupTable
            title="Automations"
            description="One row per automation rule that produced sends in this period."
            rows={data.automations}
          />
        </>
      ) : null}
    </div>
  )
}
