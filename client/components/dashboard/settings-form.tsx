"use client"

import { useState, useEffect, useRef } from "react"
import { Save, ShieldCheck, Lock, MessageSquare, Mail, Palette, Eye, AlertTriangle, CheckCircle2, Upload, X, Loader2, Globe, RefreshCw, Trash2, Search, MapPin, Star, Plus, ListChecks } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"
import { api } from "@/lib/api"
import { useBusiness } from "@/lib/business-context"
import { useAuth } from "@/lib/auth-context"
import {
  getCategoriesForIndustry,
  getDefaultCategoryIds,
  getEffectiveCategoryIds,
  getIndustryLabel,
  getSignatureItems,
  getCustomTopicExampleForIndustry,
  INDUSTRY_OPTIONS,
} from "@/lib/industry-categories"
import { phonePlaceholder } from "@/lib/locale-examples"

/**
 * Extracts a direct image URL from various URL formats.
 * Handles Google imgres, Pinterest, Bing, and other search result pages
 * that wrap the actual image URL in query parameters.
 */
function extractImageUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return ""

  try {
    const parsed = new URL(trimmed)

    // Google imgres format: https://www.google.com/imgres?imgurl=ENCODED_URL
    if (parsed.hostname.includes("google.") && parsed.pathname.includes("/imgres")) {
      const imgurl = parsed.searchParams.get("imgurl")
      if (imgurl) return decodeURIComponent(imgurl)
    }

    // Google search with tbm=isch (image search) — extract from imgurl param
    if (parsed.hostname.includes("google.") && parsed.searchParams.get("tbm") === "isch") {
      const imgurl = parsed.searchParams.get("imgurl")
      if (imgurl) return decodeURIComponent(imgurl)
    }

    // Pinterest pin format: extract from pin image URL
    if (parsed.hostname.includes("pinterest.") && parsed.pathname.includes("/pin/")) {
      // Pinterest pins have the image in the page, return original for now
      return trimmed
    }

    // If it already looks like a direct image URL, return as-is
    if (/\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?)(\?.*)?$/i.test(parsed.pathname)) {
      return trimmed
    }

    // Common image CDNs that use non-extension paths
    if (
      parsed.hostname.includes("images.unsplash.com") ||
      parsed.hostname.includes("cdn.") ||
      parsed.hostname.includes("storage.googleapis.com") ||
      parsed.hostname.includes("raw.githubusercontent.com")
    ) {
      return trimmed
    }

    // Return as-is — let the browser attempt to load it
    return trimmed
  } catch {
    // Not a valid URL, return as-is
    return trimmed
  }
}

/**
 * Validates if a URL looks like it could be a direct image link
 * (as opposed to a search results page or HTML page).
 */
function getImageUrlStatus(url: string): { valid: boolean; message: string; extracted?: string } {
  const trimmed = url.trim()
  if (!trimmed) return { valid: true, message: "" }

  const extracted = extractImageUrl(trimmed)
  const isDirectImage = /\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?)(\?.*)?$/i.test(extracted)

  // Check if it was extracted from a wrapper URL
  if (extracted !== trimmed) {
    return {
      valid: true,
      message: `Auto-extracted image URL from search page`,
      extracted,
    }
  }

  if (isDirectImage) {
    return { valid: true, message: "Direct image URL detected" }
  }

  // Could be a CDN without extension — allow it but warn
  return {
    valid: true,
    message: "Make sure this is a direct link to an image file (PNG, JPG, SVG, etc.), not a web page",
  }
}

