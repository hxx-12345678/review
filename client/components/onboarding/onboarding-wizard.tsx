"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowRight, ArrowLeft, Check, Copy, Plus, X, Search, MapPin, Star, Loader2, AlertCircle, ChevronDown, QrCode } from "lucide-react"
import QRCode from "qrcode"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { toast } from "sonner"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useBusiness } from "@/lib/business-context"
import { getDefaultCategoryIds, getCustomTopicExampleForIndustry, INDUSTRY_OPTIONS } from "@/lib/industry-categories"
import { guessBrowserCountry } from "@/lib/locale-examples"

const INDUSTRIES: { value: string; label: string; topics: string[] }[] = INDUSTRY_OPTIONS

const STEPS = ["Business", "Google link", "Topics", "Done"]
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api"

// Same verdict the dashboard shows: the server compares against nearby
// businesses of the same type, not against the owner's own name search.
type GapCheck = {
  placeId: string
  gap: string
  gapDeficit: number | null
  competitors: { placeId?: string; name: string; rating: number | null; totalRatings: number | null }[]
  competitorBasis?: string
}

type SearchResult = {
  placeId: string
  name: string
  address: string
  rating: number | null
  totalRatings: number | null
}

type BusinessTypeInference = {
  industry: string
  label: string
  confidence: "high" | "medium" | "low"
  evidence: string[]
  primaryType: string | null
  types: string[]
  defaultCategoryIds: string[]
}

