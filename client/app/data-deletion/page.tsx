import type { Metadata } from "next"
import Link from "next/link"
import { MarketingHeader } from "@/components/marketing/marketing-header"
import { MarketingFooter } from "@/components/marketing/marketing-footer"

export const metadata: Metadata = {
  title: "Data deletion request",
  description:
    "How to delete a business, request account deletion, or remove data associated with your Facebook or Meta account from BEYONDVYU.",
  robots: { index: false, follow: true },
  alternates: { canonical: "https://beyondvyu.com/data-deletion" },
}

export default function DataDeletionPage() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-20 pt-28 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Privacy</p>
        <h1 className="mt-4 text-balance text-4xl font-bold tracking-tight sm:text-5xl">
          Data deletion request
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          You can delete a business from your dashboard, request account deletion by email, or remove
          the BEYONDVYU app from your Facebook/Meta account. This page explains what each option does.
        </p>

        <section className="mt-10 space-y-4 rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Option 1 — Delete a business from the dashboard</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Open <strong className="text-foreground">Dashboard → Settings</strong> and use the delete
            action for the business. This removes its feedback, QR codes, review clicks, drafts,
            replies, synced Google reviews, tasks and settings. The last business on an account cannot
            be deleted from the dashboard; use Option 2 instead.
          </p>
        </section>

        <section className="mt-6 space-y-4 rounded-2xl border border-border/60 bg-card p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Option 2 — Request account deletion by email</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Email{" "}
            <a
              href="mailto:privacy@beyondvyu.com?subject=Account%20deletion%20request"
              className="font-medium text-primary underline underline-offset-2"
            >
              privacy@beyondvyu.com
            </a>{" "}
            or{" "}
            <a
              href="mailto:support@beyondvyu.com?subject=Account%20deletion%20request"
              className="font-medium text-primary underline underline-offset-2"
            >
              support@beyondvyu.com
            </a>{" "}
            with the subject &ldquo;Account deletion request&rdquo;. We may ask you to verify that
            you control the account. After verification, we delete or anonymise applicable data within
            30 days, except records we must keep for tax, fraud prevention or legal obligations.
          </p>
        </section>

        <section className="mt-6 space-y-4 rounded-2xl border border-border/60 bg-muted/20 p-6">
          <h2 className="text-lg font-semibold">Option 3 — Remove the Meta / Facebook app</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            BEYONDVYU uses Meta only for WhatsApp Embedded Signup. It does not create a Facebook
            profile for you. If you still want to remove the app and request deletion of any data
            associated with your Facebook or Meta account:
          </p>
          <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>
              Open{" "}
              <a
                href="https://www.facebook.com/settings?tab=applications"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                Facebook Settings → Apps and Websites
              </a>
              .
            </li>
            <li>Find <strong className="text-foreground">BEYONDVYU</strong> and remove it.</li>
            <li>
              Open <strong className="text-foreground">View Removed Apps and Websites</strong>, click{" "}
              <strong className="text-foreground">View</strong> next to BEYONDVYU, then click{" "}
              <strong className="text-foreground">Send Request</strong>.
            </li>
            <li>
              Meta will call our data-deletion callback and return a confirmation code plus a status
              link. Keep that code.
            </li>
          </ol>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Because we do not store a Facebook profile, the callback may return a &ldquo;no matching
            profile data&rdquo; status. WhatsApp business assets belong to the business that connected
            them, not to the person who removes the Meta app.
          </p>
        </section>

        <section className="mt-6 space-y-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.05] p-6">
          <h2 className="text-lg font-semibold">What is not automatically deleted</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>Invoice and tax records that applicable law requires us to keep.</li>
            <li>Data held by third parties under their own terms (for example Meta, Razorpay, Google or an AI provider). We propagate deletion requests where their terms allow, but we cannot guarantee immediate deletion by a third party.</li>
            <li>Backups, which are rotated on a scheduled basis rather than edited in place.</li>
          </ul>
        </section>

        <section className="mt-8 space-y-3 rounded-2xl border border-border/60 bg-card p-6">
          <h2 className="text-lg font-semibold">Read more</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            See the{" "}
            <Link href="/privacy" className="font-medium text-primary underline underline-offset-2">
              Privacy Policy
            </Link>{" "}
            for retention periods and your rights, or the{" "}
            <Link href="/trust" className="font-medium text-primary underline underline-offset-2">
              AI &amp; data trust page
            </Link>{" "}
            for AI providers and current limitations.
          </p>
        </section>
      </main>
      <MarketingFooter />
    </div>
  )
}
