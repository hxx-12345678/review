"use client"

import { WhatsAppFlows } from "@/components/v2/whatsapp/whatsapp-flows"
import { CheckCircle2, Info, Loader2, PlugZap, XCircle } from "lucide-react"
import { useBusiness } from "@/lib/business-context"
import { PageHeader } from "@/components/dashboard/page-header"

export default function DashboardWhatsAppPage() {
  const { currentBusiness, isLoading } = useBusiness()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }

  if (!currentBusiness) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Select or create a business to manage WhatsApp automations.
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="WhatsApp automation"
        description={`A separate workspace for ${currentBusiness.name}: approved template messages, campaigns, event follow-ups and two-way customer replies on your own WABA. Meta bills you directly.`}
      />
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl">
        <details className="group mb-5 rounded-xl border border-border/70 bg-muted/20 p-4 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-foreground">
            <Info className="size-4 shrink-0 text-primary" />
            What this version can automate
            <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Show</span>
            <span className="ml-auto hidden text-xs font-normal text-muted-foreground group-open:inline">Hide</span>
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" /> Live today
              </p>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted-foreground">
                <li>Own WABA connection and Meta billing</li>
                <li>Approved template broadcasts and scheduled campaigns</li>
                <li>Feedback and opt-in triggered follow-ups</li>
                <li>Two-way inbox with delivery and read status</li>
              </ul>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <PlugZap className="size-3.5" /> Needs an integration
              </p>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted-foreground">
                <li>Appointment reminders from a booking system</li>
                <li>Order, shipping and payment events from a POS or store</li>
                <li>Per-customer bills, prescriptions or reports</li>
              </ul>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <XCircle className="size-3.5" /> Not in this version
              </p>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-muted-foreground">
                <li>Autonomous AI replies or a chatbot</li>
                <li>Carousel template sending</li>
                <li>In-app upload of image or PDF template headers</li>
              </ul>
            </div>
          </div>
        </details>
        <WhatsAppFlows businessId={currentBusiness.id} businessName={currentBusiness.name} />
      </div>
    </>
  )
}