export function SettingsForm({ business }: { business: any }) {
  const { user } = useAuth()
  const [name, setName] = useState(business?.name || "")
  const [industry, setIndustry] = useState(business?.industry || "OTHER")
  const [promptTopics, setPromptTopics] = useState<string[]>(() => getSignatureItems(business?.promptTopics || []))
  const [newTopic, setNewTopic] = useState("")
  const [enabledCategories, setEnabledCategories] = useState<string[]>(() =>
    getEffectiveCategoryIds(business?.industry || "OTHER", business?.enabledCategories || [], {
      name: business?.name,
      promptTopics: business?.promptTopics,
    }),
  )
  const [customReviewTopics, setCustomReviewTopics] = useState<string[]>(business?.customReviewTopics || [])
  const [newReviewTopic, setNewReviewTopic] = useState("")
  const [googleUrl, setGoogleUrl] = useState(business?.googleReviewUrl || "")
  const [googlePlaceId, setGooglePlaceId] = useState(business?.googlePlaceId || "")
  const [location, setLocation] = useState(business?.location || "")
  const [phoneNumber, setPhoneNumber] = useState(business?.phoneNumber || "")
  const [website, setWebsite] = useState(business?.website || "")
  const [emailTemplate, setEmailTemplate] = useState(business?.emailTemplate || "")
  const [smsTemplate, setSmsTemplate] = useState(business?.smsTemplate || "")
  const [notificationEmail, setNotificationEmail] = useState(business?.notificationEmail || "")
  const [savingNotification, setSavingNotification] = useState(false)
  const emailTemplateRef = useRef<HTMLTextAreaElement>(null)
  const smsTemplateRef = useRef<HTMLTextAreaElement>(null)
  // Branding
  const [logoUrl, setLogoUrl] = useState(business?.logoUrl || "")
  const [primaryColor, setPrimaryColor] = useState(business?.primaryColor || "#1c3a35")
  const [bgColor, setBgColor] = useState(business?.backgroundColor || "#ffffff")
  const [splashTagline, setSplashTagline] = useState(business?.splashTagline || "")
  const [showPoweredBy, setShowPoweredBy] = useState(business?.showPoweredBy !== false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  // Google listing search
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [selectedPlace, setSelectedPlace] = useState<any>(null)
  const [showManualGoogleFields, setShowManualGoogleFields] = useState(false)
  // Currently-saved listing (so users can SEE what's connected, not just search blind)
  const [currentListing, setCurrentListing] = useState<any>(null)
  const [replacing, setReplacing] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const pid = business?.googlePlaceId
    if (!pid) {
      setCurrentListing(null)
      return
    }
    let cancelled = false
    api.googlePlaces.details(pid)
      .then((d) => { if (!cancelled) setCurrentListing(d) })
      .catch(() => { if (!cancelled) setCurrentListing(null) })
    return () => { cancelled = true }
  }, [business?.id, business?.googlePlaceId])

  // Re-sync review-option config when the dashboard switches businesses.
  useEffect(() => {
    if (!business?.id) return
    setPromptTopics(getSignatureItems(business.promptTopics || []))
    setCustomReviewTopics(business.customReviewTopics || [])
    setNewTopic("")
    setNewReviewTopic("")
    setEnabledCategories(
      getEffectiveCategoryIds(business.industry || "OTHER", business.enabledCategories || [], {
        name: business.name,
        promptTopics: business.promptTopics,
      }),
    )
    // Only re-run when the selected business or its allotted industry changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business?.id, business?.industry])

  function toggleCategory(categoryId: string) {
    setEnabledCategories((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId],
    )
  }

  function changeIndustry(nextIndustry: string) {
    setIndustry(nextIndustry)
    // Category ids are industry-scoped. Reset to safe defaults immediately so
    // the owner never saves a stale selection from the previous profile.
    setEnabledCategories(
      getDefaultCategoryIds(nextIndustry, {
        name,
        promptTopics,
      }),
    )
  }

  function addReviewTopic() {
    const label = newReviewTopic.trim().replace(/\s+/g, " ")
    if (label.length < 2) return
    if (customReviewTopics.some((topic) => topic.toLowerCase() === label.toLowerCase())) {
      setNewReviewTopic("")
      return
    }
    setCustomReviewTopics((prev) => [...prev, label].slice(0, 20))
    setNewReviewTopic("")
  }

  async function doSearch(query: string) {
    if (!query || query.length < 2) return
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

  function selectListing(place: any) {
    setSelectedPlace(place)
    setGooglePlaceId(place.placeId)
    setGoogleUrl(`https://search.google.com/local/writereview?placeid=${place.placeId}`)
    setShowManualGoogleFields(false)
    setReplacing(false)
  }

  function clearSelection() {
    setSelectedPlace(null)
    setGooglePlaceId("")
    setGoogleUrl("")
  }

  async function save() {
    if (!business?.id) return
    if (enabledCategories.length === 0) {
      toast.error("Select at least one review category")
      return
    }
    setSaving(true)
    try {
      // Extract actual image URL from search page URLs
      const finalLogoUrl = extractImageUrl(logoUrl)

      // When googlePlaceId is set, auto-derive googleReviewUrl from it
      // unless the URL already contains the placeId (custom override)
      const finalGoogleUrl = googlePlaceId && (!googleUrl || !googleUrl.includes(googlePlaceId))
        ? `https://search.google.com/local/writereview?placeid=${googlePlaceId}`
        : googleUrl

      await api.businesses.update(business.id, {
        name,
        industry,
        promptTopics,
        enabledCategories,
        customReviewTopics,
        googleReviewUrl: finalGoogleUrl || undefined,
        googlePlaceId: googlePlaceId || undefined,
        location: location || undefined,
        phoneNumber: phoneNumber || undefined,
        website: website || undefined,
        // Send the actual value (including ""): an empty template means "use
        // the default", so clearing the field must clear the saved template.
        emailTemplate,
        smsTemplate,
        // Branding
        logoUrl: finalLogoUrl || undefined,
        primaryColor: primaryColor || undefined,
        backgroundColor: bgColor || undefined,
        splashTagline: splashTagline || undefined,
        showPoweredBy,
      })
      toast.success("Settings saved")
      setReplacing(false)
      if (googlePlaceId) {
        api.googlePlaces.details(googlePlaceId).then(setCurrentListing).catch(() => {})
      } else {
        setCurrentListing(null)
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save settings")
    } finally {
      setSaving(false)
    }
  }

  async function saveTemplates() {
    if (!business?.id) return
    setSaving(true)
    try {
      await api.businesses.update(business.id, { emailTemplate, smsTemplate })
      toast.success("Review request templates saved")
    } catch (err: any) {
      toast.error(err.message || "Failed to save templates")
    } finally {
      setSaving(false)
    }
  }

  async function saveNotificationEmail() {
    if (!business?.id) return
    const trimmed = notificationEmail.trim()
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error("Enter a valid email address")
      return
    }
    setSavingNotification(true)
    try {
      await api.businesses.update(business.id, { notificationEmail: trimmed })
      toast.success(trimmed ? "Private feedback will be sent to this address" : "Using your account email")
    } catch (err: any) {
      toast.error(err.message || "Failed to save")
    } finally {
      setSavingNotification(false)
    }
  }

  /** Insert a placeholder at the cursor instead of making owners retype it. */
  function insertPlaceholder(kind: "email" | "sms", token: string) {
    const isEmail = kind === "email"
    const el = isEmail ? emailTemplateRef.current : smsTemplateRef.current
    const value = isEmail ? emailTemplate : smsTemplate
    const max = isEmail ? 500 : 300
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = (value.slice(0, start) + token + value.slice(end)).slice(0, max)
    if (isEmail) setEmailTemplate(next)
    else setSmsTemplate(next)
    requestAnimationFrame(() => {
      if (!el) return
      el.focus()
      const pos = Math.min(start + token.length, next.length)
      el.setSelectionRange(pos, pos)
    })
  }

  // Sample values for the template preview (static, so server and client render the same).
  const sampleBusinessName = business?.name || "Your business"
  const sampleReviewUrl = "https://beyondvyu.com/r/your-business"
  function previewOf(template: string, fallback: string) {
    return (template.trim() || fallback)
      .replace(/\{\{business_name\}\}/g, sampleBusinessName)
      .replace(/\{\{review_url\}\}/g, sampleReviewUrl)
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append("logo", file)
      formData.append("businessId", business?.id || "")
      const token = localStorage.getItem("beyondvyu_token")
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api"}/upload/logo`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Upload failed")
      }
      const data = await res.json()
      setLogoUrl(data.url)
      toast.success("Logo uploaded and optimized")
    } catch (err: any) {
      toast.error(err.message || "Failed to upload logo")
    } finally {
      setUploading(false)
      e.target.value = ""
    }
  }

  // ── Password change (only for non-OAuth users) ───────────────────────────
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmNewPassword, setConfirmNewPassword] = useState("")
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState("")
  const [passwordSuccess, setPasswordSuccess] = useState("")

  async function handleChangePassword() {
    setPasswordError("")
    setPasswordSuccess("")

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters")
      return
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError("New passwords do not match")
      return
    }

    setChangingPassword(true)
    try {
      await api.auth.changePassword({ currentPassword, newPassword })
      setPasswordSuccess("Password updated successfully")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmNewPassword("")
    } catch (err: any) {
      setPasswordError(err.message || "Failed to change password")
    } finally {
      setChangingPassword(false)
    }
  }

  const categoryOptions = getCategoriesForIndustry(industry)
  const categoryHasBar = categoryOptions.some((category) => category.id === "drinks")

  return (
    <div className="space-y-6 overflow-hidden p-4 sm:p-8">
      <Card className="p-6">
        <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Business details</h2>
        <p className="text-sm text-muted-foreground">Shown to customers in your review flow.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">Business name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="sm:col-span-2 space-y-2">
            <Label>Google listing</Label>

            {/* Connected state */}
            {selectedPlace && !showManualGoogleFields && (
              <div className="rounded-lg border border-teal-500/30 bg-teal-500/5 p-3">
                <div className="flex items-start gap-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <MapPin className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{selectedPlace.name}</p>
                    <p className="text-xs text-muted-foreground">{selectedPlace.address}</p>
                    {selectedPlace.rating && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs">
                        <Star className="size-3 fill-amber-400 text-amber-400" />
                        <span className="font-medium text-foreground">{selectedPlace.rating}</span>
                        {selectedPlace.totalRatings && (
                          <span className="text-muted-foreground">({selectedPlace.totalRatings} reviews)</span>
                        )}
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={clearSelection} className="text-xs text-muted-foreground underline-offset-2 hover:underline shrink-0">
                    Change
                  </button>
                </div>
              </div>
            )}

            {/* Currently-connected listing — so Settings actually fixes mismatches */}
            {currentListing && !selectedPlace && !showManualGoogleFields && !replacing && (
              <div className="rounded-lg border border-teal-500/30 bg-teal-500/5 p-3">
                <div className="flex items-start gap-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <MapPin className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-teal-700 dark:text-teal-300">Connected listing</p>
                    <p className="text-sm font-medium text-foreground">{currentListing.name}</p>
                    <p className="text-xs text-muted-foreground">{currentListing.address}</p>
                    {currentListing.rating && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs">
                        <Star className="size-3 fill-amber-400 text-amber-400" />
                        <span className="font-medium text-foreground">{currentListing.rating}</span>
                        {currentListing.totalRatings && (
                          <span className="text-muted-foreground">({currentListing.totalRatings} reviews)</span>
                        )}
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={() => setReplacing(true)} className="text-xs text-muted-foreground underline-offset-2 hover:underline shrink-0">
                    Change
                  </button>
                </div>
              </div>
            )}

            {/* Search input */}
            {(!selectedPlace || showManualGoogleFields) && (!currentListing || replacing || showManualGoogleFields) && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    ref={searchInputRef}
                    placeholder={`Search "${business?.name || "your business"}" on Google...`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        doSearch((e.target as HTMLInputElement).value)
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => doSearch(searchInputRef.current?.value || "")}
                    disabled={searching}
                  >
                    {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                    Search
                  </Button>
                </div>

                {/* Search results */}
                {!searching && searchResults.length > 0 && (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto rounded-lg border border-border">
                    {searchResults.map((place) => (
                      <button
                        key={place.placeId}
                        type="button"
                        onClick={() => selectListing(place)}
                        className="w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent border-b border-border last:border-b-0"
                      >
                        <p className="font-medium text-foreground">{place.name}</p>
                        <p className="text-xs text-muted-foreground">{place.address}</p>
                        {place.rating && (
                          <div className="mt-0.5 flex items-center gap-1 text-xs">
                            <Star className="size-3 fill-amber-400 text-amber-400" />
                            <span className="font-medium text-foreground">{place.rating}</span>
                            {place.totalRatings && (
                              <span className="text-muted-foreground">({place.totalRatings} reviews)</span>
                            )}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {!searching && !selectedPlace && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowManualGoogleFields(!showManualGoogleFields)}
                      className="text-xs text-primary underline-offset-2 hover:underline"
                    >
                      {showManualGoogleFields ? "Search on Google instead" : "Enter URL manually"}
                    </button>
                  </div>
                )}

                {/* Manual fields */}
                {showManualGoogleFields && (
                  <div className="space-y-3 rounded-lg border border-border p-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="google" className="text-xs">Google review URL</Label>
                      <Input id="google" value={googleUrl} onChange={(e) => setGoogleUrl(e.target.value)} placeholder="https://g.co/kgs/..." />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="googlePlaceId" className="text-xs">
                        Google Place ID
                        <span className="ml-1 font-normal text-muted-foreground">(for importing reviews)</span>
                      </Label>
                      <Input
                        id="googlePlaceId"
                        value={googlePlaceId}
                        onChange={(e) => setGooglePlaceId(e.target.value)}
                        placeholder="ChIJN1t_tDeuEmsRUsoyG83frY4"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Find your Place ID at{" "}
                        <a href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder" target="_blank" rel="noopener noreferrer" className="underline text-blue-500">Place ID Finder</a>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="location">Location</Label>
            <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="123 Main St, City" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone number</Label>
            <Input id="phone" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder={phonePlaceholder(business?.country)} inputMode="tel" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="website">Website</Label>
            <Input id="website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
          </div>
        </div>
        <div className="mt-5">
          <Button onClick={save} disabled={saving}>
            <Save className="size-4" />
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-2">
          <ListChecks className="size-5 text-teal-500" />
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Review questions</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          These topics show up as question prompts in your review flow, so customers can pick what they want to talk about.
        </p>
        <div className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="industry">Business type</Label>
            <select
              id="industry"
              value={industry}
              onChange={(e) => changeIndustry(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {INDUSTRY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground">
              This controls the feedback questions customers see. Current profile:{" "}
              <span className="font-medium text-foreground">{getIndustryLabel(industry)}</span>. Changing it
              resets the option groups below to that profile&apos;s defaults.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>What customers can talk about</Label>
              <span className="text-xs text-muted-foreground">{enabledCategories.length} selected</span>
            </div>
            <p className="text-xs text-muted-foreground">
              These are the option groups shown after a guest rates you. Keep only what applies to your
              business — every group left unticked is hidden from the QR flow.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {categoryOptions.map((category) => {
                const checked = enabledCategories.includes(category.id)
                return (
                  <label
                    key={category.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                      checked ? "border-primary/40 bg-primary/5" : "border-border bg-card"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(category.id)}
                      className="mt-0.5 size-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{category.label}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {category.subOptions.map((sub) => sub.label).join(" · ")}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
            {categoryHasBar && (
              <p className="text-[11px] text-muted-foreground">
                Only tick <strong>Drinks &amp; Bar</strong> if you serve alcohol — it is off by default for
                restaurants.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Extra review options (optional)</Label>
              <span className="text-xs text-muted-foreground">{customReviewTopics.length}/20</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Add business-specific things guests can tap — e.g. {getCustomTopicExampleForIndustry(industry, business?.country)}.
            </p>
            <div className="flex flex-wrap gap-2">
              {customReviewTopics.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground"
                >
                  {topic}
                  <button
                    type="button"
                    onClick={() => setCustomReviewTopics((prev) => prev.filter((x) => x !== topic))}
                    aria-label={`Remove ${topic}`}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder={`Add a review option (e.g. ${getCustomTopicExampleForIndustry(industry, business?.country).split(",")[0].replace(/"/g, "").trim()})`}
                value={newReviewTopic}
                onChange={(e) => setNewReviewTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addReviewTopic()
                  }
                }}
                maxLength={80}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={addReviewTopic}
                aria-label="Add review option"
                disabled={customReviewTopics.length >= 20}
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Signature Menu Items / Popular Services</Label>
              <span className="text-xs text-muted-foreground">Boosts Google Maps ranking</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Add your top dishes or core services (e.g. &quot;Butter Chicken&quot;, &quot;Paneer Tikka&quot;, &quot;HydraFacial&quot;, &quot;Root Canal&quot;). Customers will see these as 1-tap chips to mention in their review.
            </p>
            <div className="flex flex-wrap gap-2">
              {promptTopics.length === 0 && (
                <span className="text-xs text-muted-foreground italic">No signature items yet — add 3 to 6 popular items below.</span>
              )}
              {promptTopics.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/20 px-3 py-1 text-sm font-medium text-primary"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => setPromptTopics((prev) => prev.filter((x) => x !== t))}
                    aria-label={`Remove ${t}`}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Add signature dish or service (e.g. Truffle Pizza, Hair Spa)"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                onKeyDown={(e) => {
                  const t = newTopic.trim()
                  if (e.key === "Enter" && t && !promptTopics.includes(t)) {
                    e.preventDefault()
                    setPromptTopics((prev) => [...prev, t])
                    setNewTopic("")
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => {
                  const t = newTopic.trim()
                  if (t && !promptTopics.includes(t)) {
                    setPromptTopics((prev) => [...prev, t])
                    setNewTopic("")
                  }
                }}
                aria-label="Add topic"
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>
        </div>
        <div className="mt-5">
          <Button onClick={save} disabled={saving}>
            <Save className="size-4" />
            {saving ? "Saving..." : "Save review questions"}
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-2">
          <Palette className="size-5 text-violet-500" />
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Branding</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Customize the branded loading screen your customers see when they scan your QR code.
        </p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="logo-url">Logo</Label>
            <div className="flex gap-2">
              <Input
                id="logo-url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://your-brand.com/logo.png"
                className="flex-1"
              />
              <label className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors shrink-0">
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                <span className="hidden sm:inline">{uploading ? "Uploading..." : "Upload"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>
            {logoUrl && (() => {
              const status = getImageUrlStatus(logoUrl)
              const extracted = extractImageUrl(logoUrl)
              const wasExtracted = extracted !== logoUrl.trim()
              return (
                <div className="flex items-start gap-1.5 text-[11px]">
                  {wasExtracted ? (
                    <>
                      <CheckCircle2 className="size-3.5 mt-0.5 shrink-0 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Extracted direct image: <span className="font-mono text-[10px] break-all">{extracted}</span>
                      </span>
                    </>
                  ) : /\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?)(\?.*)?$/i.test(extracted) ? (
                    <>
                      <CheckCircle2 className="size-3.5 mt-0.5 shrink-0 text-emerald-500" />
                      <span className="text-muted-foreground">Direct image URL — looks good</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-amber-500" />
                      <span className="text-amber-600 dark:text-amber-400">
                        Paste a direct image link (ends in .png, .jpg, .svg, etc.), not a search results page
                      </span>
                    </>
                  )}
                </div>
              )
            })()}
            <p className="text-[11px] text-muted-foreground">
              Upload an image or paste a direct link. JPG, PNG, WebP, SVG. Images are optimized to WebP and resized to 400px.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="primary-color">Primary color</Label>
            <div className="flex items-center gap-2">
              <input
                id="primary-color"
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="size-10 cursor-pointer rounded-lg border border-border p-0.5"
              />
              <Input
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="font-mono text-sm"
                maxLength={7}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bg-color">Background color</Label>
            <div className="flex items-center gap-2">
              <input
                id="bg-color"
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="size-10 cursor-pointer rounded-lg border border-border p-0.5"
              />
              <Input
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="font-mono text-sm"
                maxLength={7}
              />
            </div>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="splash-tagline">Tagline (optional)</Label>
            <Input
              id="splash-tagline"
              value={splashTagline}
              onChange={(e) => setSplashTagline(e.target.value)}
              placeholder="Welcome to"
              maxLength={200}
            />
            <p className="text-[11px] text-muted-foreground">Shown below your logo on the loading screen. Leave empty for default.</p>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4 sm:col-span-2">
            <div>
              <p className="text-sm font-medium text-foreground">Show &quot;Powered by BEYONDVYU&quot;</p>
              <p className="text-sm text-muted-foreground">Display subtle attribution on the loading screen.</p>
            </div>
            <Switch checked={showPoweredBy} onCheckedChange={setShowPoweredBy} />
          </div>
        </div>

        {/* Live preview */}
        <div className="mt-5 rounded-xl border border-border overflow-hidden">
          <div className="flex items-center gap-2 bg-muted/50 px-4 py-2 border-b border-border">
            <Eye className="size-3.5 text-muted-foreground" />
            <span className="text-xs font-medium text-muted-foreground">Preview</span>
          </div>
          <PreviewBox
            primaryColor={primaryColor}
            bgColor={bgColor}
            logoUrl={extractImageUrl(logoUrl)}
            name={name}
            splashTagline={splashTagline}
            showPoweredBy={showPoweredBy}
          />
        </div>

        <div className="mt-5">
          <Button onClick={save} disabled={saving}>
            <Save className="size-4" />
            {saving ? "Saving..." : "Save branding"}
          </Button>
        </div>
      </Card>

      <Card className="border-primary/30 bg-primary/5 p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-primary" />
          <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Compliance guardrails</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          These protections keep your Google profile safe. They&apos;re locked on by design.
        </p>
        <div className="mt-5 space-y-1">
          <LockedToggle title="Customer's own words only" body="Writing help drafts only from what the customer tapped, typed or said, and never adds details. Businesses can't write customer reviews." />
          <Separator />
          <LockedToggle title="No review gating" body="Every customer sees the same Google review link, regardless of rating." />
          <Separator />
          <LockedToggle title="Authenticity checks" body="Generic, templated text is flagged so reviews stay specific and real." />
        </div>
      </Card>

      {user && !user.googleId && (
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <Lock className="size-5 text-amber-500" />
            <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Change password</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Update your account password. This only applies to email/password logins — Google-linked accounts use Google authentication.
          </p>
          <div className="mt-5 space-y-4">
            {passwordError && (
              <div className="rounded-xl bg-destructive/10 p-3.5 text-sm text-destructive shadow-sm">{passwordError}</div>
            )}
            {passwordSuccess && (
              <div className="rounded-xl bg-emerald-500/10 p-3.5 text-sm text-emerald-600 shadow-sm">{passwordSuccess}</div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="current-password" className="text-sm font-medium text-foreground">Current password</Label>
              <Input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="h-11 w-full rounded-xl border-border/70 bg-white/70 px-4 text-sm shadow-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password" className="text-sm font-medium text-foreground">New password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 8 characters"
                className="h-11 w-full rounded-xl border-border/70 bg-white/70 px-4 text-sm shadow-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-new-password" className="text-sm font-medium text-foreground">Confirm new password</Label>
              <Input
                id="confirm-new-password"
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repeat new password"
                className="h-11 w-full rounded-xl border-border/70 bg-white/70 px-4 text-sm shadow-sm"
              />
            </div>
            <Button onClick={handleChangePassword} disabled={changingPassword} className="h-11 rounded-xl text-sm font-bold">
              {changingPassword ? "Updating..." : "Update password"}
            </Button>
          </div>
        </Card>
      )}

      <Card className="p-6">
        <h2 className="font-medium text-foreground flex items-center gap-2">
          <Mail className="size-5 text-amber-500" />
          Email review request template
        </h2>
        <p className="text-sm text-muted-foreground">
          Customize the message sent to customers when requesting reviews via email.
          Leave it empty to use the default message.
        </p>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="email-template">Email body (max 500 characters)</Label>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => insertPlaceholder("email", "{{business_name}}")} className="rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
                {"{{business_name}}"}
              </button>
              <button type="button" onClick={() => insertPlaceholder("email", "{{review_url}}")} className="rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
                {"{{review_url}}"}
              </button>
            </div>
          </div>
          <textarea
            ref={emailTemplateRef}
            id="email-template"
            value={emailTemplate}
            onChange={(e) => setEmailTemplate(e.target.value)}
            maxLength={500}
            rows={5}
            className="w-full resize-none rounded-lg border border-input bg-transparent p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            placeholder={`Hi there,\n\nWe'd love to hear your feedback on your recent visit to {{business_name}}.\n\nPlease take 1 minute to share your experience here:\n{{review_url}}\n\nThank you!`}
          />
          <div className="flex items-start justify-between gap-3">
            <p className={`text-xs ${emailTemplate && !emailTemplate.includes("{{review_url}}") ? "text-amber-600" : "text-muted-foreground"}`}>
              {emailTemplate && !emailTemplate.includes("{{review_url}}")
                ? "No {{review_url}} placeholder - customers will not get your review link."
                : "Preview with sample values:"}
            </p>
            <p className={`text-xs text-right tabular-nums ${emailTemplate.length > 450 ? "text-amber-600" : "text-muted-foreground"}`}>{emailTemplate.length}/500</p>
          </div>
          <div className="whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            {previewOf(emailTemplate, `Hi there,\n\nWe'd love to hear your feedback on your recent visit to {{business_name}}.\n\nPlease take 1 minute to share your experience here:\n{{review_url}}\n\nThank you!`)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={saveTemplates} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              Save templates
            </Button>
            {emailTemplate && (
              <Button variant="ghost" size="sm" onClick={() => setEmailTemplate("")} className="text-xs text-muted-foreground">
                Use the default email
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="font-medium text-foreground flex items-center gap-2">
          <MessageSquare className="size-5 text-indigo-500" />
          SMS review request template
        </h2>
        <p className="text-sm text-muted-foreground">
          Customize the SMS sent to customers. Keep it short — SMS has a 300 character limit.
          Use {"{"}{"{"}business_name{"}"}{"}"} and {"{"}{"{"}review_url{"}"}{"}"} placeholders.
        </p>
        <p className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-800">
          TRAI DLT requirement: carriers block any SMS that doesn&apos;t exactly match your registered
          template (header + Template ID in server settings). Register this exact text on your DLT
          portal before sending, or messages will fail silently at carrier scrubbing.
        </p>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="sms-template">SMS text (max 300 characters)</Label>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => insertPlaceholder("sms", "{{business_name}}")} className="rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
                {"{{business_name}}"}
              </button>
              <button type="button" onClick={() => insertPlaceholder("sms", "{{review_url}}")} className="rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
                {"{{review_url}}"}
              </button>
            </div>
          </div>
          <textarea
            ref={smsTemplateRef}
            id="sms-template"
            value={smsTemplate}
            onChange={(e) => setSmsTemplate(e.target.value)}
            maxLength={300}
            rows={3}
            className="w-full resize-none rounded-lg border border-input bg-transparent p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            placeholder={`Share your feedback about {{business_name}}: {{review_url}}`}
          />
          <div className="flex items-start justify-between gap-3">
            <p className={`text-xs ${smsTemplate && !smsTemplate.includes("{{review_url}}") ? "text-amber-600" : "text-muted-foreground"}`}>
              {smsTemplate && !smsTemplate.includes("{{review_url}}")
                ? "No {{review_url}} placeholder - customers will not get your review link."
                : "Preview with sample values:"}
            </p>
            <p className={`text-xs text-right tabular-nums ${smsTemplate.length > 270 ? "text-amber-600" : "text-muted-foreground"}`}>{smsTemplate.length}/300</p>
          </div>
          <div className="break-words rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            {previewOf(smsTemplate, `Share your feedback about {{business_name}}: {{review_url}}`)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={saveTemplates} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              Save templates
            </Button>
            {smsTemplate && (
              <Button variant="ghost" size="sm" onClick={() => setSmsTemplate("")} className="text-xs text-muted-foreground">
                Use the default SMS
              </Button>
            )}
          </div>
        </div>
      </Card>

      <GoogleAccountSection businessId={business?.id} />

      <Card className="p-6">
        <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Private feedback routing</h2>
        <p className="text-sm text-muted-foreground">
          Where unhappy customers&apos; private notes are emailed. Public reviews are never affected.
          Every note also stays in your{" "}
          <a href="/dashboard/inbox" className="text-primary underline underline-offset-2">Inbox</a>.
        </p>
        <div className="mt-5 space-y-2">
          <Label htmlFor="notify">Notification email</Label>
          <Input
            id="notify"
            type="email"
            value={notificationEmail}
            onChange={(e) => setNotificationEmail(e.target.value)}
            placeholder={business?.user?.email || "owner@example.com"}
            autoComplete="email"
          />
          <p className="text-xs text-muted-foreground">
            Leave empty to use your account email
            {business?.user?.email ? ` (${business.user.email})` : ""}.
          </p>
        </div>
        <div className="mt-5">
          <Button variant="outline" onClick={saveNotificationEmail} disabled={savingNotification}>
            {savingNotification ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save
          </Button>
        </div>
      </Card>
    </div>
  )
}

function GoogleAccountSection({ businessId }: { businessId: string }) {
  const { currentRole } = useBusiness();
  const isOwner = currentRole === "owner";
  const [status, setStatus] = useState<{ connected: boolean; googleAccountId: string | null; reviewCount: number; gbpReviewCount?: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!businessId) return;
    api.googleReviews.status(businessId)
      .then(setStatus)
      .catch((err: any) => setLoadError(err?.message || "Could not load your Google connection status."))
      .finally(() => setLoading(false));
  }, [businessId]);

  async function handleConnect() {
    try {
      const { url } = await api.googleReviews.oauthUrl(businessId);
      window.location.href = url;
    } catch (err: any) {
      toast.error(err.message || "Failed to generate OAuth URL — check server configuration");
    }
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const result = await api.googleReviews.sync(businessId);
      toast.success(`Synced ${result.synced} new review(s) (${result.total} total)`);
      const s = await api.googleReviews.status(businessId);
      setStatus(s);
    } catch (err: any) {
      toast.error(err.message || "Sync failed — check GBP API access");
    } finally {
      setSyncing(false);
    }
  }

  async function handleDisconnect() {
    if (!confirm("Disconnect your Google account? All synced reviews will be removed.")) return;
    setDisconnecting(true);
    try {
      await api.googleReviews.disconnect(businessId);
      setStatus({ connected: false, googleAccountId: null, reviewCount: 0 });
      toast.success("Google account disconnected");
    } catch (err: any) {
      toast.error(err.message || "Failed to disconnect");
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <Card className="p-6">
      <div className="flex items-center gap-2">
        <Globe className="size-5 text-blue-500" />
        <h2 className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-foreground">Google Reviews Integration</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect your verified Google Business Profile to sync and manage real customer reviews directly from your dashboard.
      </p>

      <div className="mt-4 rounded-lg border border-border p-4 space-y-3">
        <div>
          <p className="text-sm font-medium text-foreground">Business Profile OAuth</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Full access — sync all reviews, reply to customers, and manage your listing from one place.
          </p>
        </div>
        <div>
          {loading ? (
            <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
          ) : loadError ? (
            <p className="text-xs text-destructive" role="alert">{loadError}</p>
          ) : status?.connected ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm space-y-1">
                <p><span className="text-muted-foreground">GBP Account ID:</span> {status.googleAccountId}</p>
                <p><span className="text-muted-foreground">Reviews synced:</span> {status.gbpReviewCount ?? status.reviewCount}</p>
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
                  <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
                  {syncing ? "Syncing..." : "Sync Reviews"}
                </Button>
                {isOwner && (
                  <Button variant="destructive" size="sm" onClick={handleDisconnect} disabled={disconnecting}>
                    <Trash2 className="size-4" />
                    {disconnecting ? "Disconnecting..." : "Disconnect"}
                  </Button>
                )}
              </div>
            </div>
          ) : isOwner ? (
            <Button onClick={handleConnect} size="sm">
              <Globe className="size-4" />
              Connect Google Account
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">Only the location owner can connect a Google account.</p>
          )}
        </div>
      </div>
    </Card>
  );
}


function LockedToggle({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Lock className="size-3.5 text-muted-foreground" />
        <Switch checked disabled aria-label={`${title} (locked on)`} />
      </div>
    </div>
  )
}

function PreviewBox({
  primaryColor,
  bgColor,
  logoUrl,
  name,
  splashTagline,
  showPoweredBy,
}: {
  primaryColor: string
  bgColor: string
  logoUrl: string
  name: string
  splashTagline: string
  showPoweredBy: boolean
}) {
  // Contrast-aware text color based on background
  const h = bgColor.replace("#", "")
  const r = parseInt(h.substring(0, 2), 16)
  const g = parseInt(h.substring(2, 4), 16)
  const b = parseInt(h.substring(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  const textColor = luminance > 0.5 ? "#1a1a1a" : "#ffffff"
  const isDark = textColor === "#ffffff"

  return (
    <div
      className="flex flex-col items-center justify-center py-10 px-4"
      style={{ backgroundColor: bgColor }}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt="Logo preview"
          className="max-h-[80px] w-auto object-contain"
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
        />
      ) : (
        <div
          className="flex size-16 items-center justify-center rounded-full"
          style={{
            backgroundColor: isDark ? "rgba(255,255,255,0.12)" : `${primaryColor}15`,
            border: `2px solid ${isDark ? "rgba(255,255,255,0.2)" : `${primaryColor}30`}`,
          }}
        >
          <span className="text-xl font-bold" style={{ color: textColor }}>
            {name.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase()}
          </span>
        </div>
      )}
      <p className="mt-4 text-xs font-medium" style={{ color: textColor, opacity: 0.6 }}>
        {splashTagline || "Welcome to"}
      </p>
      {showPoweredBy && (
        <p className="mt-4 text-[9px] font-medium" style={{ color: textColor, opacity: 0.3 }}>
          powered by BEYONDVYU
        </p>
      )}
    </div>
  )
}
