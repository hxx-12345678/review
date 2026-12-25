"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { ExternalLink, Sparkles, Loader2, Check, MessageSquareHeart, ArrowRight, ArrowLeft, Stethoscope, Scissors, Dumbbell, Home, Utensils, Car, ShieldCheck, Lock, Award, Star, ThumbsUp, Meh, Frown, PenLine, RefreshCw, Lightbulb, SmilePlus, ChevronDown, Wrench, Clock, Wine, UserCheck, Users, Building, Calendar, MessageSquare, MapPin, Music, Smartphone, Mic, MicOff } from "lucide-react"
import { getReviewStepConfig, scoreAuthenticity, type AuthenticityResult } from "@/lib/compliance"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { StarRatingInput } from "@/components/star-rating"
import { Logo } from "@/components/logo"
import { BrandedLoading } from "@/components/feedback/branded-loading"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { api } from "@/lib/api"
import { handleAiError } from "@/lib/ai-error-handler"
import { AI_REVIEW_DRAFTS_ENABLED } from "@/lib/feature-flags"
import { deriveTalkingPoints as deriveClientTalkingPoints } from "@/lib/ai-fallback"
import { groundedFallbackDraft, looksLikeRawDictation, tidyTranscriptBasic } from "@/lib/review-help"
import { guestCountry, guestDefaultLanguage, guestLanguageOptions } from "@/lib/guest-language"
import { phonePlaceholder } from "@/lib/locale-examples"
import { getMCQCategories, getSignatureItems, getSignatureItemsLabel, getSpecialMentionPlaceholder } from "@/lib/industry-categories"
import { localizeOptionLabel, localizeSignatureItemsLabel, localizeSpecialMentionPlaceholder, mcqText } from "@/lib/review-localization"
import { useVoiceInput } from "@/lib/use-voice-input"
import { VoiceButton, VoiceWaveIndicator } from "@/components/feedback/voice-wave"

type Step = "loading" | "rate" | "language" | "mcq" | "review" | "private" | "done"

export function FeedbackFlow({ business, slug, demo: isDemo = false, table, staff, touchpoint }: { business: any; slug?: string; demo?: boolean; table?: string; staff?: string; touchpoint?: string }) {
  const [step, setStep] = useState<Step>("loading")
  const [rating, setRating] = useState(0)
  const [highlights, setHighlights] = useState("")
  const [selectedTopics, setSelectedTopics] = useState<string[]>([])
  const [selectedSubOptions, setSelectedSubOptions] = useState<string[]>([])
  const [specialMention, setSpecialMention] = useState("")
  const [language, setLanguage] = useState<string>("english")
  const [combinedInput, setCombinedInput] = useState("")
  const [talkingPoints, setTalkingPoints] = useState<string[]>([])
  const [loadingPoints, setLoadingPoints] = useState(false)
  const [lastFetchedInput, setLastFetchedInput] = useState("")
  const [authenticity, setAuthenticity] = useState<AuthenticityResult | null>(null)
  const [privateDone, setPrivateDone] = useState(false)
  const [feedbackId, setFeedbackId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [customerReview, setCustomerReview] = useState("")
  const [showRedirectPopup, setShowRedirectPopup] = useState(false)
  const [redirectCountdown, setRedirectCountdown] = useState(3)

  const config = getReviewStepConfig(rating || 5)

  // One source of truth for this business's option list — used both for
  // rendering and for resolving selected IDs into labels on submit.
  const categories = useMemo(
    () =>
      getMCQCategories(business.industry, {
        enabledCategoryIds: business.enabledCategories || [],
        customTopics: business.customReviewTopics || [],
        businessName: business.name,
        promptTopics: business.promptTopics || [],
      }),
    [business.industry, business.enabledCategories, business.customReviewTopics, business.name, business.promptTopics],
  )
  const signatureItems = useMemo(
    () => getSignatureItems(business.promptTopics || []),
    [business.promptTopics],
  )

  // Inject brand colors as CSS custom properties for the entire review flow
  useEffect(() => {
    const root = document.documentElement
    if (business.primaryColor) root.style.setProperty("--brand-primary", business.primaryColor)
    if (business.backgroundColor) root.style.setProperty("--brand-bg", business.backgroundColor)
    root.style.setProperty("--brand-name", `"${business.name}"`)
    return () => {
      root.style.removeProperty("--brand-primary")
      root.style.removeProperty("--brand-bg")
      root.style.removeProperty("--brand-name")
    }
  }, [business])

  function toggleTopic(topic: string) {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    )
  }

  function toggleSubOption(id: string) {
    setSelectedSubOptions((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    )
  }

  async function handleMCQContinue() {
    const availableSubOptions = categories.flatMap((c) => c.subOptions)
    // Keep only IDs that still exist for this business (guards against stale
    // selections if the owner edits their configuration mid-session).
    const validSubOptions = availableSubOptions.filter((s) => selectedSubOptions.includes(s.id))
    const subLabels = validSubOptions.map((s) => s.label)
    const subText = subLabels.length > 0 ? subLabels.join(", ") : ""
    const specialText = specialMention.trim()
    const combined = [subText, specialText].filter(Boolean).join(". ")

    setCombinedInput(combined)
    setSelectedTopics([...subLabels])
    setAuthenticity(scoreAuthenticity(combined))

    if (!feedbackId) {
      const id = await submitFeedback({
        // Persist a readable summary for the owner dashboard and notifications,
        // not just the raw option IDs.
        liked: combined || undefined,
        selectedSubOptions: validSubOptions.length > 0 ? validSubOptions.map((s) => s.id) : undefined,
        selectedSubOptionLabels: subLabels.length > 0 ? subLabels : undefined,
        touchpoint: touchpoint || undefined,
      })
      if (!id) return
    }

    setStep("review")

    if (combined.length >= 3 && combined !== lastFetchedInput) {
      setLoadingPoints(true)
      try {
        const res = await fetch("/api/ai/talking-points", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            highlights: combined,
            selectedTopics: [...subLabels],
            businessName: business.name,
            promptTopics: signatureItems,
            rating,
            language,
            businessSlug: slug || business.slug,
            industry: business.industry,
          }),
        })
        if (!res.ok) {
          const body = await res.json().catch(() => null)
          const err: any = new Error(body?.error || "API error")
          err.code = body?.code
          err.status = res.status
          throw err
        }
        const data = await res.json()
        setTalkingPoints(Array.isArray(data.talkingPoints) ? data.talkingPoints : [])
        setLastFetchedInput(combined)
      } catch (err) {
        handleAiError(err)
        // Always provide deterministic reminders from the customer's own words if AI fails
        setTalkingPoints(deriveClientTalkingPoints(combined, [...subLabels]))
      } finally {
        setLoadingPoints(false)
      }
    }
  }

  const [redirectContent, setRedirectContent] = useState("")

  function getGoogleReviewUrl(): string | null {
    const raw = (business.googleReviewUrl || "").trim()
    if (!raw) return null
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  }

  function handlePostToGoogle(content: string) {
    if (content.trim()) {
      // Clipboard can throw on non-secure contexts — never break the redirect flow
      try {
        const p = navigator.clipboard?.writeText(content.trim())
        if (p && typeof p.catch === "function") p.catch(() => {})
      } catch {}
    }
    setRedirectContent(content)
    setShowRedirectPopup(true)
    setRedirectCountdown(3)

    // Open URL synchronously during the user click gesture to bypass popup blockers
    const url = getGoogleReviewUrl()
    if (url && !isDemo) {
      const opened = window.open(url, "_blank", "noopener,noreferrer")
      if (!opened) {
        window.location.href = url
      }
    } else if (!url && !isDemo) {
      const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(business.name)}`
      const opened = window.open(searchUrl, "_blank", "noopener,noreferrer")
      if (!opened) {
        window.location.href = searchUrl
      }
    }
  }

  async function confirmGooglePost() {
    // Fire-and-forget: fetch fresh URL for trackClick logging only
    const freshSlug = slug || business.slug
    let freshUrl: string | null = null
    try {
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api"
      const res = await fetch(`${baseUrl}/feedback/public/${freshSlug}`, { cache: "no-store" })
      if (res.ok) {
        const data = await res.json()
        freshUrl = ((data.business?.googleReviewUrl || "").trim()) || null
      }
    } catch {}

    setShowRedirectPopup(false)
    setStep("done")

    if (!isDemo && feedbackId) {
      api.reviews.trackClick({ feedbackId, content: redirectContent || undefined }).catch(() => {})
    }
  }

  async function submitFeedback(data: {
    purchaseInfo?: string
    liked?: string
    improvement?: string
    customerName?: string
    customerEmail?: string
    privateNote?: string
    selectedSubOptions?: string[]
    selectedSubOptionLabels?: string[]
    touchpoint?: string
  }) {
    if (submitting) return null

    // DEMO MODE: never write to real database
    if (isDemo) {
      const fakeId = "demo_" + Math.random().toString(36).slice(2, 10)
      setFeedbackId(fakeId)
      return fakeId
    }

    setSubmitting(true)
    try {
      const safeTable = table?.trim().slice(0, 60)
      const safeStaff = staff?.trim().slice(0, 60)
      const attributionInfo = safeTable ? `Table: ${safeTable}` : safeStaff ? `Staff: ${safeStaff}` : undefined
      const res = await api.feedback.submit({
        businessSlug: slug || business.slug,
        rating,
        purchaseInfo: data.purchaseInfo || attributionInfo,
        ...data,
      })
      setFeedbackId(res.feedback.id)
      return res.feedback.id
    } catch (err: any) {
      toast.error(err.message || "Failed to submit feedback")
      return null
    } finally {
      setSubmitting(false)
    }
  }

  // Auto-redirect popup timer
  useEffect(() => {
    if (!showRedirectPopup) return
    if (redirectCountdown <= 0) {
      confirmGooglePost()
      return
    }
    const timer = setTimeout(() => setRedirectCountdown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [showRedirectPopup, redirectCountdown])

  // Brand colors are injected via useEffect above
  // Loading is handled by BrandedLoading component with onReady callback

  // Outside India a guest has at most two languages to choose from, so ask nobody to
  // pick: take it from the phone's language, and the details step shows a small switch.
  const country = guestCountry(business)
  const skipLanguage = country !== "IN"
  const STEP_ORDER: Step[] = skipLanguage ? ["rate", "mcq", "review"] : ["rate", "language", "mcq", "review"]
  const STEP_LABELS: Partial<Record<Step, string>> = { rate: "Rate", language: "Language", mcq: "Details", review: "Review" }
  const stepIndex = STEP_ORDER.indexOf(step)
  const showProgress = stepIndex >= 0
  const progressPct = showProgress ? ((stepIndex + 1) / STEP_ORDER.length) * 100 : 0

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6 justify-center">
      {step !== "loading" && (
        <header className="mb-4 flex flex-col items-center gap-3">
          <Logo />
          {showProgress && (
            <div className="w-full space-y-1">
              <div className="flex justify-between text-xs font-medium text-muted-foreground px-0.5">
                <span>Step {stepIndex + 1} of {STEP_ORDER.length}</span>
                <span>{STEP_LABELS[step]}</span>
              </div>
              <div className="h-1 w-full rounded-full bg-border overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: business.primaryColor || undefined,
                  }}
                />
              </div>
            </div>
          )}
        </header>
      )}

      <Card className="relative flex flex-1 flex-col p-6 overflow-hidden min-h-[480px] justify-between shadow-xl border border-border bg-card">
        {step === "loading" && (
          <BrandedLoading
            business={business}
            onReady={() => setStep("rate")}
            minDuration={1500}
          />
        )}
        {step === "rate" && <RateStep business={business} onRate={(v) => {
          setRating(v)
          if (skipLanguage) {
            const nav = typeof navigator !== "undefined" ? navigator.language || "" : ""
            setLanguage(guestDefaultLanguage(guestLanguageOptions(country, nav), nav))
            setStep("mcq")
          } else setStep("language")
        }} />}
        {step === "language" && (
          <LanguageStep
            business={business}
            language={language}
            setLanguage={setLanguage}
            onContinue={() => setStep("mcq")}
            onBack={() => setStep("rate")}
          />
        )}
        {step === "mcq" && (
          <MCQStep
            business={business}
            rating={rating}
            language={language}
            onLanguageChange={setLanguage}
            categories={categories}
            signatureItems={signatureItems}
            selectedSubOptions={selectedSubOptions}
            toggleSubOption={toggleSubOption}
            specialMention={specialMention}
            onSpecialMentionChange={setSpecialMention}
            onContinue={handleMCQContinue}
            onBack={() => setStep(skipLanguage ? "rate" : "language")}
            submitting={submitting}
          />
        )}
        {step === "review" && (
          <ReviewStep
            config={config}
            talkingPoints={talkingPoints}
            loadingPoints={loadingPoints}
            combinedInput={combinedInput}
            rawHighlights={highlights}
            guestWords={specialMention.trim()}
            selectedTopics={selectedTopics}
            authenticity={authenticity}
            submitting={submitting}
            onPostToGoogle={handlePostToGoogle}
            onBack={() => { setStep("mcq"); setCustomerReview("") }}
            businessName={business.name}
            promptTopics={signatureItems}
            language={language}
            rating={rating}
            customerReview={customerReview}
            onReviewChange={setCustomerReview}
            businessSlug={slug || business.slug}
            industry={business.industry}
            country={business.country}
            onSendPrivately={() => setStep("private")}
          />
        )}
        {step === "private" && (
          <PrivateStep
            business={business}
            rating={rating}
            combinedInput={combinedInput}
            customerReview={customerReview}
            selectedTopics={selectedTopics}
            done={privateDone}
            slug={slug || business.slug}
            onSubmit={async (data) => {
              const id = await submitFeedback(data)
              if (id || feedbackId) {
                setPrivateDone(true)
                toast.success("Sent privately to the business")
              }
            }}
            onBackToReview={() => setStep("review")}
          />
        )}
        {step === "done" && (
          <DoneStep
            business={business}
            demo={isDemo}
            feedbackId={isDemo ? null : feedbackId}
            googleUrl={getGoogleReviewUrl() || (business.name ? `https://www.google.com/maps/search/${encodeURIComponent(business.name)}` : null)}
            reviewContent={redirectContent || customerReview}
          />
        )}

        {showRedirectPopup && (
          <RedirectPopup
            business={business}
            rating={rating}
            reviewContent={redirectContent}
            countdown={redirectCountdown}
            onConfirm={confirmGooglePost}
            demo={isDemo}
          />
        )}
      </Card>

      {step !== "loading" && (
        <footer className="mt-6 text-center text-xs text-muted-foreground">
          <p className="text-pretty">
            {mcqText(language, "footerLead") || "A helpful draft based on what you shared —"}{" "}
            <span className="font-semibold text-foreground/70">
              {mcqText(language, "footerControl") || "you're in control"}
            </span>
            {mcqText(language, "footerRest") || ". Edit freely, regenerate, or write from scratch. Your review, your voice."}
          </p>
          {country !== "IN" && <SenderLine business={business} language={language} />}
          {business.showPoweredBy !== false && (
            <p className="mt-2 text-[11px] text-muted-foreground/40 select-none">
              powered by <span className="font-extrabold text-foreground/50 tracking-tight">BEYONDVYU</span>
            </p>
          )}
        </footer>
      )}
    </div>
  )
}

