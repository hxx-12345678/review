import { MarketingHeader } from "@/components/marketing/marketing-header"
import { MarketingFooter } from "@/components/marketing/marketing-footer"
import { Hero } from "@/components/marketing/hero"
import { ValueProposition } from "@/components/marketing/value-proposition"
import { SocialProof } from "@/components/marketing/social-proof"
import { HowItWorks } from "@/components/marketing/how-it-works"
import { FaqSection } from "@/components/marketing/faq-section"
import { ComplianceSection } from "@/components/marketing/compliance-section"
import { CtaSection } from "@/components/marketing/cta-section"
import { ClientEffects } from "@/components/marketing/client-effects"
import { JsonLd } from "@/components/json-ld"

export default function Page() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col">
      <ClientEffects />
      <MarketingHeader />
      <main className="flex-1 min-w-0 pt-16">
        <Hero />
        <ValueProposition />
        <SocialProof />
        <HowItWorks />
        <FaqSection />
        <ComplianceSection />
        <CtaSection />
      </main>
      <MarketingFooter />

      {/* ──────────────────────────────────── */}
      {/* JSON-LD Structured Data for SEO/AEO */}
      {/* ──────────────────────────────────── */}

      {/* 1. WebSite */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "BEYONDVYU",
          url: "https://beyondvyu.com",
          description:
            "Customer feedback, review intelligence and business improvement in one multilingual platform. Collect genuine feedback, identify recurring problems, track the customer review journey and follow the fix to resolution.",
          dateModified: "2026-12-04",
          inLanguage: ["en", "en-US", "es", "es-US", "en-IN", "hi", "mr", "gu", "ta", "te", "bn", "kn"],
        }}
      />

      {/* 1b. BreadcrumbList (Root) */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://beyondvyu.com" },
          ],
        }}
      />

      {/* 2. Organization */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "BEYONDVYU",
          url: "https://beyondvyu.com",
          description:
            "BEYONDVYU helps local businesses collect genuine customer feedback, understand review intelligence and improve operations. Guided multilingual QR, link and WhatsApp journeys; journey analytics; recurring issue tracking; feedback-to-task resolution; multi-location dashboards.",
          image: "https://beyondvyu.com/og-image.png",
          logo: "https://beyondvyu.com/icon.svg",
          foundingDate: "2025",
          dateModified: "2026-12-04",
          areaServed: ["US", "IN", "CA", "GB", "AU"],
          sameAs: [
            "https://twitter.com/beyondvyu",
            "https://linkedin.com/company/beyondvyu",
          ],
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer support",
            email: "support@beyondvyu.com",
            availableLanguage: ["English", "Spanish", "Hindi"],
          },
        }}
      />

      {/* 3. SoftwareApplication */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "BEYONDVYU",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web, iOS, Android",
          description:
            "Customer feedback, review intelligence and business improvement for local businesses. Guided multilingual feedback, review journey analytics, recurring issue tracking, feedback-to-task resolution and multi-location dashboards. Customers write and approve their own Google review; BEYONDVYU never posts on their behalf.",
          url: "https://beyondvyu.com",
          dateModified: "2026-12-04",
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "USD",
            lowPrice: "0",
            highPrice: "249",
            offerCount: "5",
            offers: [
              {
                "@type": "Offer",
                name: "Free Plan",
                price: "0",
                priceCurrency: "USD",
                description: "1 location, 30 AI credits/month, QR and direct review link, basic feedback analytics",
              },
              {
                "@type": "Offer",
                name: "Starter Plan",
                price: "29",
                priceCurrency: "USD",
                description: "1 location, 300 AI credits/month, AI reply drafting, review insights",
              },
              {
                "@type": "Offer",
                name: "Growth Plan",
                price: "59",
                priceCurrency: "USD",
                description: "Up to 3 locations, 1,500 AI credits/month, Google Business Profile sync, task and resolution workflow",
              },
              {
                "@type": "Offer",
                name: "Pro Plan",
                price: "99",
                priceCurrency: "USD",
                description: "Up to 10 locations, 5,000 AI credits/month, multi-location dashboard, feedback-to-resolution workflow",
              },
              {
                "@type": "Offer",
                name: "Restaurant Group Plan",
                price: "249",
                priceCurrency: "USD",
                description: "Up to 5 restaurant locations, 15,000 AI credits/month, task workflow, touchpoint analytics",
              },
            ],
          },
          featureList: [
            "Guided QR, link, SMS, email and WhatsApp feedback journeys",
            "Multi-industry feedback flows: dental, auto repair, salon, cafe, restaurant, healthcare and retail",
            "US: English and Spanish. India: 11 language options",
            "Same Google review path for every customer (zero review gating)",
            "Journey analytics: visits → feedback starts → submissions → Google review taps",
            "Synced Google reviews when Google Business Profile is connected",
            "AI reminder talking points and drafts the customer edits and owns",
            "Recurring complaint tracking with tasks, due dates, escalation and resolution notes",
            "Location comparison and resolution-rate reporting",
            "Designed for alignment with Google review policies and FTC 16 CFR Part 465 — not a legal certification",
          ],
          countriesSupported: ["US", "IN", "CA", "GB", "AU"],
        }}
      />

      {/* 4. FAQPage — mirrors the visible FAQ section for AEO/GEO */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [
            {
              "@type": "Question",
              name: "What does BEYONDVYU actually do?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "It connects three things in one multilingual platform: customer feedback collection (QR, link, SMS, email and WhatsApp where connected), review intelligence (journey analytics, velocity, themes and location differences), and business improvement (recurring complaints become tasks with owners, due dates and resolution notes). Customers still write and approve their own Google review — BEYONDVYU never posts for them.",
              },
            },
            {
              "@type": "Question",
              name: "Does BEYONDVYU gate reviews or push only happy customers to Google?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "No. Every customer gets the same Google review path regardless of rating. Private feedback is offered alongside the public option, never as a gate that hides it. There are no incentives and no staff-name prompts. The product is designed for alignment with FTC 16 CFR Part 465 and Google review guidelines; that is a design commitment, not a legal certification.",
              },
            },
            {
              "@type": "Question",
              name: "Why not just use Google's free review QR?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Google's free QR is a direct review destination. BeyondVyu adds the guided customer journey around it: feedback collection, a multilingual guided flow, journey analytics (visits → starts → submissions → Google review taps), recurring issue tracking, complaint follow-up and location comparison. Use the free QR if you only need the destination.",
              },
            },
            {
              "@type": "Question",
              name: "Does BeyondVyu write reviews for my customers?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Never. The customer describes their visit themselves by tapping what stood out, typing or speaking. If they want help, AI only tidies what they said into a short draft and never adds experiences, details or names they didn't give. They edit every word and decide whether to post it from their own Google account.",
              },
            },
            {
              "@type": "Question",
              name: "How much does BEYONDVYU cost?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "There is a Free plan for one location with 30 AI credits/month. Paid US plans are $29/month Starter, $59/month Growth, $99/month Pro and $249/month Restaurant Group (up to 5 locations), with two months free on annual billing. India pricing is shown in INR at checkout. Plans are priced per location, not per seat. See /pricing for current limits.",
              },
            },
            {
              "@type": "Question",
              name: "Which languages does the customer flow support?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "US businesses offer English and Spanish. India offers 11 language options: English, Spanish, Hinglish, Hindi, Marathi, Gujarati, Gujlish, Tamil, Telugu, Bengali and Kannada. AI drafts follow the selected language. Native-language UI and keyword analytics coverage vary by language, so test the exact journeys you plan to use.",
              },
            },
            {
              "@type": "Question",
              name: "How does the weekly review intelligence digest work?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Weekly summaries are generated in the dashboard and sent to owners by email. WhatsApp is used for customer messaging when you connect your own WhatsApp Business number and approved templates. Owner digests are not sent over WhatsApp.",
              },
            },
            {
              "@type": "Question",
              name: "What should owners track beyond the star rating?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Review velocity (reviews per location per month), the visits → feedback starts → submissions → Google review taps journey, synced Google reviews when the profile is connected, rating change, unresolved low-rating follow-ups, recurring praise/complaint themes and resolution rate per location. A Google review tap is not proof that a review was posted.",
              },
            },
            {
              "@type": "Question",
              name: "Does BEYONDVYU support multiple business locations?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "Yes, within the plan limit: Growth covers up to 3 locations, Pro up to 10, and Restaurant Group up to 5 restaurant locations. Each location has its own QR, dashboard and digest. Team roles and per-user permissions are not available in the current version — one account manages its locations.",
              },
            },
            {
              "@type": "Question",
              name: "Is the AI visibility check a live query of ChatGPT, Perplexity or Google AI?",
              acceptedAnswer: {
                "@type": "Answer",
                text: "No. It is a modeled estimate: one configured AI model simulates how each engine might answer common customer questions, using the business profile, feedback and synced reviews. Results vary by model and prompt and are not a live query of each AI engine.",
              },
            },
          ],
        }}
      />

      {/* 5. HowTo */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: "Collect feedback, understand the customer journey and improve the business",
          description:
            "A six-step operating loop: invite at the moment of experience, guide the customer, capture the story, let the customer own the review, see the journey and recurring problems, then fix and prove the fix.",
          dateModified: "2026-12-04",
          step: [
            {
              "@type": "HowToStep",
              position: 1,
              name: "Invite at the moment of experience",
              text: "Place a QR at billing, reception, the table or packaging, or share a link, SMS or WhatsApp request. One tap opens a mobile-first flow with no app and no login.",
            },
            {
              "@type": "HowToStep",
              position: 2,
              name: "Guide the customer in their language",
              text: "US businesses offer English and Spanish. India offers 11 language options. Every customer gets the same path — no gating.",
            },
            {
              "@type": "HowToStep",
              position: 3,
              name: "Capture the full story",
              text: "Capture the rating, industry-specific answers, the customer's own words or browser voice input, and an optional private note.",
            },
            {
              "@type": "HowToStep",
              position: 4,
              name: "Let the customer own the review",
              text: "AI reminder points come only from what the customer shared. They edit and approve every word, then choose what to post to Google. Nothing is posted on their behalf.",
            },
            {
              "@type": "HowToStep",
              position: 5,
              name: "See the journey and recurring problems",
              text: "Track visits, feedback starts, submissions, Google review taps, synced Google reviews when connected, rating trend, recurring themes and differences between locations.",
            },
            {
              "@type": "HowToStep",
              position: 6,
              name: "Fix and prove the fix",
              text: "Recurring complaints become tasks with priority, due date, escalation and resolution notes. Track resolution rate, overdue items and whether the issue came back.",
            },
          ],
        }}
      />

      {/* 6. SpeakableSpecification (AEO — for voice search / AI answers) */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "BEYONDVYU — Customer feedback, review intelligence and business improvement",
          url: "https://beyondvyu.com",
          speakable: {
            "@type": "SpeakableSpecification",
            cssSelector: ["h1", "h2", ".speakable"],
          },
        }}
      />

      {/* 7. DefinedTermSet */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "DefinedTermSet",
          name: "BEYONDVYU Industry Concepts",
          description: "Key terms related to customer feedback, review intelligence and business improvement.",
          dateModified: "2026-12-04",
          hasDefinedTerm: [
            {
              "@type": "DefinedTerm",
              name: "Review gating",
              description:
                "Showing the Google review option only to customers expected to leave positive reviews, or discouraging negative reviews. BEYONDVYU prohibits gating by design: every customer gets the same review path.",
            },
            {
              "@type": "DefinedTerm",
              name: "Review velocity",
              description:
                "Reviews collected per location per month. BEYONDVYU reports review velocity alongside the visits to feedback starts to submissions to Google review taps journey. A Google review tap is not proof that a review was posted.",
            },
            {
              "@type": "DefinedTerm",
              name: "Journey analytics",
              description:
                "Tracking where customers move through the feedback and review journey: visits and QR scans, feedback starts, submissions, Google review taps, and synced Google reviews when a Google Business Profile is connected.",
            },
            {
              "@type": "DefinedTerm",
              name: "Feedback-to-improvement",
              description:
                "Turning recurring customer complaints into owned tasks with a priority, due date, escalation and resolution note, then measuring resolution rate and recurrence so the business can prove the fix held.",
            },
          ],
        }}
      />

      {/* 8. BreadcrumbList */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: "https://beyondvyu.com",
            },
          ],
        }}
      />
    </div>
  )
}
