import { MarketingHeader } from "@/components/marketing/marketing-header"
import { MarketingFooter } from "@/components/marketing/marketing-footer"
import { JsonLd } from "@/components/json-ld"
import { PricingTable, Currency } from "./pricing-table"
import { currencyForCountry, schemaAggregateOffer } from "@/lib/regional-pricing"

// ─── Geo-detect currency from Cloudflare / Vercel headers (server-side default) ───

async function detectCurrency(): Promise<Currency> {
  try {
    const { headers } = await import("next/headers");
    const hdrs = await headers();
    const country = hdrs.get("cf-ipcountry") || hdrs.get("x-vercel-ip-country") || hdrs.get("x-country") || "";
    // India → INR, Canada → CAD, UK → GBP, everyone else (and unknown) → USD.
    return currencyForCountry(country);
  } catch {
    return "USD";
  }
}

export default async function PricingPage() {
  const currency = await detectCurrency();

  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <MarketingHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 min-w-0 px-4 pb-20 pt-28 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="speakable font-display text-balance text-[2.6rem] font-bold leading-[1.04] tracking-[-0.03em] sm:text-6xl">
            Simple pricing per location, not per seat
          </h1>
          <p className="speakable mt-4 text-lg text-muted-foreground">
            Start free and upgrade when volume grows. You pay for locations and included AI credits, never
            per user. Every plan includes the same Google review path for every customer, a multilingual
            feedback journey, and feedback intelligence you can act on.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            WhatsApp message fees are billed by Meta to your own business account — never bundled or marked
            up by BEYONDVYU.
          </p>
        </div>

        {/* Client-side pricing table with region selector pill & annual toggle */}
        <PricingTable defaultCurrency={currency} />
      </main>
      <MarketingFooter />

      {/* Breadcrumb Schema */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://beyondvyu.com" },
            { "@type": "ListItem", position: 2, name: "Pricing", item: "https://beyondvyu.com/pricing" },
          ],
        }}
      />

      {/* Product & Pricing Offers Schema (AEO / GEO / Google Rich Snippets) */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: "BEYONDVYU Customer Feedback & Review Intelligence Platform",
          description: "Customer feedback, review intelligence and business improvement for local businesses: guided multilingual journeys, journey analytics, recurring issue tracking and feedback-to-resolution workflows. Same Google review path for every customer; no gating.",
          brand: {
            "@type": "Brand",
            name: "BEYONDVYU",
          },
          // The US is the primary market; the table shows CAD, GBP and INR prices.
          offers: schemaAggregateOffer("USD"),
        }}
      />
    </div>
  );
}