function WelcomeStep({ business, onStart }: { business: any; onStart: () => void }) {
  const getBranding = (industry: string) => {
    switch (industry) {
      case "CAFE":
        return { gradient: "from-amber-500 to-orange-700 dark:from-amber-600 dark:to-orange-800", icon: <Utensils className="size-10 text-white" />, tagline: "How was your coffee and time with us? We'd love to hear it." }
      case "BAKERY":
        return { gradient: "from-rose-400 to-amber-600 dark:from-rose-500 dark:to-amber-700", icon: <Utensils className="size-10 text-white" />, tagline: "From our oven to your table — tell us how it tasted." }
      case "QUICK_SERVICE":
        return { gradient: "from-orange-500 to-red-600 dark:from-orange-600 dark:to-red-700", icon: <Utensils className="size-10 text-white" />, tagline: "Quick service, real feedback. How did we do?" }
      case "HOTEL":
        return { gradient: "from-teal-600 to-cyan-800 dark:from-teal-700 dark:to-cyan-900", icon: <Building className="size-10 text-white" />, tagline: "Thank you for staying with us. How was your visit?" }
      case "ELECTRONICS_REPAIR":
        return { gradient: "from-cyan-600 to-blue-800 dark:from-cyan-700 dark:to-blue-900", icon: <Wrench className="size-10 text-white" />, tagline: "Was your device repaired properly? Tell us what happened." }
      case "ELECTRICAL":
        return { gradient: "from-yellow-500 to-amber-700 dark:from-yellow-600 dark:to-amber-800", icon: <Wrench className="size-10 text-white" />, tagline: "How was the electrical work? Your feedback keeps us safe." }
      case "ELECTRICAL_RETAIL":
        return { gradient: "from-yellow-500 to-orange-700 dark:from-yellow-600 dark:to-orange-800", icon: <Smartphone className="size-10 text-white" />, tagline: "Found what you needed? Share your experience with us." }
      case "RETAIL":
        return { gradient: "from-violet-500 to-purple-700 dark:from-violet-600 dark:to-purple-800", icon: <Building className="size-10 text-white" />, tagline: "How was your shopping experience today?" }
      case "EDUCATION":
        return { gradient: "from-blue-500 to-cyan-700 dark:from-blue-600 dark:to-cyan-800", icon: <Users className="size-10 text-white" />, tagline: "Your feedback helps us support every learner better." }
      case "PET_CARE":
        return { gradient: "from-emerald-500 to-teal-700 dark:from-emerald-600 dark:to-teal-800", icon: <Stethoscope className="size-10 text-white" />, tagline: "How did we care for your pet today?" }
      case "REAL_ESTATE":
        return { gradient: "from-slate-500 to-blue-800 dark:from-slate-600 dark:to-blue-900", icon: <Home className="size-10 text-white" />, tagline: "How was your experience working with us?" }
      case "PROFESSIONAL_SERVICES":
        return { gradient: "from-indigo-500 to-slate-700 dark:from-indigo-600 dark:to-slate-800", icon: <Users className="size-10 text-white" />, tagline: "How did we help? Share your experience." }
      case "DENTAL":
        return { gradient: "from-cyan-500 to-blue-600 dark:from-cyan-600 dark:to-blue-700", icon: <Stethoscope className="size-10 text-white" />, tagline: "Your smile is our absolute priority. Share your experience with us!" }
      case "MEDICAL":
        return { gradient: "from-blue-500 to-indigo-600 dark:from-blue-600 dark:to-indigo-700", icon: <Stethoscope className="size-10 text-white" />, tagline: "We value your health and care. Let us know how we did today." }
      case "SALON":
        return { gradient: "from-pink-500 to-rose-600 dark:from-pink-600 dark:to-rose-700", icon: <Scissors className="size-10 text-white" />, tagline: "Love your new style? We'd love to hear your thoughts!" }
      case "GYM":
      case "FITNESS":
        return { gradient: "from-amber-500 to-red-600 dark:from-amber-600 dark:to-red-700", icon: <Dumbbell className="size-10 text-white" />, tagline: "How was your workout? Help us keep improving!" }
      case "AUTO":
        return { gradient: "from-slate-600 to-zinc-800 dark:from-slate-700 dark:to-zinc-900", icon: <Car className="size-10 text-white" />, tagline: "How was your vehicle service today?" }
      case "AUTO_DEALER":
        return { gradient: "from-slate-500 to-slate-800 dark:from-slate-600 dark:to-slate-900", icon: <Car className="size-10 text-white" />, tagline: "Thank you for visiting us. How did your experience go?" }
      case "ELECTRONICS":
        return { gradient: "from-cyan-500 to-blue-700 dark:from-cyan-600 dark:to-blue-800", icon: <Smartphone className="size-10 text-white" />, tagline: "How was your shopping or service experience? We'd love to know!" }
      case "HOME_SERVICES":
        return { gradient: "from-orange-500 to-amber-600 dark:from-orange-600 dark:to-amber-700", icon: <Home className="size-10 text-white" />, tagline: "We take pride in our work. Share your review!" }
      case "RESTAURANT":
        return { gradient: "from-red-500 to-orange-600 dark:from-red-600 dark:to-orange-700", icon: <Utensils className="size-10 text-white" />, tagline: "Crafted with care. How was your meal?" }
      default:
        return { gradient: "from-indigo-500 to-purple-600 dark:from-indigo-600 dark:to-purple-700", icon: <Sparkles className="size-10 text-white" />, tagline: "We are committed to excellence. Help us serve you better!" }
    }
  }
  const brand = getBranding(business.industry)
  return (
    <div className="flex flex-1 flex-col items-center justify-between text-center py-6 animate-fade-in">
      <div className="flex flex-col items-center space-y-6 mt-6 animate-fade-in-up">
        <div className={cn("flex size-20 items-center justify-center rounded-2xl bg-gradient-to-br shadow-lg animate-pulse-subtle", brand.gradient)}>
          {brand.icon}
        </div>
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{business.name}</h1>
          {business.location && <p className="text-xs font-semibold text-muted-foreground">{business.location}</p>}
        </div>
        <p className="max-w-xs text-muted-foreground text-sm leading-relaxed px-4">{brand.tagline}</p>
      </div>
      <div className="w-full space-y-6 mt-8 animate-fade-in-up" style={{ animationDelay: "200ms" }}>
        <Button onClick={onStart} size="lg" className="w-full bg-gradient-to-r from-primary to-primary/90 hover:from-primary/95 hover:to-primary text-primary-foreground font-semibold py-6 rounded-xl shadow-lg hover:shadow-xl transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer">
          Share Feedback
          <ArrowRight className="ml-2 size-5" />
        </Button>
        <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground/50 select-none" style={{ animationDelay: "400ms" }}>
          <span>powered by</span>
          <span className="font-extrabold text-foreground tracking-tight bg-gradient-to-r from-primary to-violet-500 bg-clip-text text-transparent">BEYONDVYU</span>
        </div>
      </div>
    </div>
  )
}