export function OnboardingWizard({ embedded, onComplete }: {
  embedded?: boolean;
  onComplete?: () => void;
}) {
  const router = useRouter()
  const { businesses, canAddBusiness, businessLimit, dismissOnboarding, refreshBusinesses } = useBusiness()
  const [step, setStep] = useState(0)
  const [name, setName] = useState("")
  const [location, setLocation] = useState("")
  const [industry, setIndustry] = useState<string>("")
  // Read after mount so the server render and the first client render match.
  const [browserCountry, setBrowserCountry] = useState<string>("")
  useEffect(() => { setBrowserCountry(guessBrowserCountry()) }, [])
  const [industryInference, setIndustryInference] = useState<BusinessTypeInference | null>(null)
  const [classifying, setClassifying] = useState(false)
  const [enabledCategories, setEnabledCategories] = useState<string[]>([])
  const [googleUrl, setGoogleUrl] = useState("")
  const [googlePlaceId, setGooglePlaceId] = useState("")
  const [topics, setTopics] = useState<string[]>([])
  const [newTopic, setNewTopic] = useState("")

  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [selectedPlace, setSelectedPlace] = useState<SearchResult | null>(null)
  const [showManualInput, setShowManualInput] = useState(false)
  const searchAttempted = useRef(false)
  const [gapCheck, setGapCheck] = useState<GapCheck | null>(null)
  useEffect(() => {
    const id = selectedPlace?.placeId
    if (!id) return
    let cancelled = false
    const unknown: GapCheck = { placeId: id, gap: "Unknown", gapDeficit: null, competitors: [] }
    fetch(`${API_URL}/google-places/health-check?placeId=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return
        setGapCheck(d ? { placeId: id, gap: d.gap || "Unknown", gapDeficit: d.gapDeficit ?? null, competitors: d.competitors || [], competitorBasis: d.competitorBasis } : unknown)
      })
      .catch(() => { if (!cancelled) setGapCheck(unknown) })
    return () => { cancelled = true }
  }, [selectedPlace?.placeId])

  // The business is created only when the owner reaches the final step, so the
  // "all set" screen can show the real, working link and QR code instead of
  // describing something that does not exist yet.
  const [createdBusiness, setCreatedBusiness] = useState<{ id: string; slug: string } | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState("")
  const [createError, setCreateError] = useState("")
  const [copied, setCopied] = useState(false)
  const stepRef = useRef<HTMLDivElement>(null)
  const firstRender = useRef(true)

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined" ? window.location.origin : "")
  ).replace(/\/$/, "")
  const reviewLink = createdBusiness ? `${appUrl}/r/${createdBusiness.slug}` : ""

  const progress = ((step + 1) / STEPS.length) * 100

  // Move focus to the new step so keyboard and screen-reader users are not
  // dropped back at the top of the document on every transition.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    stepRef.current?.focus()
  }, [step])

  useEffect(() => {
    if (!createdBusiness) return
    let cancelled = false
    QRCode.toDataURL(reviewLink, { width: 512, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("")
      })
    return () => {
      cancelled = true
    }
  }, [createdBusiness, reviewLink])

  async function copyReviewLink() {
    if (!reviewLink) return
    try {
      await navigator.clipboard.writeText(reviewLink)
      setCopied(true)
      toast.success("Review link copied")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Could not copy — select the link and copy it manually")
    }
  }

  useEffect(() => {
    if (step === 1 && !searchAttempted.current && !selectedPlace && !showManualInput) {
      const query = [name, location].filter(Boolean).join(" ")
      if (query.length > 2) {
        searchAttempted.current = true
        doSearch(query)
      }
    }
  }, [step])

  function applyIndustry(nextIndustry: string, opts?: { name?: string; defaultCategoryIds?: string[] }) {
    const option = INDUSTRY_OPTIONS.find((item) => item.value === nextIndustry)
    setIndustry(nextIndustry)
    setTopics(option?.topics || [])
    setEnabledCategories(
      opts?.defaultCategoryIds && opts.defaultCategoryIds.length > 0
        ? opts.defaultCategoryIds
        : getDefaultCategoryIds(nextIndustry, {
            name: opts?.name || selectedPlace?.name || name,
            promptTopics: option?.topics || [],
          }),
    )
  }

  function chooseIndustry(nextIndustry: string) {
    setIndustryInference(null)
    applyIndustry(nextIndustry)
  }

  function next() {
    if (step === 0) {
      if (name.trim().length < 2) {
        toast.error("Enter your business name to continue")
        return
      }
      setStep(1)
      return
    }
    if (step === 1) {
      if (classifying) {
        toast.error("Hold on — we're still detecting your business type")
        return
      }
      if (!industry) {
        toast.error("Choose your business type to continue")
        return
      }
      if (!googleUrl.trim() && !selectedPlace) {
        toast.error("Select your Google listing or paste your review link to continue")
        return
      }
      setStep(2)
      return
    }
    if (step === 2) void createBusiness()
  }

  function addTopic() {
    const t = newTopic.trim()
    if (t && !topics.includes(t)) {
      setTopics((prev) => [...prev, t])
      setNewTopic("")
    }
  }

  async function doSearch(query: string) {
    setSearching(true)
    setSearchResults([])
    try {
      const res = await api.googlePlaces.search(query)
      setSearchResults(res.results)
    } catch (err: any) {
      toast.error(err.message || "Search failed")
    } finally {
      setSearching(false)
    }
  }

  async function selectListing(place: SearchResult) {
    setSelectedPlace(place)
    setGooglePlaceId(place.placeId)
    setGoogleUrl(`https://search.google.com/local/writereview?placeid=${place.placeId}`)
    setIndustryInference(null)
    setClassifying(true)
    try {
      const result = await api.googlePlaces.classify(place.placeId)
      setIndustryInference(result)
      applyIndustry(result.industry, {
        name: result.name || place.name,
        defaultCategoryIds: result.defaultCategoryIds,
      })
    } catch (err: any) {
      // Auto-detection is a convenience, never a blocker. The selector below
      // lets the owner choose manually when Places data is incomplete.
      toast.error(err.message || "Could not detect business type — choose it below")
    } finally {
      setClassifying(false)
    }
  }

  function clearSelection() {
    setSelectedPlace(null)
    setGooglePlaceId("")
    setGoogleUrl("")
  }

  function switchToManual() {
    setShowManualInput(true)
    clearSelection()
  }

  const [finishing, setFinishing] = useState(false)
  const [duplicateWarning, setDuplicateWarning] = useState<{ matchType: string; business: any; isOwnBusiness: boolean } | null>(null)

  async function createBusiness() {
    if (finishing) return
    if (!industry) {
      setStep(1)
      toast.error("Choose a business type so we can ask the right feedback questions")
      return
    }
    if (!name.trim()) {
      setStep(0)
      toast.error("Enter your business name")
      return
    }
    setFinishing(true)
    setCreateError("")
    try {
      // Pre-check duplicate via PlaceID to give friendly UX before 409
      if (googlePlaceId.trim()) {
        try {
          const dup = await api.businesses.checkDuplicate({ placeId: googlePlaceId.trim(), name: name.trim(), location: location.trim() })
          if (dup.matches && dup.matches.length > 0) {
            const m = dup.matches[0]
            if (m.matchType === "exact_placeid") {
              setDuplicateWarning(m)
              return
            }
          }
        } catch {
          // The duplicate pre-check is advisory only; creation below is the
          // authoritative guard and still returns a 409 if the listing is taken.
        }
      }
      const res = await api.businesses.create({
        name: name.trim(),
        industry,
        googleReviewUrl: googleUrl.trim() || undefined,
        googlePlaceId: googlePlaceId.trim() || undefined,
        location: location.trim() || undefined,
        // These are question prompts ("What stood out?"), not dish names.
        // Signature dishes are added in dashboard settings.
        customReviewTopics: topics,
        // Explicit defaults preserve the inferred profile's opt-ins (for
        // example Drinks & Bar for a listing Google types as a bar).
        enabledCategories,
      })
      const created = res?.business
      if (!created?.id || !created?.slug) {
        throw new Error("The business was created but no link came back. Reload the dashboard to continue.")
      }
      setCreatedBusiness({ id: created.id, slug: created.slug })
      setDuplicateWarning(null)
      setStep(3)
      toast.success("Business added")
      // Update the shared business context now that the business exists.
      // Without this, every dashboard link (e.g. "Get printable QR") is
      // redirected back to /onboarding by BusinessGuard, and the owner is
      // asked to set the business up again - which then trips the
      // "You already have this business" duplicate warning.
      // /onboarding no longer redirects based on businesses created during
      // the wizard, so the success step stays visible.
      await refreshBusinesses()
    } catch (err: any) {
      // Handle backend duplicate guard (409 with code)
      if (err?.code === "PLACEID_ALREADY_OWNED_BY_YOU" || err?.code === "PLACEID_ALREADY_CLAIMED" || err?.status === 409) {
        toast.error(err.message)
        // Try to surface which business conflicts
        try {
          const dup = await api.businesses.checkDuplicate({ placeId: googlePlaceId.trim() })
          if (dup.matches?.[0]) setDuplicateWarning(dup.matches[0])
        } catch {
          // Showing the conflict is optional; the toast already explains it.
        }
      } else {
        const message = err?.message || "Could not create your business. Check your connection and try again."
        setCreateError(message)
        toast.error(message)
      }
    } finally {
      setFinishing(false)
    }
  }

  async function goToDashboard() {
    if (onComplete) {
      onComplete()
      return
    }
    await refreshBusinesses()
    router.push("/dashboard")
  }

  // The plan-limit screen must never replace the success step right after the
  // owner created their business: the list is refreshed at that point and the
  // free plan allows only one business.
  if (!createdBusiness && !canAddBusiness && businesses.length > 0) {
    return (
      <div className={cn("mx-auto flex min-w-0 w-full max-w-xl flex-col overflow-hidden", embedded ? "py-2" : "min-h-screen px-4 py-8 sm:px-6")}>
        {!embedded && (
          <div className="flex items-center justify-between">
            <Link href="/" aria-label="BEYONDVYU home">
              <Logo />
            </Link>
          </div>
        )}
        <div className="mt-16 flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
            <AlertCircle className="size-7" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">Plan limit reached</h1>
          <p className="mt-2 text-muted-foreground">
            Your current plan allows {businessLimit} business{businessLimit !== 1 ? "es" : ""}. You&apos;ve used all {businessLimit}.
          </p>
          {businesses.length > businessLimit && (
            <p className="mt-1 text-sm text-muted-foreground">
              You have {businesses.length} businesses but your plan only covers {businessLimit}. Delete some businesses or upgrade to add more.
            </p>
          )}
          <div className="mt-8 flex gap-3">
            <Link href="/dashboard">
              <Button variant="outline">Go to dashboard</Button>
            </Link>
            <Link href="/dashboard/billing">
              <Button>Upgrade plan</Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("mx-auto flex min-w-0 w-full max-w-xl flex-col overflow-hidden", embedded ? "py-2" : "min-h-screen px-4 py-8 sm:px-6")}>
      {!embedded && (
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="BEYONDVYU home">
            <Logo />
          </Link>
          <button
            type="button"
            onClick={() => {
              dismissOnboarding();
              router.push("/dashboard");
            }}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Skip for now
          </button>
        </div>
      )}

      <div className="mt-8">
        <p className="sr-only" aria-live="polite">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Step {step + 1} of {STEPS.length}
          </span>
          <span>{STEPS[step]}</span>
        </div>
        <Progress value={progress} className="mt-2" />
      </div>

      <div ref={stepRef} tabIndex={-1} className="mt-10 flex-1 outline-none">
        {step === 0 && (
          <StepShell title="Tell us about your business" subtitle="We'll use this to find your public Google review link automatically.">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="biz-name">Business name</Label>
                <Input
                  id="biz-name"
                  autoFocus
                  placeholder="e.g. Brightsmile Dental Studio"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && next()}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="biz-location">
                  City, State
                  <span className="ml-2 text-xs font-normal text-muted-foreground">(helps us find your exact listing)</span>
                </Label>
                <Input
                  id="biz-location"
                  placeholder="e.g. Austin, TX"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && next()}
                />
              </div>
            </div>
          </StepShell>
        )}

        {step === 1 && (
          <StepShell
            title="Add your Google review link"
            subtitle="Select your business so we can add its public review link. This does not connect Google Business Profile or request ownership access; you can connect GBP separately in Settings."
          >
            {selectedPlace ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 p-4">
                  <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300">
                    <Check className="size-5" />
                    <span className="font-medium">Google listing selected</span>
                  </div>
                  <div className="mt-3 flex items-start gap-3 rounded-lg border border-border bg-card p-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <MapPin className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground">{selectedPlace.name}</p>
                      <p className="text-sm text-muted-foreground">{selectedPlace.address}</p>
                      {selectedPlace.rating && (
                        <div className="mt-1 flex items-center gap-1.5 text-sm">
                          <Star className="size-4 fill-amber-400 text-amber-400" />
                          <span className="font-medium text-foreground">{selectedPlace.rating}</span>
                          {selectedPlace.totalRatings && (
                            <span className="text-muted-foreground">({selectedPlace.totalRatings} reviews)</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Your Google review URL will be: <code className="rounded bg-muted px-1 py-0.5 font-mono">https://search.google.com/local/writereview?placeid={selectedPlace.placeId.slice(0, 8)}...</code>
                </p>
                {/* ── Google Review Gap preview — pain visualization at signup ── */}
                {(() => {
                  const check = gapCheck && gapCheck.placeId === selectedPlace.placeId ? gapCheck : null;
                  const rivals = check ? check.competitors.slice(0, 3) : [];
                  const deficit = check ? check.gapDeficit : null;
                  const gap = check ? check.gap : "checking…";
                  const gapClass = gap === "High" ? "text-red-600" : gap === "Medium" ? "text-amber-600" : gap === "Low" ? "text-emerald-600" : "text-muted-foreground";
                  return (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm">
                      <p className="font-semibold">Your Google Review Gap: <span className={gapClass}>{gap === "Unknown" ? "shown on your dashboard" : gap}</span></p>
                      <p className="mt-1 text-xs text-muted-foreground">Your rating: <strong className="text-foreground">{selectedPlace.rating ?? "—"}</strong> · Your reviews: <strong className="text-foreground">{selectedPlace.totalRatings?.toLocaleString() ?? "—"}</strong></p>
                      {rivals.length > 0 && (
                        <div className="mt-2 space-y-1">
                          <p className="text-xs font-medium">Nearby {check?.competitorBasis || "competitors"}:</p>
                          {rivals.map((r) => (
                            <p key={r.placeId || r.name} className="text-xs text-muted-foreground">{r.name} — <strong className="text-foreground">{r.rating}</strong> / {r.totalRatings?.toLocaleString()} reviews</p>
                          ))}
                        </div>
                      )}
                      {deficit != null && deficit > 0 && (
                        <p className="mt-2 text-xs">Invite reviews steadily from genuine customers, from each person&apos;s own device. Google does not publish a safe numeric rate; it targets unusual volumes or patterns. Never batch requests, offer incentives, or gate negative feedback.</p>
                      )}
                    </div>
                  );
                })()}
                <Button variant="ghost" size="sm" onClick={clearSelection} className="text-xs text-muted-foreground">
                  Change selection
                </Button>
              </div>
            ) : showManualInput ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-teal-500/20 bg-teal-500/5 p-4 text-sm text-teal-800 dark:text-teal-200">
                  <p className="font-semibold mb-1">Paste your Google review URL</p>
                  <p className="text-xs text-muted-foreground">
                    Find it in your Google Business Profile dashboard under &ldquo;Get more reviews&rdquo;.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="google-url" className="font-semibold">Google Review URL</Label>
                  <Input
                    id="google-url"
                    autoFocus
                    placeholder="https://g.page/r/YOUR_BUSINESS_CUID/review"
                    value={googleUrl}
                    onChange={(e) => setGoogleUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && next()}
                  />
                </div>
                <Button variant="link" size="sm" onClick={() => { setShowManualInput(false); searchAttempted.current = false; }} className="text-xs">
                  Try auto-search instead
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3 text-sm">
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Searching for: <strong className="text-foreground">{[name, location].filter(Boolean).join(", ")}</strong>
                  </span>
                </div>

                {searching && (
                  <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
                    <Loader2 className="size-5 animate-spin" />
                    <span>Searching Google...</span>
                  </div>
                )}

                {!searching && searchResults.length === 0 && !searchAttempted.current && (
                  <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
                    <Loader2 className="size-5 animate-spin" />
                    <span>Preparing search...</span>
                  </div>
                )}

                {!searching && searchResults.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Select your business:</p>
                    {searchResults.map((place) => (
                      <button
                        key={place.placeId}
                        type="button"
                        onClick={() => selectListing(place)}
                        className="w-full rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <MapPin className="size-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-foreground">{place.name}</p>
                            <p className="text-sm text-muted-foreground">{place.address}</p>
                            {place.rating && (
                              <div className="mt-1 flex items-center gap-1.5 text-sm">
                                <Star className="size-4 fill-amber-400 text-amber-400" />
                                <span className="font-medium text-foreground">{place.rating}</span>
                                {place.totalRatings && (
                                  <span className="text-muted-foreground">({place.totalRatings} reviews)</span>
                                )}
                              </div>
                            )}
                          </div>
                          <ChevronDown className="size-5 -rotate-90 text-muted-foreground shrink-0 mt-2" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {!searching && searchResults.length === 0 && searchAttempted.current && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-medium text-amber-800 dark:text-amber-200">No results found</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          We couldn&apos;t find a matching Google listing. Try entering your URL manually.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {!searching && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const query = [name, location].filter(Boolean).join(" ")
                        if (query.length > 2) {
                          searchAttempted.current = true
                          doSearch(query)
                        }
                      }}
                      className="text-xs text-primary underline-offset-2 hover:underline"
                    >
                      Search again
                    </button>
                    <span className="mx-2 text-xs text-muted-foreground">or</span>
                    <button
                      type="button"
                      onClick={switchToManual}
                      className="text-xs text-primary underline-offset-2 hover:underline"
                    >
                      Enter URL manually
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 space-y-3 border-t border-border pt-5">
              <div>
                <Label htmlFor="biz-type">Business type</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  This decides which feedback questions your customers see. We suggest it from your Google
                  listing, and you can correct it here or later in Settings.
                </p>
              </div>

              {classifying && (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Detecting business type from Google…
                </div>
              )}

              {!classifying && industryInference && industry === industryInference.industry && (
                <div className="rounded-lg border border-teal-500/25 bg-teal-500/5 px-3 py-2 text-xs">
                  <p className="font-medium text-teal-800 dark:text-teal-200">
                    Suggested: {industryInference.label} · {industryInference.confidence} confidence
                  </p>
                  {industryInference.evidence.length > 0 && (
                    <p className="mt-1 text-muted-foreground">
                      {industryInference.evidence.join(" · ")}
                    </p>
                  )}
                </div>
              )}

              <select
                id="biz-type"
                value={industry}
                onChange={(e) => chooseIndustry(e.target.value)}
                disabled={classifying}
                className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="" disabled>Select your business type</option>
                {INDUSTRY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {industryInference && industry !== industryInference.industry && (
                <p className="text-xs text-muted-foreground">
                  Using your correction instead of the Google suggestion. You can change this anytime.
                </p>
              )}
            </div>
          </StepShell>
        )}

        {step === 2 && (
          <StepShell title="What should we ask your guests?" subtitle="Topics guests can tap after their visit. Add or remove any — these shape the review flow for your business.">
            <div>
              <Label>Review topics</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                These prompts jog your guests&apos; memory about the parts of the visit that matter most.
                You can add your own and fine-tune the option groups later in Settings.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {topics.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground"
                  >
                    {t}
                    <button
                      type="button"
                      onClick={() => setTopics((prev) => prev.filter((x) => x !== t))}
                      aria-label={`Remove ${t}`}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Input
                  placeholder={`Add a topic (e.g. ${getCustomTopicExampleForIndustry(industry, browserCountry || "US").split(",")[0].replace(/"/g, "").trim()})`}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTopic())}
                />
                <Button type="button" variant="outline" size="icon" onClick={addTopic} aria-label="Add topic">
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          </StepShell>
        )}

        {step === 3 && (
          <StepShell
            title={createdBusiness ? "Your review page is live" : "Finish setting up"}
            subtitle={
              createdBusiness
                ? "This is the page your guests reach from the QR code. Test it once yourself before printing or sharing."
                : "We could not create the business yet. Your details are still here — try again."
            }
          >
            {createError && !createdBusiness && (
              <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4" role="alert">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <div>
                    <p className="text-sm font-medium text-destructive">Business not created</p>
                    <p className="mt-1 text-xs text-muted-foreground">{createError}</p>
                  </div>
                </div>
                <Button className="mt-3" size="sm" onClick={createBusiness} disabled={finishing}>
                  {finishing ? <><Loader2 className="size-4 animate-spin" /> Trying...</> : "Try again"}
                </Button>
              </div>
            )}

            {createdBusiness && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex items-center gap-3">
                    <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Check className="size-5" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{name || "Your business"}</p>
                      {location && <p className="text-sm text-muted-foreground">{location}</p>}
                      <p className="text-sm text-muted-foreground">
                        {INDUSTRIES.find((i) => i.value === industry)?.label ?? "Business"}
                      </p>
                    </div>
                  </div>
                  <ul className="mt-5 space-y-2 text-sm text-muted-foreground">
                    <li className="flex items-center gap-2">
                      <Check className="size-4 text-primary" /> {topics.length} customer prompt{topics.length === 1 ? "" : "s"} saved
                    </li>
                    <li className="flex items-center gap-2">
                      {googleUrl.trim() || googlePlaceId.trim() ? (
                        <>
                          <Check className="size-4 text-primary" /> Google review link saved
                        </>
                      ) : (
                        <>
                          <AlertCircle className="size-4 text-amber-500" /> No Google review link yet — add one in Settings
                        </>
                      )}
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                    <div className="flex size-[132px] shrink-0 items-center justify-center rounded-xl border border-border bg-white p-2">
                      {qrDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={qrDataUrl}
                          alt={`QR code that opens the review page for ${name || "your business"}`}
                          width={116}
                          height={116}
                          className="size-[116px]"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-center text-[11px] text-muted-foreground">
                          <QrCode className="size-6" />
                          Creating QR…
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <Label htmlFor="review-link">Your review link</Label>
                      <div className="flex gap-2">
                        <Input id="review-link" readOnly value={reviewLink} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                        <Button type="button" variant="outline" size="icon" onClick={copyReviewLink} aria-label="Copy review link">
                          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Download the QR from the dashboard once you have chosen your table cards.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button render={<Link href={`/r/${createdBusiness.slug}?demo=false`} target="_blank" rel="noopener noreferrer" />} nativeButton={false} variant="outline" size="sm">
                          Open guest page
                        </Button>
                        <Button render={<Link href="/dashboard/qr" />} nativeButton={false} variant="ghost" size="sm">
                          Get printable QR
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </StepShell>
        )}
      </div>

      <div className={cn("flex items-center justify-between", embedded ? "mt-6" : "mt-8")}>
        <Button
          variant="ghost"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || !!createdBusiness}
          className={step === 0 || createdBusiness ? "invisible" : ""}
        >
          <ArrowLeft className="size-4" />
          Back
        </Button>
        {step < 2 ? (
          <Button onClick={next}>
            Continue
            <ArrowRight className="size-4" />
          </Button>
        ) : step === 2 ? (
          duplicateWarning?.isOwnBusiness ? (
            // The owner already has this business: sending them through
            // "Create" again can only fail. Offer the useful action instead.
            <Button onClick={goToDashboard}>
              Open this business <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button onClick={next} disabled={finishing} aria-busy={finishing}>
              {finishing ? <><Loader2 className="size-4 animate-spin" /> Creating...</> : <>Create business <ArrowRight className="size-4" /></>}
            </Button>
          )
        ) : createdBusiness ? (
          <Button onClick={goToDashboard}>
            {embedded ? "Done" : "Go to dashboard"} <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button onClick={createBusiness} disabled={finishing} aria-busy={finishing}>
            {finishing ? <><Loader2 className="size-4 animate-spin" /> Creating...</> : "Try again"}
          </Button>
        )}
      </div>
      {duplicateWarning && (
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                {duplicateWarning.isOwnBusiness ? "You already have this business" : "This Google location is already registered"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {duplicateWarning.isOwnBusiness
                  ? `You already have "${duplicateWarning.business.name}" with the same Google Place ID. Please use the existing business or change the Google listing.`
                  : `"${duplicateWarning.business.name}" with this Google Place ID is already registered by another account. If this is your business on Google, connect your Google Business Profile in Settings to request ownership.`}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {duplicateWarning.isOwnBusiness ? (
                  <Button size="sm" onClick={goToDashboard}>
                    Open this business
                  </Button>
                ) : (
                  <Link href="/dashboard/settings"><Button size="sm">Go to Settings</Button></Link>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // Clearing the listing is what actually unblocks the
                    // wizard; just hiding the warning would re-trigger it on
                    // the next Create click.
                    setDuplicateWarning(null)
                    setSelectedPlace(null)
                    setGooglePlaceId("")
                    setGoogleUrl("")
                    setStep(1)
                  }}
                >
                  Use a different Google listing
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StepShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div>
      <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
      <p className="mt-2 text-pretty leading-relaxed text-muted-foreground">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </div>
  )
}