function RateStep({ business, onRate }: { business: any; onRate: (v: number) => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <h1 className="text-balance text-xl font-semibold tracking-tight text-foreground">
        How was your visit to {business.name}?
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">Tap a star to get started.</p>
      <div className="mt-8">
        <StarRatingInput onRate={onRate} />
      </div>
    </div>
  )
}

type MoodTagKey = "positive" | "neutral" | "negative"
function getMoodKey(rating: number): MoodTagKey {
  if (rating >= 4) return "positive"
  if (rating === 3) return "neutral"
  return "negative"
}

// Detect the script a customer actually typed in, so the draft language can
// follow their words — not just the language chip they tapped earlier.
export function detectTypedLanguage(text: string): string | null {
  if (/[\u0B80-\u0BFF]/.test(text)) return "tamil"
  if (/[\u0C00-\u0C7F]/.test(text)) return "telugu"
  if (/[\u0C80-\u0CFF]/.test(text)) return "kannada"
  if (/[\u0980-\u09FF]/.test(text)) return "bengali"
  if (/[\u0A80-\u0AFF]/.test(text)) return "gujarati"
  // Devanagari is shared by Hindi & Marathi — check Marathi markers first
  if (/[\u0900-\u097F]/.test(text)) {
    if (/ळ|ज्ञ|त्र|क्ष|छान|मस्त|आहे|होती|होता|नाही|खूप/.test(text)) return "marathi"
    return "hindi"
  }
  return null
}

const LANGUAGE_LABELS: Record<string, string> = {
  english: "English", spanish: "Español", french: "Français", hinglish: "Hinglish", hindi: "हिंदी", marathi: "मराठी",
  gujarati: "ગુજરાતી", gujlish: "Gujlish", tamil: "தமிழ்", telugu: "తెలుగు",
  bengali: "বাংলা", kannada: "ಕನ್ನಡ",
}

const MOOD_TAGS: Record<string, { icon: React.ReactNode; label: string; positive: string[]; neutral: string[]; negative: string[] }> = {
  service: {
    icon: <ThumbsUp className="size-4" />, label: "Service",
    positive: ["Friendly staff", "Quick service", "Knowledgeable", "Attentive"],
    neutral: ["Okay service", "Average help", "Decent response", "Standard experience"],
    negative: ["Slow service", "Rude staff", "Unhelpful", "Unattentive"],
  },
  quality: {
    icon: <Star className="size-4" />, label: "Quality",
    positive: ["Top quality", "Clean facility", "Great results", "Well maintained"],
    neutral: ["Average quality", "Mixed results", "Some good some bad", "Decent enough"],
    negative: ["Poor quality", "Unclean", "Bad results", "Outdated"],
  },
  value: {
    icon: <SmilePlus className="size-4" />, label: "Value",
    positive: ["Fair pricing", "Worth it", "Good value", "Transparent"],
    neutral: ["Fair enough", "Reasonable pricing", "Decent value", "Okay for the price"],
    negative: ["Overpriced", "Hidden fees", "Not worth it", "Expensive"],
  },
  experience: {
    icon: <Sparkles className="size-4" />, label: "Experience",
    positive: ["Welcoming", "Comfortable", "Exceeded expectations", "Enjoyable"],
    neutral: ["Average experience", "Nothing special", "It was okay", "Could be better"],
    negative: ["Uncomfortable", "Rushed", "Disappointing", "Stressful"],
  },
}

function isUsBusiness(business: any): boolean {
  return guestCountry(business) === "US"
}

/**
 * Who sent the review request, where they are, how to reach them, and how to stop texts.
 * Review texts link here, so this is the identification page CASL allows when an SMS has
 * no room for a mailing address; it is also what a UK or US guest needs to recognise the sender.
 */
function SenderLine({ business, language }: { business: any; language: string }) {
  const contact = business.phoneNumber || (business.website ? String(business.website).replace(/^https?:\/\//, "").replace(/\/$/, "") : "")
  const fr = language === "french"
  const es = language === "spanish"
  const parts = [business.name, business.location].filter(Boolean).join(", ")
  return (
    <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground/70">
      {fr ? "Envoyé par " : es ? "Enviado por " : "Sent by "}
      {parts}
      {contact ? ` · ${contact}` : ""}
      {" · "}
      {fr
        ? "Pour ne plus recevoir de textos, répondez STOP."
        : es
          ? "Para no recibir más mensajes, responde STOP."
          : "To stop texts, reply STOP."}
    </p>
  )
}

function LanguageStep({ business, language, setLanguage, onContinue, onBack }: { business: any; language: string; setLanguage: (v: string) => void; onContinue: () => void; onBack: () => void }) {
  const options = isUsBusiness(business)
    ? [
        { value: "english", label: "English", code: "EN", sub: "Standard English" },
        { value: "spanish", label: "Español", code: "ES", sub: "Spanish" },
      ]
    : [
    { value: "english", label: "English", code: "EN", sub: "Standard English" },
    { value: "spanish", label: "Español", code: "ES", sub: "Spanish" },
    { value: "hinglish", label: "Hinglish", code: "हिंEn", sub: "Hindi + English (Latin script)" },
    { value: "hindi", label: "हिंदी", code: "हिं", sub: "Hindi (Devanagari)" },
    { value: "marathi", label: "मराठी", code: "मर", sub: "Marathi" },
    { value: "gujarati", label: "ગુજરાતી", code: "ગુ", sub: "Gujarati" },
    { value: "gujlish", label: "Gujlish", code: "ગુEn", sub: "Gujarati + English (Latin script)" },
    { value: "tamil", label: "தமிழ்", code: "த", sub: "Tamil" },
    { value: "telugu", label: "తెలుగు", code: "తె", sub: "Telugu" },
    { value: "bengali", label: "বাংলা", code: "বাং", sub: "Bengali" },
    { value: "kannada", label: "ಕನ್ನಡ", code: "ಕ", sub: "Kannada" },
  ]

  return (
    <div className="flex flex-1 flex-col animate-fade-in-up">
      <div className="text-center mb-4">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">Choose your language</h2>
        <p className="mt-1 text-sm text-muted-foreground">Pick how you&apos;d like your review to be written.</p>
      </div>
      <div className="flex max-h-[320px] flex-col gap-2.5 flex-1 overflow-y-auto pr-0.5">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setLanguage(opt.value)}
            aria-pressed={language === opt.value}
            className={cn(
              "flex items-center gap-3.5 rounded-xl border-2 p-3.5 text-left transition-all duration-200 hover:scale-[1.01] active:scale-[0.99]",
              language === opt.value
                ? "border-primary bg-primary/5 shadow-md"
                : "border-border/60 bg-card hover:border-foreground/30"
            )}
          >
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-bold text-primary">{opt.code}</span>
            <div>
              <span className="text-base font-bold text-foreground">{opt.label}</span>
              <p className="text-xs text-muted-foreground">{opt.sub}</p>
            </div>
            {language === opt.value && (
              <div className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="size-3.5" />
              </div>
            )}
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground/80">
        AI drafts in your chosen language. Dashboard keyword trends work best in English/Hinglish today —
        native-script analytics keep improving as we see more reviews in each language.
      </p>
      <div className="mt-auto flex gap-3 pt-6">
        <Button variant="outline" onClick={onBack} className="flex-1 rounded-xl py-6 font-semibold bg-card">
          <ArrowLeft className="size-4 mr-2" />
          Back
        </Button>
        <Button onClick={onContinue} className="flex-[2] rounded-xl py-6 font-semibold bg-gradient-to-r from-primary to-primary/95 hover:from-primary/95 hover:to-primary text-primary-foreground shadow-md hover:shadow-lg transition-all transform active:scale-95">
          Continue <ArrowRight className="ml-2 size-4" />
        </Button>
      </div>
    </div>
  )
}

function MCQStep({
  business, rating, language, onLanguageChange, categories, signatureItems, selectedSubOptions, toggleSubOption, specialMention, onSpecialMentionChange, onContinue, onBack, submitting,
}: {
  business: any; rating: number; language: string; onLanguageChange: (v: string) => void; categories: ReturnType<typeof getMCQCategories>; signatureItems: string[]; selectedSubOptions: string[]; toggleSubOption: (id: string) => void; specialMention: string; onSpecialMentionChange: (v: string) => void; onContinue: () => void; onBack: () => void; submitting: boolean
}) {
  const moodKey = getMoodKey(rating)
  const [specialDismissed, setSpecialDismissed] = useState(false)
  const typedLang = detectTypedLanguage(specialMention)
  const showLangHint = !!typedLang && typedLang !== language && specialMention.trim().length >= 8
  const t = (key: string, fallback: string) => mcqText(language, key) || fallback

  const guestCountryCode = guestCountry(business)
  const isUsBusiness = guestCountryCode === "US"
  // Outside India the language step is skipped, so offer the switch here instead.
  const langOptions = useMemo(() => {
    if (guestCountryCode === "IN") return [] as string[]
    const nav = typeof navigator !== "undefined" ? navigator.language || "" : ""
    const opts = guestLanguageOptions(guestCountryCode, nav)
    return opts.includes(language) ? opts : [...opts, language]
  }, [guestCountryCode, language])

  const { isListening, toggleListening, isSupported: voiceSupported } = useVoiceInput({
    language,
    isUS: isUsBusiness,
    country: business?.country,
    initialText: specialMention,
    onTranscriptChange: onSpecialMentionChange,
  })

  const validSelectedSubOptions = categories
    .flatMap((c) => c.subOptions)
    .filter((s) => selectedSubOptions.includes(s.id))
  const allSubLabels = validSelectedSubOptions.map((s) => localizeOptionLabel(s.label, language))
  const canContinue = validSelectedSubOptions.length > 0 || specialMention.trim().length > 0

  const ICON_MAP: Record<string, any> = {
    Utensils, ThumbsUp, Sparkles, SmilePlus, Wine,
    Stethoscope, Users, Building, Calendar, MessageSquare, ShieldCheck,
    Scissors, UserCheck,
    Wrench, Clock,
    Dumbbell, Music,
    MapPin, Home, Star, Smartphone,
  }

  function getIcon(iconName: string) {
    const Icon = ICON_MAP[iconName]
    return Icon ? <Icon className="size-4" /> : <Sparkles className="size-4" />
  }

  return (
    <div className="flex flex-1 flex-col animate-fade-in-up gap-0 overflow-y-auto">
      <div className="text-center mb-3">
        <div className={cn("inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold",
          moodKey === "positive" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" :
          moodKey === "neutral" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" :
          "bg-red-500/10 text-red-600 dark:text-red-400")}>
          {moodKey === "positive" ? <ThumbsUp className="size-4" /> : moodKey === "neutral" ? <Meh className="size-4" /> : <Frown className="size-4" />}
          {moodKey === "positive"
            ? t("whatLoved", "What did you love?")
            : moodKey === "neutral"
              ? t("whatOkay", "What was just okay?")
              : t("whatWrong", "What went wrong?")}
        </div>
        {langOptions.length > 1 && (
          <div role="group" aria-label="Language" className="mt-2 flex justify-center gap-1 text-xs">
            {langOptions.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => onLanguageChange(l)}
                aria-pressed={language === l}
                className={cn(
                  "rounded-full border px-3 py-1 font-medium transition-colors",
                  language === l ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                {LANGUAGE_LABELS[l] || l}
              </button>
            ))}
          </div>
        )}
      </div>

      {allSubLabels.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {allSubLabels.map((label) => (
            <span key={label} className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary text-[11px] font-semibold px-2.5 py-1 border border-primary/20">
              <Check className="size-2.5" />
              {label}
            </span>
          ))}
        </div>
      )}

      {/* ── SIGNATURE ITEMS / DISHES SECTION (HIGH SEO IMPACT) ── */}
      {signatureItems.length > 0 && (
        <div className="mb-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-primary" />
              {localizeSignatureItemsLabel(business.industry, language) || getSignatureItemsLabel(business.industry)}
            </span>
            <span className="text-[11px] text-muted-foreground">{t("tapToInclude", "Tap to include")}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {signatureItems.map((item) => {
              const isIncluded = specialMention.toLowerCase().includes(item.toLowerCase())
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    if (isIncluded) {
                      // Remove item mention
                      const regex = new RegExp(`\\b${item}\\b[,.]?\\s*`, 'gi')
                      onSpecialMentionChange(specialMention.replace(regex, '').trim())
                    } else {
                      // Append item mention
                      const separator = specialMention.trim() ? (specialMention.endsWith('.') ? ' ' : ', ') : ''
                      onSpecialMentionChange(`${specialMention.trim()}${separator}${item}`)
                    }
                  }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150 active:scale-95",
                    isIncluded
                      ? "border-primary bg-primary text-primary-foreground shadow-xs font-semibold"
                      : "border-primary/20 bg-card text-foreground hover:border-primary/40"
                  )}
                >
                  {isIncluded && <Check className="inline size-3 mr-1" />}
                  {item}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {categories.map((category) => {
          const selectedCount = category.subOptions.filter((s) => selectedSubOptions.includes(s.id)).length

          return (
            <div key={category.id} className="rounded-xl border border-border/60 bg-card/50 overflow-hidden transition-all duration-200">
              <div className="flex w-full items-center justify-between px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-muted-foreground">{getIcon(category.icon)}</span>
                  <span className="text-sm font-semibold text-foreground">{localizeOptionLabel(category.label, language)}</span>
                  {selectedCount > 0 && (
                    <span className="inline-flex items-center justify-center size-5 rounded-full bg-primary text-primary-foreground text-[9px] font-bold">
                      {selectedCount}
                    </span>
                  )}
                </div>
              </div>
              <div className="border-t border-border/40 px-3.5 py-2.5">
                <div className="flex flex-wrap gap-2">
                  {category.subOptions.map((sub) => {
                    const isSelected = selectedSubOptions.includes(sub.id)
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => toggleSubOption(sub.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                            : "border-border/60 bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                        )}
                      >
                        {localizeOptionLabel(sub.label, language)}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* ── SPECIAL MENTION SECTION ── */}
      <div className="mt-4 border-t border-border/60 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenLine className="size-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">
              {t("anythingElse", "Anything else to mention?")}
            </span>
            <Badge variant="secondary" className="text-xs px-1.5 py-0 h-4 font-normal border">
              {t("optional", "Optional")}
            </Badge>
          </div>
          {!specialDismissed && specialMention.trim().length > 0 && (
            <span className={cn("text-[11px] font-bold tabular-nums", specialMention.length > 450 ? "text-destructive" : "text-muted-foreground")}>
              {specialMention.length}/500
            </span>
          )}
        </div>

        {specialDismissed ? (
          <div className="flex items-center gap-2 rounded-xl border border-dashed border-border/60 bg-muted/20 px-3.5 py-2.5">
            <Check className="size-3.5 text-muted-foreground/60 shrink-0" />
            <span className="text-xs text-muted-foreground/60">{t("nothingElse", "Nothing else to add")}</span>
            <button
              type="button"
              onClick={() => setSpecialDismissed(false)}
              className="ml-auto text-xs font-medium text-primary hover:underline"
            >
              {t("addDetails", "Add details")}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {showLangHint && (
              <button
                type="button"
                onClick={() => typedLang && onLanguageChange(typedLang)}
                className="flex w-full items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-left text-xs transition-all hover:bg-primary/10"
              >
                <Lightbulb className="size-3.5 shrink-0 text-primary" />
                <span className="text-foreground/80">
                  Looks like you typed in <strong>{LANGUAGE_LABELS[typedLang!] || typedLang}</strong> — tap to draft
                  your review in it instead of {LANGUAGE_LABELS[language] || language}.
                </span>
              </button>
            )}
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground/80">
                {moodKey === "positive"
                  ? t("specialPositive", "What made your experience special? Share a highlight...")
                  : moodKey === "neutral"
                    ? t("specialNeutral", "What could have been better or stood out?")
                    : t("specialNegative", "What went wrong? Help the business understand and improve...")}
              </label>
              {voiceSupported && <VoiceButton isListening={isListening} onToggle={toggleListening} language={language} />}
            </div>
            <div className="relative">
              <textarea
                value={specialMention}
                onChange={(e) => onSpecialMentionChange(e.target.value)}
                placeholder={localizeSpecialMentionPlaceholder(business.industry, moodKey, language) || getSpecialMentionPlaceholder(business.industry, moodKey)}
                className="w-full min-h-[75px] resize-none rounded-xl border-2 border-muted-foreground/30 bg-card p-3 pr-11 text-xs leading-relaxed transition-all duration-200 focus:border-primary/40 focus:ring-2 focus:ring-primary/20 outline-none"
                maxLength={500}
                rows={2}
              />
              {voiceSupported && <button
                type="button"
                onClick={toggleListening}
                title={isListening ? t("stopListening", "Stop listening") : t("voiceHint", "Tap to speak in any language")}
                className={cn(
                  "absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-lg border transition-all active:scale-90",
                  isListening
                    ? "border-red-500 bg-red-500 text-white animate-pulse shadow-md"
                    : "border-border bg-muted/60 text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/40"
                )}
              >
                {isListening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </button>}
            </div>
            <VoiceWaveIndicator isListening={isListening} language={language} />
            <div className="flex items-start justify-between gap-4">
              <p className="text-[11px] text-muted-foreground/70 leading-relaxed">
                {t("yourWords", "Your own words help the AI craft a more authentic review. Be as specific as you like.")}
              </p>
              <button
                type="button"
                onClick={() => { onSpecialMentionChange(""); setSpecialDismissed(true) }}
                className="shrink-0 text-[11px] font-medium text-muted-foreground/60 hover:text-foreground whitespace-nowrap hover:underline transition-colors"
              >
                {t("nothingElse", "Nothing else to add")}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-auto flex gap-3 pt-6">
        <Button variant="outline" onClick={onBack} disabled={submitting} className="flex-1 rounded-xl py-6 font-semibold bg-card">
          <ArrowLeft className="size-4 mr-2" />
          {t("back", "Back")}
        </Button>
        <Button onClick={onContinue} disabled={!canContinue || submitting} className="flex-[2] rounded-xl py-6 font-semibold bg-gradient-to-r from-primary to-primary/95 hover:from-primary/95 hover:to-primary text-primary-foreground shadow-md hover:shadow-lg transition-all transform active:scale-95">
          {submitting ? (
            <><Loader2 className="mr-2 size-4 animate-spin" />{t("processing", "Processing...")}</>
          ) : (
            <><span>{t("continue", "Continue to Draft")}</span><ArrowRight className="ml-2 size-4" /></>
          )}
        </Button>
      </div>
    </div>
  )
}

function ReviewStep({
  config, talkingPoints, loadingPoints, combinedInput, rawHighlights, guestWords = "", selectedTopics, authenticity, submitting, onPostToGoogle, onBack, businessName, promptTopics: _promptTopics, language, rating, customerReview, onReviewChange, businessSlug, industry, country, onSendPrivately,
}: {
  config: ReturnType<typeof getReviewStepConfig>
  talkingPoints: string[]
  loadingPoints: boolean
  combinedInput: string
  rawHighlights: string
  /** Only what the guest typed or said: no chip labels mixed in. */
  guestWords?: string
  selectedTopics: string[]
  authenticity: AuthenticityResult | null
  submitting: boolean
  onPostToGoogle: (content: string) => void
  onBack: () => void
  businessName: string
  /** Business signature items: never sent to the review writer (the business must not steer review content). */
  promptTopics: string[]
  language: string
  rating: number
  customerReview: string
  onReviewChange: (v: string) => void
  businessSlug?: string
  industry?: string
  country?: string | null
  onSendPrivately: () => void
}) {
  const isUsReview = country === "US" || /\b(USA|United States)\b/i.test(businessName || "") || language === "spanish";
  // Whether the text in the box was typed/dictated by the customer in this step (never overwrite that).
  const userEditedRef = useRef(false)
  // Whether the box holds dictated text, so we can offer "Tidy up my words".
  const [dictated, setDictated] = useState(false)
  const { isListening: isListeningReview, toggleListening: toggleListeningReview, isSupported: voiceSupported } = useVoiceInput({
    language,
    isUS: isUsReview,
    country,
    initialText: customerReview,
    onTranscriptChange: (val) => {
      userEditedRef.current = true
      setDictated(true)
      onReviewChange(val)
    },
  });
  const [generatingReview, setGeneratingReview] = useState(false)
  const [reviewGenerated, setReviewGenerated] = useState(false)
  const [draftLength, setDraftLength] = useState<"short" | "detailed">("short")
  // A length change that would replace the customer's own edits waits for an
  // explicit choice instead of silently doing nothing (or silently overwriting).
  const [pendingLength, setPendingLength] = useState<"short" | "detailed" | null>(null)
  const [draftNudge, setDraftNudge] = useState("")
  // Sequence number of the latest draft request: stale responses are ignored.
  const requestSeqRef = useRef(0)
  const [tidying, setTidying] = useState(false)
  const [undoText, setUndoText] = useState<string | null>(null)
  const [talkingPointsExpanded, setTalkingPointsExpanded] = useState(!AI_REVIEW_DRAFTS_ENABLED)
  const [copiedReview, setCopiedReview] = useState(false)
  const [buttonCooldown, setButtonCooldown] = useState(0)
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // Track last generated input to avoid redundant generations when user goes back and forth
  const lastGeneratedRef = useRef<string | null>(null)
  const autoGenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current)
      if (autoGenTimerRef.current) clearTimeout(autoGenTimerRef.current)
    }
  }, [])

  const hasReminders = talkingPoints.length > 0
  const t = (key: string, fallback: string) => mcqText(language, key) || fallback
  const sentimentKey = rating >= 4 ? "Positive" : rating === 3 ? "Neutral" : "Negative"
  const customerWords = rawHighlights || combinedInput
  // Drafts are written only from what the customer ticked or said — never from a star rating alone.
  const hasInput = customerWords.trim().length >= 3 || selectedTopics.length > 0
  const thinInput = `${customerWords} ${selectedTopics.join(" ")}`.trim().split(/\s+/).filter(Boolean).length < 6

  function inputFingerprint(length = draftLength) {
    return `${customerWords}|${selectedTopics.slice().sort().join(",")}|${rating}|${language}|${industry || ""}|${length}`
  }

  async function callReviewHelp(body: Record<string, unknown>) {
    const res = await fetch("/api/ai/generate-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ businessName, rating, language, businessSlug, industry, selectedTopics, ...body }),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      const err: any = new Error(data?.error || "API error")
      err.code = data?.code
      err.status = res.status
      throw err
    }
    return data as { review?: string; provider?: string }
  }

  /**
   * Draft from the customer's own notes + ticked options.
   * Requests are sequenced so a slow earlier draft can never overwrite a newer one.
   */
  async function performGenerateReview(
    isRegenerate = false,
    length = draftLength,
    opts: { keepUndo?: boolean } = {},
  ) {
    if (!AI_REVIEW_DRAFTS_ENABLED || !hasInput) return
    const seq = ++requestSeqRef.current
    const previous = customerReview
    setGeneratingReview(true)
    setDraftNudge("")
    try {
      const data = await callReviewHelp({ mode: "draft", length, highlights: customerWords, regenerate: isRegenerate })
      if (seq !== requestSeqRef.current) return
      if (data.review) {
        userEditedRef.current = false
        setDictated(false)
        if (!opts.keepUndo) setUndoText(null)
        onReviewChange(data.review)
        setReviewGenerated(true)
        lastGeneratedRef.current = inputFingerprint(length)
        if (length === "detailed" && data.review.trim() === previous.trim()) {
          setDraftNudge(t("reviewNoMoreDetail", "We could not add more detail from what you gave us. Add one thing you noticed, then try again."))
        }
      }
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return
      if (err?.code !== "NEED_CUSTOMER_INPUT" && err?.code !== "REVIEW_DRAFTS_DISABLED") handleAiError(err)
      // Never leave a blank box — but only ever use the customer's own words and ticks.
      if (!userEditedRef.current) {
        // combinedInput starts with the chip labels, so it would come back as a
        // bare list ("Taste & Flavor, Freshness. ..."). Give the fallback only
        // the guest's own words and let it turn the chips into a sentence.
        const fallback = groundedFallbackDraft(rawHighlights || guestWords, selectedTopics, rating, language)
        if (fallback) {
          onReviewChange(fallback)
          setReviewGenerated(true)
          lastGeneratedRef.current = inputFingerprint(length)
          if (length === "detailed" && fallback.trim() === previous.trim()) {
            setDraftNudge(t("reviewNoMoreDetail", "We could not add more detail from what you gave us. Add one thing you noticed, then try again."))
          }
        }
      }
    } finally {
      if (seq === requestSeqRef.current) setGeneratingReview(false)
    }
  }

  /** Punctuate and clean the text in the box (usually dictated) without changing what it says. */
  async function tidyUp() {
    const original = customerReview
    if (original.trim().length < 3 || tidying) return
    setTidying(true)
    try {
      let cleaned = ""
      try {
        const data = await callReviewHelp({ mode: "tidy", highlights: original })
        cleaned = (data.review || "").trim()
      } catch {
        cleaned = tidyTranscriptBasic(original)
      }
      if (cleaned && cleaned !== original.trim()) {
        setUndoText(original)
        onReviewChange(cleaned)
        setDictated(false)
      }
    } finally {
      setTidying(false)
    }
  }

  async function handleGenerateClick() {
    if (buttonCooldown > 0 || generatingReview) return
    setButtonCooldown(10)
    cooldownTimerRef.current = setInterval(() => {
      setButtonCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    await performGenerateReview(true)
  }

  function chooseLength(length: "short" | "detailed") {
    if (length === draftLength) return
    setDraftNudge("")
    // The customer's own edits are never replaced without an explicit choice.
    if (hasInput && userEditedRef.current) {
      setPendingLength(length)
      return
    }
    setDraftLength(length)
    if (hasInput) {
      setUndoText(customerReview)
      performGenerateReview(false, length, { keepUndo: true })
    }
  }

  function confirmPendingLength() {
    if (!pendingLength) return
    const length = pendingLength
    setPendingLength(null)
    setDraftLength(length)
    setUndoText(customerReview)
    performGenerateReview(false, length, { keepUndo: true })
  }

  // First draft: as soon as the step opens, if the customer gave us something to work with.
  useEffect(() => {
    if (!AI_REVIEW_DRAFTS_ENABLED || !hasInput) return
    if (lastGeneratedRef.current === inputFingerprint()) return
    if (userEditedRef.current || customerReview.trim()) return
    autoGenTimerRef.current = setTimeout(() => performGenerateReview(false), 300)
    return () => {
      if (autoGenTimerRef.current) clearTimeout(autoGenTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerWords, selectedTopics, rating, language])

  function copyReviewText() {
    if (!customerReview.trim()) return
    navigator.clipboard.writeText(customerReview)
    setCopiedReview(true)
    toast.success(t("reviewCopiedToast", "Review copied! Paste it on Google and make any final edits."))
    setTimeout(() => setCopiedReview(false), 2000)
  }

  const hasContent = customerReview.trim().length > 0
  const showTidy = hasContent && !generatingReview && (dictated || looksLikeRawDictation(customerReview))
  const busy = generatingReview || tidying

  return (
    <div className="flex flex-1 flex-col">
      <div className="text-center mb-3">
        <h2 className="text-balance text-lg font-semibold tracking-tight text-foreground">
          {t(`review${sentimentKey}Headline`, config.headline)}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground text-pretty">
          {t(`review${sentimentKey}Subhead`, config.subhead)}
        </p>
      </div>

      {/* MAIN REVIEW TEXTAREA */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 whitespace-nowrap">
            <Sparkles className={cn("size-3.5", reviewGenerated && "text-primary")} />
            {t("reviewYourReview", "Your Review")}
          </label>
          <div className="flex items-center gap-2">
            {voiceSupported && <VoiceButton isListening={isListeningReview} onToggle={toggleListeningReview} language={language} className="whitespace-nowrap" />}
            {hasContent && (
              <button
                type="button"
                onClick={copyReviewText}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                {copiedReview ? <Check className="size-3" /> : <PenLine className="size-3" />}
                {copiedReview ? t("reviewCopied", "Copied") : t("reviewCopy", "Copy")}
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Textarea
            ref={textareaRef}
            value={customerReview}
            onChange={(e) => {
              userEditedRef.current = true
              setUndoText(null)
              setPendingLength(null)
              setDraftNudge("")
              onReviewChange(e.target.value)
            }}
            placeholder={
              generatingReview
                ? t("reviewCrafting", "Putting your answers into words...")
                : voiceSupported
                  ? t("reviewPlaceholderVoice", "Type or tap Speak and just talk — a sentence or two is perfect.")
                  : t("reviewPlaceholderEmpty", "Write a sentence or two in your own words.")
            }
            className={cn(
              "min-h-[140px] resize-none rounded-xl border-2 p-4 text-sm leading-relaxed transition-all duration-200",
              "focus:bg-card focus:ring-2 focus:ring-primary/20 outline-none",
              hasContent
                ? "border-primary/40 bg-card shadow-sm"
                : "border-dashed border-muted-foreground/30 bg-muted/20",
              busy && "animate-pulse"
            )}
            maxLength={2000}
            disabled={busy}
          />
          <VoiceWaveIndicator isListening={isListeningReview} language={language} />
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/60 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Loader2 className="size-4 animate-spin text-primary" />
                {tidying ? t("reviewTidying", "Tidying up your words...") : t("reviewGenerating", "Putting your answers into words...")}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[11px] text-muted-foreground">
            {reviewGenerated && !userEditedRef.current
              ? t("reviewDraftHint", "Made only from what you told us. Change anything that isn't right.")
              : t("reviewOwnWordsHint", "Your words, your review. Short is fine.")}
          </span>
          <span className={cn("text-[11px] font-bold tabular-nums", customerReview.length > 1900 ? "text-destructive" : "text-muted-foreground")}>
            {customerReview.length}/2000
          </span>
        </div>

        {!voiceSupported && (
          <p className="px-0.5 text-[11px] text-muted-foreground">
            {t("reviewKeyboardMicTip", "Prefer to talk? Tap the microphone on your keyboard to dictate.")}
          </p>
        )}
      </div>

      {/* WRITING HELP: tidy dictated text, length, re-draft */}
      {AI_REVIEW_DRAFTS_ENABLED && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {showTidy && (
            <Button type="button" size="sm" variant="default" onClick={tidyUp} disabled={busy} className="rounded-lg text-xs h-9 px-3">
              {tidying ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : <Sparkles className="size-3.5 mr-1.5" />}
              {t("reviewTidyUp", "Tidy up my words")}
            </Button>
          )}
          {undoText !== null && (
            <button
              type="button"
              onClick={() => {
                onReviewChange(undoText)
                setUndoText(null)
                setDictated(false)
              }}
              className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              {t("reviewUndo", "Undo")}
            </button>
          )}
          {hasInput && !showTidy && (
            <>
              <div className="inline-flex rounded-lg border border-border p-0.5" role="group" aria-label={t("reviewLength", "Length")} aria-busy={generatingReview}>
                {(["short", "detailed"] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => chooseLength(len)}
                    disabled={busy}
                    aria-pressed={draftLength === len}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                      draftLength === len ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {len === "short" ? t("reviewShort", "Short") : t("reviewDetailed", "More detail")}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleGenerateClick}
                disabled={busy || buttonCooldown > 0}
                className="rounded-lg text-xs h-9 px-3"
              >
                {generatingReview ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : <RefreshCw className="size-3.5 mr-1.5" />}
                {buttonCooldown > 0
                  ? `${t("reviewWait", "Wait")} ${buttonCooldown}s...`
                  : hasContent
                    ? t("reviewRedraft", "Try different wording")
                    : t("reviewDraftIt", "Write it from my answers")}
              </Button>
            </>
          )}
        </div>
      )}

      {pendingLength && (
        <div
          className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2"
          role="status"
        >
          <span className="text-xs text-muted-foreground">
            {pendingLength === "detailed"
              ? t("reviewReplaceEditsDetailed", "Replace your edits with a more detailed draft?")
              : t("reviewReplaceEditsShort", "Replace your edits with a shorter draft?")}
          </span>
          <Button type="button" size="sm" className="h-7 px-2.5 text-xs" onClick={confirmPendingLength} disabled={busy}>
            {t("reviewReplace", "Replace")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2.5 text-xs"
            onClick={() => setPendingLength(null)}
          >
            {t("reviewKeepEdits", "Keep my edits")}
          </Button>
        </div>
      )}

      {draftNudge && (
        <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300" role="status">
          {draftNudge}
        </p>
      )}

      {AI_REVIEW_DRAFTS_ENABLED && draftLength === "detailed" && thinInput && hasInput && !userEditedRef.current && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {t("reviewAddDetailNudge", "For more detail, add one thing you noticed — type it in or tap Speak. We only use what you tell us.")}
        </p>
      )}

      {!hasInput && !hasContent && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {t("reviewNoInputNudge", "Not sure what to say? Go back and tick what stood out, or just say one sentence about your visit.")}
        </p>
      )}

      {/* Based on the notes from the previous screen; hide once the review itself has substance. */}
      {authenticity && authenticity.warnings.length > 0 && customerReview.trim().split(/\s+/).filter(Boolean).length < 12 && (
        <div className="mt-3 flex items-center gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 text-[11px] text-amber-700 dark:text-amber-300">
          <Lightbulb className="size-3 shrink-0" />
          <span>{authenticity.warnings[0]}</span>
        </div>
      )}

      {/* TALKING POINTS REFERENCE */}
      {hasReminders && (
        <div className="mt-4 rounded-xl border border-border/60 bg-muted/30 overflow-hidden transition-all duration-200">
          <button
            type="button"
            onClick={() => setTalkingPointsExpanded(!talkingPointsExpanded)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <div className="flex items-center gap-2">
              <MessageSquareHeart className="size-3.5 text-primary shrink-0" />
              <span>{t("reviewTalkingPoints", "Your talking points")}</span>
            </div>
            <ChevronDown className={cn("size-3.5 transition-transform", talkingPointsExpanded && "rotate-180")} />
          </button>
          {talkingPointsExpanded && (
            <div className="px-4 pb-3 animate-fade-in-up border-t border-border/40 pt-2.5">
              <ul className="space-y-1.5">
                {talkingPoints.map((point, i) => (
                  <li key={i} className="flex gap-2 text-xs text-foreground/80">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-muted-foreground italic leading-relaxed">
                {t("reviewTalkingPointsHint", "These are reminders from what you told us. Weave them into your review naturally.")}
              </p>
            </div>
          )}
        </div>
      )}

      {/* LOADING SKELETON FOR TALKING POINTS */}
      {loadingPoints && (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex items-center gap-2">
            <Loader2 className="size-4 text-primary animate-spin" />
            <span className="text-sm font-medium text-foreground">
              {t("reviewPreparingPoints", "AI is preparing your talking points...")}
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-4 bg-primary/10 rounded animate-pulse" style={{ width: `${60 + i * 15}%`, animationDelay: `${i * 200}ms` }} />
            ))}
          </div>
        </div>
      )}

      {/* ALREADY REVIEWED NOTE */}
      <div className="mt-4 rounded-xl border border-muted-foreground/20 bg-muted/20 px-3.5 py-2.5">
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {t("reviewAlreadyReviewedPrefix", "Already reviewed this place before? Google allows only one review per account — but you can")}{' '}
          <a
            href="https://support.google.com/maps/answer/6230175"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2 hover:text-primary/80"
          >
            {t("reviewEditExisting", "edit your existing review")}
          </a>
          {' '}{t("reviewAlreadyReviewedSuffix", "with your new experience instead of posting a new one.")}
        </p>
      </div>

      {/* ACTION BUTTONS */}
      <div className="mt-auto flex flex-col gap-3 pt-6">
        <Button
          onClick={() => onPostToGoogle(customerReview)}
          size="lg"
          className="w-full bg-gradient-to-r from-primary to-primary/90 hover:from-primary/95 hover:to-primary shadow-lg hover:shadow-xl transition-all hover:scale-[1.02] active:scale-[0.98]"
          disabled={submitting}
        >
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <ExternalLink className="size-4" />}
          {submitting ? t("reviewJustAMoment", "Just a moment...") : t("reviewPostGoogle", "Post your review on Google")}
        </Button>
        <p className="-mt-1 text-center text-[11px] text-muted-foreground">
          {t("reviewPostHonesty", "Post it only if it matches your real experience. You can edit it on Google too.")}
        </p>

        <button
          type="button"
          onClick={onBack}
          className="mt-1 inline-flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
        >
          <ArrowLeft className="size-3" />
          {t("reviewEditNotes", "Edit my notes")}
        </button>
        <button
          type="button"
          onClick={onSendPrivately}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
        >
          <Lock className="size-3" />
          {t("reviewSendPrivately", "Prefer not to post publicly? Send this to the business privately")}
        </button>
      </div>
    </div>
  )
}

function PrivateStep({
  business, rating, combinedInput, customerReview, selectedTopics, done, slug, onSubmit, onBackToReview,
}: {
  business: any; rating: number; combinedInput: string; customerReview?: string; selectedTopics: string[]; done: boolean; slug?: string; onSubmit: (data: { purchaseInfo?: string; liked?: string; improvement?: string; customerName?: string; customerEmail?: string; privateNote?: string }) => Promise<void>; onBackToReview: () => void
}) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState(customerReview || combinedInput)
  const [consent, setConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (done) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Check className="size-7" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-foreground">Thank you</h2>
        <p className="mt-2 text-sm text-muted-foreground text-pretty">{business.name} received your note and will follow up if needed.</p>
        <Button variant="outline" className="mt-6" onClick={onBackToReview}>Back</Button>
      </div>
    )
  }

  async function handleSubmit() {
    if (submitting) return
    setSubmitting(true)
    try {
      await onSubmit({
        liked: combinedInput,
        improvement: "",
        customerName: name.trim() || undefined,
        customerEmail: email.trim() && email.includes("@") ? email.trim() : undefined,
        privateNote: message.trim(),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <h2 className="text-balance text-lg font-semibold tracking-tight text-foreground">Send private feedback</h2>
      <p className="mt-1 text-sm text-muted-foreground text-pretty">This goes straight to the owner of {business.name} — it is not posted publicly.</p>

      <div className="mt-4 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="pf-name">Name (optional)</Label>
          <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={100} autoComplete="name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-email">Email (optional)</Label>
          <Input id="pf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" maxLength={200} autoComplete="email" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-message">Your feedback</Label>
          <Textarea id="pf-message" value={message} onChange={(e) => setMessage(e.target.value)} className="min-h-28 resize-none" placeholder="Tell us what happened so we can make it right." maxLength={2000} />
        </div>
        <div className="flex items-start gap-2">
          <input type="checkbox" id="pf-consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-4 rounded border-gray-300 text-primary focus:ring-primary" />
          <Label htmlFor="pf-consent" className="text-xs text-muted-foreground leading-relaxed">
            I consent to BEYONDVYU processing my feedback and sharing it with {business.name}. See our{" "}
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Privacy Policy</a>.
          </Label>
        </div>
      </div>

      <div className="mt-auto flex gap-3 pt-6">
        <Button variant="outline" onClick={onBackToReview} className="flex-1">Back</Button>
        <Button onClick={handleSubmit} disabled={message.trim().length < 3 || !consent || submitting} className="flex-1">
          {submitting ? <><Loader2 className="size-4 animate-spin" />Sending...</> : "Send feedback"}
        </Button>
      </div>
    </div>
  )
}

function RedirectPopup({
  business, rating, reviewContent, countdown, onConfirm, demo,
}: {
  business: any; rating: number; reviewContent: string; countdown: number; onConfirm: () => void; demo?: boolean
}) {
  useEffect(() => {
    if (reviewContent.trim()) {
      try {
        navigator.clipboard?.writeText(reviewContent.trim())
      } catch {}
    }
  }, [reviewContent])

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center rounded-xl bg-background/90 backdrop-blur-sm animate-fade-in p-4">
      <div className="flex flex-col items-center text-center p-6 max-w-sm rounded-2xl bg-card border border-border shadow-2xl">
        <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500 text-white animate-scale-in shadow-md">
          <Check className="size-7" strokeWidth={3} />
        </div>
        <h2 className="mt-3 text-lg font-bold tracking-tight text-foreground">Review Copied!</h2>

        <div className="mt-3 w-full bg-muted/60 rounded-xl p-3 border border-border/50 text-left space-y-1.5">
          <p className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground text-[9px] font-bold">1</span>
            Draft copied to your clipboard
          </p>
          <p className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground text-[9px] font-bold">2</span>
            On Google, tap &amp; hold in the box and tap <strong>Paste</strong>
          </p>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Opening Google in <span className="font-bold text-foreground tabular-nums">{countdown}s</span>...
        </p>
        <div className="mt-2.5 h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-1000 ease-linear"
            style={{ width: `${((3 - countdown) / 3) * 100}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function DoneStep({
  business,
  demo,
  feedbackId,
  googleUrl,
  reviewContent,
}: {
  business: any
  demo?: boolean
  feedbackId?: string | null
  googleUrl?: string | null
  reviewContent?: string
}) {
  const [copiedAgain, setCopiedAgain] = useState(false)
  const [showWhatsApp, setShowWhatsApp] = useState(false)
  const [waPhone, setWaPhone] = useState("")
  const [waConsent, setWaConsent] = useState(false)
  const [waMarketing, setWaMarketing] = useState(false)
  const [waSaving, setWaSaving] = useState(false)
  const [waDone, setWaDone] = useState(false)

  const waNumber = String(business?.whatsappNumber || business?.displayPhoneNumber || "").replace(/\D/g, "")
  const waChatUrl = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(
        `Hi ${business?.name || "there"}, I just shared feedback and would like to stay in touch.`,
      )}`
    : ""

  async function submitWhatsAppOptIn() {
    if (!business?.slug) return
    if (!waPhone.trim()) {
      toast.error("Enter your WhatsApp number")
      return
    }
    if (!waConsent) {
      toast.error("Please confirm you want WhatsApp messages from this business")
      return
    }
    setWaSaving(true)
    try {
      await api.v2.whatsapp.publicOptIn({
        businessSlug: business.slug,
        phone: waPhone.trim(),
        consent: true,
        marketingConsent: waMarketing,
        ...(feedbackId ? { feedbackId } : {}),
        source: "feedback_page",
        referrer: "feedback_done_step",
      })
      setWaDone(true)
      toast.success("WhatsApp updates enabled")
    } catch (err: any) {
      toast.error(err?.message || "Could not save WhatsApp consent")
    } finally {
      setWaSaving(false)
    }
  }

  const handleCopyAgain = () => {
    if (reviewContent?.trim()) {
      try {
        navigator.clipboard?.writeText(reviewContent.trim())
        setCopiedAgain(true)
        toast.success("Review copied to clipboard!")
        setTimeout(() => setCopiedAgain(false), 2000)
      } catch {}
    }
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center space-y-4 py-4 animate-fade-in">
      <div className="relative flex size-20 items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-primary/10 animate-ping opacity-30" />
        <div className="relative flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/5 border-2 border-primary/30">
          <Check className="size-9 text-primary" strokeWidth={2.5} />
        </div>
      </div>
      <div className="space-y-2 animate-fade-in-up">
        <h2 className="text-2xl font-extrabold tracking-tight text-foreground">You're amazing!</h2>
        <p className="text-sm text-muted-foreground text-pretty max-w-xs mx-auto leading-relaxed">
          {demo ? "This is a preview of how your customers will see the review flow." : `Your honest review helps ${business.name} grow and helps future customers make better decisions.`}
        </p>
      </div>
      {!demo && (
        <>
          <div className="flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary animate-fade-in-up" style={{ animationDelay: "150ms" }}>
            <Check className="size-3.5" />
            Google review tab opened
          </div>
          <div className="flex gap-1 animate-fade-in-up" style={{ animationDelay: "250ms" }}>
            {[1, 2, 3, 4, 5].map((s) => (
              <svg key={s} className="size-5 fill-amber-400 text-amber-400" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            ))}
          </div>
          <div className="mt-4 animate-fade-in-up" style={{ animationDelay: "450ms" }}>
            <p className="text-[11px] text-muted-foreground leading-relaxed max-w-xs mx-auto">
              If you've reviewed this place before — you can{' '}
              <a
                href="https://support.google.com/maps/answer/6230175"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 hover:text-primary/80"
              >
                edit your existing review
              </a>
              {' '}on Google to reflect your new experience instead of posting a second one.
            </p>
          </div>

          {!demo && googleUrl && (
            <div className="w-full max-w-xs space-y-2 pt-3 animate-fade-in-up" style={{ animationDelay: "550ms" }}>
              <Button
                onClick={() => window.open(googleUrl, "_blank", "noopener,noreferrer")}
                className="w-full gap-2 bg-gradient-to-r from-primary to-primary/90 text-primary-foreground shadow-md hover:shadow-lg"
              >
                <ExternalLink className="size-4" />
                Open Google Reviews Tab
              </Button>
              {reviewContent && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyAgain}
                  className="w-full gap-2 text-xs"
                >
                  {copiedAgain ? <Check className="size-3.5 text-emerald-500" /> : <PenLine className="size-3.5" />}
                  {copiedAgain ? "Copied to Clipboard!" : "Copy Review Text Again"}
                </Button>
              )}
            </div>
          )}

          <div className="w-full max-w-xs text-left animate-fade-in-up" style={{ animationDelay: "650ms" }}>
            {waDone ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <Check className="mr-1 inline size-3.5" />
                WhatsApp updates enabled for {business.name}.
              </div>
            ) : showWhatsApp ? (
              <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div>
                  <p className="text-sm font-semibold text-foreground">Get updates on WhatsApp</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    Optional. {business.name} can reply about this feedback and send the updates you
                    agree to. Message frequency varies. Reply STOP to opt out.
                  </p>
                  {waChatUrl && (
                    <a
                      href={waChatUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-[11px] font-medium text-primary underline"
                    >
                      Prefer to message {business.name} first? Open WhatsApp
                    </a>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wa-phone" className="text-xs">WhatsApp number</Label>
                  <Input
                    id="wa-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder={phonePlaceholder(business?.country, true)}
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>
                <label className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--primary)]"
                    checked={waConsent}
                    onChange={(e) => setWaConsent(e.target.checked)}
                  />
                  <span>
                    I agree to receive WhatsApp messages from {business.name} about my feedback,
                    service updates, and review requests.
                  </span>
                </label>
                <label className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--primary)]"
                    checked={waMarketing}
                    onChange={(e) => setWaMarketing(e.target.checked)}
                  />
                  <span>I also agree to receive offers and promotions from {business.name}.</span>
                </label>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={waSaving}
                    onClick={submitWhatsAppOptIn}
                  >
                    {waSaving ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Check className="mr-1 size-3.5" />}
                    Save consent
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={waSaving}
                    onClick={() => setShowWhatsApp(false)}
                  >
                    Not now
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="w-full gap-2 text-xs"
                onClick={() => setShowWhatsApp(true)}
              >
                <MessageSquareHeart className="size-3.5" />
                Get updates on WhatsApp
              </Button>
            )}
          </div>
        </>
      )}
      {demo && (
        <div className="mt-2 space-y-3 animate-fade-in-up" style={{ animationDelay: "200ms" }}>
          <div className="rounded-full border border-primary/20 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary">
            <Check className="size-3.5 inline mr-1" />
            Preview mode — nothing was saved
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-xs mx-auto">
            This was a demo preview. No data was written to the database. Close this tab to return to the dashboard.
          </p>
        </div>
      )}
    </div>
  )
}

function isGoogleUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url)
    const ALLOWED = ["google.com", "g.co", "maps.google.com", "goo.gl"]
    return ALLOWED.some((d) => hostname === d || hostname.endsWith(`.${d}`))
  } catch {
    return false
  }
}
