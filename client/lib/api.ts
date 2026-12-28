const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Default timeout so slow/unreachable backends (e.g. cold starts in production)
// can never leave pages stuck on loading spinners forever — auth boot,
// business load, and every dashboard fetch resolve or fail fast.
const DEFAULT_TIMEOUT_MS = 15000;
let defaultTimeoutMs = DEFAULT_TIMEOUT_MS;

/** Run fn with a temporary request timeout (restored afterwards). */
export function withTimeout<T>(ms: number, fn: () => Promise<T>): Promise<T> {
  const prev = defaultTimeoutMs;
  defaultTimeoutMs = ms;
  return fn().finally(() => {
    defaultTimeoutMs = prev;
  });
}

/**
 * Retry helper for boot-critical fetches on free-tier backends (Render cold
 * starts can exceed one timeout). Retries only timeout/network failures —
 * real errors (401/403/404/validation) throw immediately. No extra args:
 * pass a closure calling any api.* method.
 */
export async function fetchWithRetry<T>(
  fn: () => Promise<T>,
  opts?: { tries?: number; timeouts?: number[]; delayMs?: number },
): Promise<T> {
  const tries = opts?.tries ?? 2;
  const timeouts = opts?.timeouts ?? [15000, 45000];
  const delayMs = opts?.delayMs ?? 3000;
  let lastErr: any = null;
  for (let i = 0; i < tries; i++) {
    try {
      return await withTimeout(timeouts[Math.min(i, timeouts.length - 1)], fn);
    } catch (err: any) {
      lastErr = err;
      const retryable = err?.status === 408 || err?.status === 0;
      if (i < tries - 1 && retryable) {
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function request<T>(path: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("beyondvyu_token") : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const { timeoutMs, ...fetchOptions } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs ?? defaultTimeoutMs);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out. Please check your connection and try again.", 408, "TIMEOUT");
    }
    throw new ApiError("Network error. Please check your connection and try again.", 0);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Request failed" }));
    throw new ApiError(body.error || "Request failed", res.status, body.code);
  }

  return res.json();
}

export interface ReputationRatingSummary {
  total: number
  average: number | null
  distribution: { stars: number; count: number; pct: number }[]
  positive: number
  neutral: number
  negative: number
  last30: number
  previous30: number
  velocityChangePct: number | null
  mostRecentAt: string | null
  daysSinceMostRecent: number | null
}

export interface ReputationFollowUp {
  id: string
  tone: "urgent" | "attention" | "info"
  title: string
  detail: string
  href: string
  actionLabel: string
}

export interface ReputationOverview {
  business: {
    id: string
    name: string
    slug: string
    location: string | null
    industry: string
    website: string | null
  }
  windowDays: number
  generatedAt: string
  ratings: {
    combined: ReputationRatingSummary
    feedback: ReputationRatingSummary
    google: ReputationRatingSummary
  }
  responses: {
    google: {
      total: number
      replied: number
      needsReply: number
      responseRatePct: number | null
      oldestWaitingDays: number | null
      medianResponseHours: number | null
      medianResponseReason: string
    }
    feedback: {
      total: number
      replied: number
      needsFollowUp: number
      lowRatingUnresolved: number
      responseRatePct: number | null
      medianResponseHours: number | null
      medianResponseReason: string
    }
  }
  requests: {
    sent: number
    byChannel: { email: number; sms: number; whatsapp: number }
    whatsappStatus: { sent: number; delivered: number; read: number; failed: number }
    matchedFeedback: number
    matchRatePct: number | null
    note: string
  }
  themes: {
    summary: string
    praises: { phrase: string; count: number }[]
    complaints: { phrase: string; count: number }[]
    analysedReviews: number
  }
  google: {
    connected: boolean
    locationId: string | null
    reviewsSynced: number
    lastReviewAt: string | null
    lastSyncedAt: string | null
  }
  aiVisibility: {
    id: string
    score: number
    shareSlug: string
    createdAt: string
    live?: boolean
    namedAnswers?: number | null
    totalAnswers?: number | null
  } | null
  followUps: ReputationFollowUp[]
  methodology: { sources: string[]; excluded: string[] }
}

export interface AiVisibilitySetup {
  city: string;
  website: string;
  questions: string[];
  suggested: string[];
  engines: { id: string; label: string }[];
  samplesPerQuestion: number;
  maxQuestions: number;
  nextCost: number;
  available: boolean;
}

export const api = {
  auth: {
    signup: (data: { email: string; password: string; name?: string }) =>
      request<{ token: string; user: { id: string; email: string; name: string | null } }>("/auth/signup", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    login: (data: { email: string; password: string }) =>
      request<{ token: string; user: { id: string; email: string; name: string | null } }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    me: () =>
      request<{ user: { id: string; email: string; name: string | null; createdAt: string; googleId?: string | null }; businesses: any[] }>("/auth/me"),
    logout: () =>
      request<{ message: string }>("/auth/logout", { method: "POST" }),
    forgotPassword: (email: string) =>
      request<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    resetPassword: (token: string, password: string) =>
      request<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      }),
    googleUrl: () =>
      request<{ url: string }>("/auth/google"),
    changePassword: (data: { currentPassword: string; newPassword: string }) =>
      request<{ message: string }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },
  businesses: {
    list: () =>
      request<{ businesses: any[] }>("/businesses"),
    get: (id: string) =>
      request<{ business: any }>(`/businesses/${id}`),
    create: (data: {
      name: string;
      industry: string;
      googleReviewUrl?: string;
      googlePlaceId?: string;
      location?: string;
      phoneNumber?: string;
      website?: string;
      promptTopics?: string[];
      enabledCategories?: string[];
      customReviewTopics?: string[];
    }) =>
      request<{ business: any }>("/businesses", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: any) =>
      request<{ business: any }>(`/businesses/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/businesses/${id}`, {
        method: "DELETE",
      }),
    /** Download the owner's guest-experience record as JSON (DPDP trust control). */
    exportData: async (id: string): Promise<Blob> => {
      const token = typeof window !== "undefined" ? localStorage.getItem("beyondvyu_token") : null;
      const res = await fetch(`${API_URL}/businesses/${id}/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({ error: "Export failed" }));
        throw new ApiError(body.error || "Export failed", res.status, body.code);
      }
      return res.blob();
    },
    checkDuplicate: (params: { placeId?: string; name?: string; location?: string }) => {
      const qs = new URLSearchParams();
      if (params.placeId) qs.set("placeId", params.placeId);
      if (params.name) qs.set("name", params.name);
      if (params.location) qs.set("location", params.location);
      return request<{ matches: { business: any; matchType: string; confidence: number; isOwnBusiness: boolean }[] }>(`/businesses/check-duplicate?${qs.toString()}`);
    },
  },
  team: {
    get: (businessId: string) =>
      request<{
        business: { id: string; name: string };
        owner: { id: string; email: string; name: string | null } | null;
        members: { id: string; role: "manager" | "viewer"; user: { id: string; email: string; name: string | null }; createdAt: string }[];
        invites: { id: string; email: string; role: "manager" | "viewer"; expiresAt: string; createdAt: string }[];
        seats: { total: number; used: number; available: number };
      }>(`/team/${businessId}`),
    invite: (businessId: string, data: { email: string; role: "manager" | "viewer" }) =>
      request<{ invite: { id: string; email: string; role: string }; emailed: boolean; acceptUrl: string }>(`/team/${businessId}/invites`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    revokeInvite: (businessId: string, inviteId: string) =>
      request<{ ok: boolean }>(`/team/${businessId}/invites/${inviteId}`, { method: "DELETE" }),
    setRole: (businessId: string, memberId: string, role: "manager" | "viewer") =>
      request<{ ok: boolean }>(`/team/${businessId}/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    removeMember: (businessId: string, memberId: string) =>
      request<{ ok: boolean }>(`/team/${businessId}/members/${memberId}`, { method: "DELETE" }),
    previewInvite: (token: string) =>
      request<{ status: "pending" | "accepted" | "revoked" | "expired" | "invalid"; businessName: string; role: "manager" | "viewer"; email: string }>(
        `/team/invites/preview?token=${encodeURIComponent(token)}`,
      ),
    acceptInvite: (token: string) =>
      request<{ ok: boolean; business: { id: string; name: string }; role: string }>("/team/invites/accept", {
        method: "POST",
        body: JSON.stringify({ token }),
      }),
  },
  feedback: {
    submit: (data: {
      businessSlug: string;
      rating: number;
      purchaseInfo?: string;
      liked?: string;
      improvement?: string;
      customerName?: string;
      customerEmail?: string;
      privateNote?: string;
      selectedSubOptions?: string[];
      selectedSubOptionLabels?: string[];
      touchpoint?: string;
    }) =>
      request<{ feedback: any }>("/feedback/submit", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    list: (businessId: string, params?: { page?: number; limit?: number; status?: string; search?: string; minRating?: number; maxRating?: number; touchpoint?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.page) searchParams.set("page", params.page.toString());
      if (params?.limit) searchParams.set("limit", params.limit.toString());
      if (params?.status) searchParams.set("status", params.status);
      if (params?.search) searchParams.set("search", params.search);
      if (params?.minRating) searchParams.set("minRating", params.minRating.toString());
      if (params?.maxRating) searchParams.set("maxRating", params.maxRating.toString());
      if (params?.touchpoint) searchParams.set("touchpoint", params.touchpoint);
      const qs = searchParams.toString();
      return request<{ feedback: any[]; pagination: any }>(`/feedback/business/${businessId}${qs ? `?${qs}` : ""}`);
    },
    public: (slug: string) =>
      request<{ business: { id: string; name: string; slug: string; googleReviewUrl: string | null; industry: string; promptTopics?: string[]; enabledCategories?: string[]; customReviewTopics?: string[] } }>(`/feedback/public/${slug}`),
  },
  reviews: {
    generateDraft: (data: { feedbackId: string; businessId: string }) =>
      request<{ draft: any }>("/reviews/generate-draft", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    saveDraft: (data: { feedbackId: string; businessId: string; content: string }) =>
      request<{ draft: any }>("/reviews/save-draft", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /**
     * Public — no auth token sent. Called by the customer (not the owner) when
     * they tap "Write your review on Google". The server resolves the business
     * from the feedbackId, so we only send the feedbackId.
     * Also saves the actual review content if provided.
     */
    trackClick: (data: { feedbackId: string; content?: string }) =>
      fetch(`${API_URL}/reviews/track-click`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedbackId: data.feedbackId, content: data.content }),
      }).then((r) => r.json() as Promise<{ success: boolean }>),
    stats: (businessId: string) =>
      request<{ stats: any; recentFeedback: any[]; recentGoogleReviews: any[] }>(`/reviews/stats/${businessId}`),
    trend: (businessId: string) =>
      request<{ trend: { day: string; requests: number; reviews: number }[] }>(`/reviews/trend/${businessId}`),
  },
  googleReviews: {
    oauthUrl: (businessId: string) =>
      request<{ url: string }>(`/google-reviews/oauth/url?businessId=${businessId}`),
    disconnect: (businessId: string) =>
      request<{ success: boolean }>(`/google-reviews/disconnect/${businessId}`, {
        method: "POST",
      }),
    list: (businessId: string) =>
      request<{ reviews: any[] }>(`/google-reviews/reviews/${businessId}`),
    status: (businessId: string) =>
      request<{ connected: boolean; googleAccountId: string | null; reviewCount: number }>(`/google-reviews/status/${businessId}`),
    connect: (data: { businessId: string; googleAccountId: string; accessToken: string; refreshToken?: string; tokenExpiresAt?: string }) =>
      request<{ googleAccount: any }>("/google-reviews/connect", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    sync: (businessId: string) =>
      request<{ synced: number; total: number }>(`/google-reviews/sync/${businessId}`, {
        method: "POST",
      }),
    syncPlaces: (businessId: string) =>
      request<{
        synced: number;
        total: number;
        source?: string;
        rating?: number | null;
        userRatingCount?: number | null;
        reviewsFieldReturned?: boolean;
        warning?: string;
      }>(`/google-reviews/sync-places/${businessId}`, {
        method: "POST",
      }),
    reply: (reviewId: string, replyText: string) =>
      request<{ review: any }>(`/google-reviews/reviews/${reviewId}/reply`, {
        method: "POST",
        body: JSON.stringify({ replyText }),
      }),
  },
  qr: {
    list: (businessId: string) =>
      request<{ qrCodes: any[] }>(`/qr/${businessId}`),
    generate: (businessId: string, data?: { touchpoint?: string; label?: string; table?: string; staff?: string }) =>
      request<{ qrCode: any; pngDataUrl: string; svgString: string; reviewUrl: string }>(`/qr/generate/${businessId}`, {
        method: "POST",
        body: JSON.stringify(data || {}),
      }),
  },
  ai: {
    generateReply: (data: { feedbackId: string; businessId: string; tone: string; content?: string }) =>
      request<{ reply: any }>("/ai/generate-reply", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    googleReviewReply: (data: { businessId: string; reviewText: string; rating?: number; tone?: string }) =>
      request<{ reply: string; provider?: string }>("/ai/google-review-reply", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updateReply: (replyId: string, content: string) =>
      request<{ reply: any }>(`/ai/${replyId}`, {
        method: "PATCH",
        body: JSON.stringify({ content }),
      }),
    getInsights: (businessId: string, period?: "week" | "month" | "all") =>
      request<{
        summary: string;
        metrics: { averageRating: number; totalReviews: number; positivePercent: number; neutralPercent: number; negativePercent: number; growthRate: number; previousPeriodAvg: number };
        topPraises: { phrase: string; count: number }[];
        topComplaints: { phrase: string; count: number }[];
        trend: { date: string; count: number; avgRating: number }[];
      }>(`/ai/insights/${businessId}${period ? `?period=${period}` : ""}`),
  },
  aiVisibility: {
    /** Starts a live check (202). The answers arrive over ~1 minute: poll `list`. */
    runCheck: (data: { businessId: string; city?: string; website?: string; questions?: string[] }) =>
      request<{ check: any }>("/ai/visibility-check", { method: "POST", body: JSON.stringify(data) }),
    list: (businessId: string) => request<{ checks: any[]; setup?: AiVisibilitySetup }>(`/ai/visibility-check/${businessId}`),
    share: (shareSlug: string) => fetch(`${API_URL}/ai/visibility-check/share/${shareSlug}`).then((r) => r.json() as Promise<{ check: any }>),
    fix: (id: string, fixIndex: number) => request<{ check: any }>(`/ai/visibility-check/${id}/fix`, { method: "POST", body: JSON.stringify({ fixIndex }) }),
  },
  reputation: {
    overview: (businessId: string, days = 90) =>
      request<ReputationOverview>(`/reputation/overview/${businessId}?days=${days}`),
  },
  communications: {
    sendEmail: (data: { businessId: string; toEmail: string; customMessage?: string; consentConfirmed: true }) =>
      request<{ success: boolean; message: string }>("/communications/send-email", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    sendSms: (data: { businessId: string; toPhone: string; customMessage?: string; consentConfirmed: true }) =>
      request<{ success: boolean; message: string; warning?: string }>("/communications/send-sms", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    smsReadiness: (businessId: string) =>
      request<{
        country: string;
        provider: "dlt" | "twilio";
        providerConfigured: boolean;
        requiresA2p: boolean;
        a2pStatus: string;
        a2pApproved: boolean;
        stopSuppression: boolean;
        optedOutCount: number;
      }>(`/communications/sms-readiness?businessId=${encodeURIComponent(businessId)}`),
    whatsappReport: (data: { businessId: string; frequency: "weekly" | "monthly" | "none"; test?: boolean; ownerPhone?: string; ownerConsent?: boolean }) =>
      request<{ success: boolean; message: string; report?: string; metrics?: any; whatsappConfigured?: boolean; deliveredVia?: "whatsapp" | "preview" }>("/communications/whatsapp-report", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    whatsappReportStatus: (businessId: string) =>
      request<{ preference: string; ownerPhone: string | null; deliveredVia: string | null; updatedAt: string | null; whatsappConfigured: boolean; whatsappConnected?: boolean; ownerTemplateApproved?: boolean; whatsappReason?: string | null }>(`/communications/whatsapp-report/${businessId}`),
  },
  activity: {
    list: (businessId: string) =>
      request<{ logs: any[] }>(`/activity/${businessId}`),
  },
  googlePlaces: {
    search: (query: string) =>
      request<{ results: { placeId: string; name: string; address: string; rating: number | null; totalRatings: number | null }[] }>(`/google-places/search?query=${encodeURIComponent(query)}`),
    classify: (placeId: string) =>
      request<{
        placeId: string
        name: string
        address: string
        industry: string
        label: string
        confidence: "high" | "medium" | "low"
        evidence: string[]
        primaryType: string | null
        types: string[]
        defaultCategoryIds: string[]
      }>(`/google-places/classify?placeId=${encodeURIComponent(placeId)}`),
    details: (placeId: string) =>
      request<{ placeId: string; name: string; address: string; rating: number | null; totalRatings: number | null; lastReviewAt: string | null; reviewSampleCount: number; fetchedAt: string }>(`/google-places/details?placeId=${encodeURIComponent(placeId)}`),
    competitors: (placeId: string, query: string) =>
      request<{ competitors: { placeId: string; name: string; address: string; rating: number | null; totalRatings: number | null }[] }>(`/google-places/competitors?placeId=${encodeURIComponent(placeId)}&query=${encodeURIComponent(query)}`),
    reviewGap: (businessId: string, opts?: { refresh?: boolean }) =>
      request<any>(`/google-places/review-gap?businessId=${encodeURIComponent(businessId)}${opts?.refresh ? "&refresh=1" : ""}`),
  },
  v2: {
    // WhatsApp Flows
    whatsappFlows: {
      sendFlow: (data: { businessId: string; phoneNumber: string; customerName?: string }) =>
        request<{ success: boolean; flow: any; messageId?: string }>("/v2/whatsapp-flows/send-flow", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      sendDirectFlow: (data: { businessId: string; phoneNumber: string; flowToken: string; customerName?: string }) =>
        request<{ success: boolean; flow: any; messageId?: string }>("/v2/whatsapp-flows/send-direct-flow", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      list: (businessId: string) =>
        request<{ flows: any[] }>(`/v2/whatsapp-flows/flows/${businessId}`),
      stats: (businessId: string) =>
        request<{ totalFlows: number; completedFlows: number; completionRate: number; averageRating: number | null }>(`/v2/whatsapp-flows/stats/${businessId}`),
    },
    // Multi-tenant WhatsApp automation (Embedded Signup + Cloud API)
    whatsapp: {
      overview: (businessId: string) =>
        request<any>(`/v2/whatsapp/overview/${businessId}`),
      connect: (data: {
        businessId: string
        code: string
        wabaId: string
        phoneNumberId?: string | null
        businessPortfolioId?: string | null
        coexistence?: boolean
      }) =>
        request<any>("/v2/whatsapp/connect", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      register: (data: { businessId: string; pin: string }) =>
        request<{ success: boolean; numberRegistered: boolean }>("/v2/whatsapp/register", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      sync: (businessId: string) =>
        request<any>("/v2/whatsapp/sync", {
          method: "POST",
          body: JSON.stringify({ businessId }),
        }),
      confirmPaymentMethod: (businessId: string) =>
        request<{ success: boolean }>("/v2/whatsapp/payment-method-confirmed", {
          method: "POST",
          body: JSON.stringify({ businessId }),
        }),
      createTemplate: (data: {
        businessId: string
        name: string
        language: string
        category: "MARKETING" | "UTILITY" | "AUTHENTICATION"
        useCase: "REVIEW_REQUEST" | "PAYMENT_REMINDER" | "OFFER" | "FEEDBACK" | "OWNER_REPORT" | "CUSTOM"
        headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT"
        headerText?: string
        bodyText: string
        footerText?: string
        bodyExamples?: string[]
        headerExample?: string
      }) =>
        request<{ success: boolean; template: any }>("/v2/whatsapp/templates", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      updateTemplate: (
        templateId: string,
        data: {
          businessId: string
          category?: "MARKETING" | "UTILITY" | "AUTHENTICATION"
          useCase?: "REVIEW_REQUEST" | "PAYMENT_REMINDER" | "OFFER" | "FEEDBACK" | "OWNER_REPORT" | "CUSTOM"
          headerFormat?: "TEXT" | "IMAGE" | "DOCUMENT"
          headerText?: string
          bodyText: string
          footerText?: string
          bodyExamples?: string[]
          headerExample?: string
        },
      ) =>
        request<{ success: boolean; template: any }>(`/v2/whatsapp/templates/${templateId}`, {
          method: "PATCH",
          body: JSON.stringify(data),
        }),
      syncTemplates: (businessId: string) =>
        request<{ success: boolean; synced: number }>("/v2/whatsapp/templates/sync", {
          method: "POST",
          body: JSON.stringify({ businessId }),
        }),
      addContact: (data: {
        businessId: string
        phone: string
        name?: string
        consentConfirmed: true
        marketingConsent?: boolean
        consentSource?: string
        consentNote?: string
        tags?: string[]
      }) =>
        request<{ success: boolean; contact: any }>("/v2/whatsapp/contacts", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      bulkAddContacts: (data: {
        businessId: string
        consentConfirmed: true
        contacts: Array<{
          phone: string
          name?: string
          marketingConsent?: boolean
          note?: string
          tags?: string[]
        }>
      }) =>
        request<{ success: boolean; added: number; skipped: number; total: number; errors: string[] }>(
          "/v2/whatsapp/contacts/bulk",
          {
            method: "POST",
            body: JSON.stringify(data),
          },
        ),
      optOutContact: (businessId: string, contactId: string) =>
        request<{ success: boolean; contact: any }>(`/v2/whatsapp/contacts/${contactId}/opt-out`, {
          method: "POST",
          body: JSON.stringify({ businessId }),
        }),
      updateContactTags: (businessId: string, contactId: string, tags: string[]) =>
        request<{ success: boolean; contact: any }>(`/v2/whatsapp/contacts/${contactId}/tags`, {
          method: "PATCH",
          body: JSON.stringify({ businessId, tags }),
        }),
      listReplySnippets: (businessId: string) =>
        request<{ snippets: any[] }>(`/v2/whatsapp/reply-snippets/${businessId}`),
      createReplySnippet: (data: { businessId: string; title: string; body: string }) =>
        request<{ success: boolean; snippet: any }>("/v2/whatsapp/reply-snippets", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      updateReplySnippet: (snippetId: string, data: { businessId: string; title?: string; body?: string }) =>
        request<{ success: boolean; snippet: any }>(`/v2/whatsapp/reply-snippets/${snippetId}`, {
          method: "PATCH",
          body: JSON.stringify(data),
        }),
      deleteReplySnippet: (businessId: string, snippetId: string) =>
        request<{ success: boolean; deleted: boolean }>(`/v2/whatsapp/reply-snippets/${snippetId}`, {
          method: "DELETE",
          body: JSON.stringify({ businessId }),
        }),
      analytics: (businessId: string, days = 30) =>
        request<{ analytics: any }>(`/v2/whatsapp/analytics/${businessId}?days=${days}`),
      uploadMedia: async (businessId: string, file: File) => {
        const token = typeof window !== "undefined" ? localStorage.getItem("beyondvyu_token") : null;
        const formData = new FormData();
        formData.append("businessId", businessId);
        formData.append("file", file);

        const res = await fetch(`${API_URL}/v2/whatsapp/upload-media`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: "Media upload failed" }));
          throw new ApiError(body.error || "Media upload failed", res.status, body.code);
        }
        return res.json() as Promise<{
          success: boolean;
          mediaId: string;
          filename: string;
          mimeType: string;
          mediaType: "IMAGE" | "DOCUMENT";
        }>;
      },
      uploadMediaAsset: async (businessId: string, file: File, contactId?: string) => {
        const token = typeof window !== "undefined" ? localStorage.getItem("beyondvyu_token") : null;
        const formData = new FormData();
        formData.append("businessId", businessId);
        if (contactId) formData.append("contactId", contactId);
        formData.append("file", file);
        const res = await fetch(`${API_URL}/v2/whatsapp/media-assets`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: "Media upload failed" }));
          throw new ApiError(body.error || "Media upload failed", res.status, body.code);
        }
        return res.json() as Promise<{
          success: boolean;
          asset: any;
          storage: { persistent: boolean; note: string };
        }>;
      },
      listMediaAssets: (businessId: string, contactId?: string) => {
        const query = contactId ? `?contactId=${encodeURIComponent(contactId)}` : "";
        return request<{
          assets: any[];
          storage: { persistent: boolean; note: string };
        }>(`/v2/whatsapp/media-assets/${businessId}${query}`);
      },
      deleteMediaAsset: (businessId: string, assetId: string) =>
        request<{ success: boolean; deleted: boolean }>(`/v2/whatsapp/media-assets/${assetId}`, {
          method: "DELETE",
          body: JSON.stringify({ businessId }),
        }),
      mediaStorage: (businessId: string) =>
        request<{ storage: { persistent: boolean; note: string } }>(
          `/v2/whatsapp/media-storage/${businessId}`,
        ),
      draftReply: (data: { businessId: string; contactId: string; intent?: string }) =>
        request<{
          success: boolean;
          draft: string;
          provider: string;
          model: string | null;
          usage: { inputTokens: number; outputTokens: number } | null;
          redacted: true;
        }>("/v2/whatsapp/drafts", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      autoReply: (businessId: string) =>
        request<{ settings: any }>(`/v2/whatsapp/auto-reply/${businessId}`),
      updateAutoReply: (data: {
        businessId: string;
        enabled: boolean;
        intents: Array<{
          intent: string;
          keywords: string[];
          reply: string;
          includeEscalationHint?: boolean;
          enabled?: boolean;
        }>;
        maxPerDay?: number;
        escalationPhone?: string | null;
        escalationEmail?: string | null;
      }) =>
        request<{ success: boolean; settings: any }>("/v2/whatsapp/auto-reply", {
          method: "PUT",
          body: JSON.stringify(data),
        }),
      eventSources: (businessId: string) =>
        request<{ sources: any[] }>(`/v2/whatsapp/event-sources/${businessId}`),
      createEventSource: (data: { businessId: string; name: string }) =>
        request<{ success: boolean; source: any; secret: string }>("/v2/whatsapp/event-sources", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      rotateEventSource: (businessId: string, sourceId: string) =>
        request<{ success: boolean; secret: string }>(
          `/v2/whatsapp/event-sources/${sourceId}/rotate`,
          { method: "POST", body: JSON.stringify({ businessId }) },
        ),
      setEventSourceActive: (businessId: string, sourceId: string, active: boolean) =>
        request<{ success: boolean; source: any }>(`/v2/whatsapp/event-sources/${sourceId}`, {
          method: "PATCH",
          body: JSON.stringify({ businessId, active }),
        }),
      deleteEventSource: (businessId: string, sourceId: string) =>
        request<{ success: boolean; deleted: boolean }>(`/v2/whatsapp/event-sources/${sourceId}`, {
          method: "DELETE",
          body: JSON.stringify({ businessId }),
        }),
      testEvent: (
        businessId: string,
        sourceId: string,
        data: { eventType: string; phone: string; data?: Record<string, unknown> },
      ) =>
        request<{ success: boolean; result: any }>(
          `/v2/whatsapp/event-sources/${sourceId}/test`,
          { method: "POST", body: JSON.stringify({ businessId, ...data }) },
        ),
      eventMappings: (businessId: string) =>
        request<{ mappings: any[] }>(`/v2/whatsapp/event-mappings/${businessId}`),
      createEventMapping: (data: {
        businessId: string;
        name: string;
        eventType: string;
        templateId: string;
        delayMinutes?: number;
        variableMap?: Array<{ type: "TOKEN" | "TEXT" | "EVENT"; value: string }>;
        headerVariableMap?: Array<{ type: "TOKEN" | "TEXT" | "EVENT"; value: string }>;
        mediaAssetId?: string | null;
        carouselMedia?: Array<{ assetId: string }>;
        active?: boolean;
      }) =>
        request<{ success: boolean; mapping: any }>("/v2/whatsapp/event-mappings", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      updateEventMapping: (
        businessId: string,
        mappingId: string,
        data: {
          name?: string;
          templateId?: string;
          delayMinutes?: number;
          variableMap?: Array<{ type: "TOKEN" | "TEXT" | "EVENT"; value: string }>;
          headerVariableMap?: Array<{ type: "TOKEN" | "TEXT" | "EVENT"; value: string }>;
          mediaAssetId?: string | null;
          carouselMedia?: Array<{ assetId: string }>;
          active?: boolean;
        },
      ) =>
        request<{ success: boolean; mapping: any }>(
          `/v2/whatsapp/event-mappings/${mappingId}`,
          { method: "PATCH", body: JSON.stringify({ businessId, ...data }) },
        ),
      deleteEventMapping: (businessId: string, mappingId: string) =>
        request<{ success: boolean; deleted: boolean }>(
          `/v2/whatsapp/event-mappings/${mappingId}`,
          { method: "DELETE", body: JSON.stringify({ businessId }) },
        ),
      eventLogs: (businessId: string, limit = 50) =>
        request<{ events: any[] }>(`/v2/whatsapp/event-logs/${businessId}?limit=${limit}`),
      validateEventImport: async (businessId: string, file: File) => {
        const token =
          typeof window !== "undefined" ? localStorage.getItem("beyondvyu_token") : null;
        const formData = new FormData();
        formData.append("businessId", businessId);
        formData.append("file", file);
        const res = await fetch(`${API_URL}/v2/whatsapp/events/import?dryRun=true`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: "Could not validate this file" }));
          throw new ApiError(
            body.error || "Could not validate this file",
            res.status,
            body.code,
          );
        }
        return res.json() as Promise<{
          success: boolean;
          dryRun: true;
          fileName: string;
          summary: {
            totalRows: number;
            validRows: number;
            invalidRows: number;
            skippedEmptyRows: number;
            eventTypes: string[];
            missingMappings: string[];
            contactsFound: number;
            whatsappConnectionStatus: string;
          };
          preview: Array<{
            rowNumber: number;
            eventType: string;
            phone: string;
            eventId: string;
            dataKeys: string[];
            mapping: boolean;
            contact: {
              name: string | null;
              consentStatus: string;
              marketingOptIn: boolean;
              marketingOptOut: boolean;
            } | null;
          }>;
          errors: Array<{ rowNumber: number; message: string }>;
        }>;
      },
      importEvents: async (businessId: string, file: File) => {
        const token =
          typeof window !== "undefined" ? localStorage.getItem("beyondvyu_token") : null;
        const formData = new FormData();
        formData.append("businessId", businessId);
        formData.append("file", file);
        const res = await fetch(`${API_URL}/v2/whatsapp/events/import`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({ error: "Could not import this file" }));
          throw new ApiError(body.error || "Could not import this file", res.status, body.code);
        }
        return res.json() as Promise<{
          success: boolean;
          dryRun: false;
          source: { id: string; name: string } | null;
          summary: {
            totalRows: number;
            validRows: number;
            invalidRows: number;
            skippedEmptyRows: number;
            queued: number;
            duplicates: number;
            skipped: number;
            failed: number;
          };
          results: Array<{
            rowNumber: number;
            eventId: string;
            eventType: string;
            status: string;
            duplicate: boolean;
            reason: string | null;
            code?: string | null;
          }>;
          errors: Array<{ rowNumber: number; message: string }>;
        }>;
      },
      send: (data: {
        businessId: string
        contactId?: string
        phone?: string
        name?: string
        consentConfirmed?: boolean
        marketingConsent?: boolean
        consentSource?: string
        consentNote?: string
        templateId: string
        variables?: string[]
        headerVariables?: string[]
        mediaId?: string
        mediaType?: "DOCUMENT" | "IMAGE"
        mediaUrl?: string
        documentFilename?: string
        mediaAssetId?: string
        carouselMediaIds?: string[]
        carouselMediaAssetIds?: string[]
      }) =>
        request<{ success: boolean; message: any }>("/v2/whatsapp/send", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      reply: (data: { businessId: string; contactId: string; text: string }) =>
        request<{ success: boolean; message: any }>("/v2/whatsapp/reply", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      schedule: (data: {
        businessId: string
        contactId: string
        templateId: string
        variables?: string[]
        headerVariables?: string[]
        purpose?: string
        scheduledAt: string
      }) =>
        request<{ success: boolean; automation: any }>("/v2/whatsapp/automations", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      cancelAutomation: (businessId: string, automationId: string) =>
        request<{ success: boolean; automation: any }>(`/v2/whatsapp/automations/${automationId}`, {
          method: "DELETE",
          body: JSON.stringify({ businessId }),
        }),
      retryAutomation: (businessId: string, automationId: string) =>
        request<{ success: boolean; automation: any }>(`/v2/whatsapp/automations/${automationId}/retry`, {
          method: "POST",
          body: JSON.stringify({ businessId }),
        }),
      processDue: () =>
        request<{ success: boolean; processed: number; sent: number; failed: number; skipped: number }>("/v2/whatsapp/process-due", {
          method: "POST",
          body: JSON.stringify({}),
        }),
      conversations: (businessId: string) =>
        request<{ conversations: any[] }>(`/v2/whatsapp/conversations/${businessId}`),
      conversation: (businessId: string, contactId: string) =>
        request<{ contact: any; messages: any[]; serviceWindowOpen: boolean }>(
          `/v2/whatsapp/conversations/${businessId}/${contactId}`,
        ),
      listAutomationRules: (businessId: string) =>
        request<{ rules: any[] }>(`/v2/whatsapp/automation-rules/${businessId}`),
      createAutomationRule: (data: {
        businessId: string
        name: string
        trigger: "FEEDBACK_RECEIVED" | "OPT_IN_RECEIVED"
        templateId: string
        delayMinutes: number
        variableMap: Array<{ type: "TOKEN" | "TEXT"; value: string }>
        headerVariableMap: Array<{ type: "TOKEN" | "TEXT"; value: string }>
        mediaUrl?: string
        mediaFilename?: string
        mediaAssetId?: string
        carouselMediaAssetIds?: string[]
      }) =>
        request<{ success: boolean; rule: any }>("/v2/whatsapp/automation-rules", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      toggleAutomationRule: (ruleId: string, businessId: string, active: boolean) =>
        request<{ success: boolean; rule: any }>(`/v2/whatsapp/automation-rules/${ruleId}`, {
          method: "PATCH",
          body: JSON.stringify({ businessId, active }),
        }),
      deleteAutomationRule: (ruleId: string, businessId: string) =>
        request<{ success: boolean; deleted: boolean }>(`/v2/whatsapp/automation-rules/${ruleId}`, {
          method: "DELETE",
          body: JSON.stringify({ businessId }),
        }),
      estimateCampaign: (data: {
        businessId: string
        templateId: string
        audience: "ALL_OPTED_IN" | "MARKETING_OPT_IN"
        tags?: string[]
      }) =>
        request<{
          success: boolean
          estimate: {
            templateId: string
            templateName: string
            category: string
            audience: string
            tags: string[]
            recipientCount: number
            willQueue: number
            capped: boolean
            capReason: "META_24H_LIMIT" | "BATCH_LIMIT" | null
            messagingLimitTier: string | null
            messagingLimit: number | null
            usedLast24h: number
            remainingLast24h: number | null
            batchLimit: number
            queueCapacity: number
            warning: string | null
            currency: string | null
            ratePerDeliveredMessage: number | null
            estimatedMaximum: number | null
            pricingSource: string
            disclaimer: string
          }
        }>("/v2/whatsapp/campaigns/estimate", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      createCampaign: (data: {
        businessId: string
        templateId: string
        audience: "ALL_OPTED_IN" | "MARKETING_OPT_IN"
        tags?: string[]
        scheduledAt: string
        variableMap: Array<{ type: "TOKEN" | "TEXT"; value: string }>
        headerVariableMap: Array<{ type: "TOKEN" | "TEXT"; value: string }>
        mediaAssetId?: string
        carouselMediaAssetIds?: string[]
      }) =>
        request<{
          success: boolean
          campaign: {
            batchId: string
            requestedRecipients: number
            queued: number
            capped: boolean
            capReason: "META_24H_LIMIT" | "BATCH_LIMIT" | null
            messagingLimitTier: string | null
            messagingLimit: number | null
            usedLast24h: number
            remainingLast24h: number | null
            batchLimit: number
            queueCapacity: number
            warning: string | null
            firstSendAt: string
            lastSendAt: string
          }
        }>("/v2/whatsapp/campaigns", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      publicBusiness: (slug: string) =>
        request<{ business: any }>(`/v2/whatsapp/public/business/${encodeURIComponent(slug)}`),
      publicOptIn: (data: {
        businessSlug: string
        phone: string
        name?: string
        consent: true
        marketingConsent?: boolean
        feedbackId?: string
        source?: string
        referrer?: string
      }) =>
        request<{ success: boolean; automationsQueued: number }>("/v2/whatsapp/public/opt-in", {
          method: "POST",
          body: JSON.stringify(data),
        }),
    },
    // Multi-Platform Review Automation
    multiPlatform: {
      send: (data: { businessId: string; channels: string[]; phoneNumber?: string; email?: string; customerName?: string; customMessage?: string; consentConfirmed: true }) =>
        request<{ success: boolean; results: any; channelsSent: number }>("/v2/multi-platform/send", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      sendSequential: (data: { businessId: string; phoneNumber?: string; email?: string; customerName?: string; delayMinutes?: number; consentConfirmed: true }) =>
        request<{ success: boolean; schedule: any[]; message: string }>("/v2/multi-platform/send-sequential", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      logs: (businessId: string) =>
        request<{ logs: any[] }>(`/v2/multi-platform/logs/${businessId}`),
    },
    // Cross-Platform Unified Inbox
    inbox: {
      messages: (businessId: string, params?: { platform?: string; status?: string }) => {
        const qs = new URLSearchParams();
        if (params?.platform) qs.set("platform", params.platform);
        if (params?.status) qs.set("status", params.status);
        const query = qs.toString();
        return request<{ messages: any[] }>(`/v2/inbox/messages/${businessId}${query ? `?${query}` : ""}`);
      },
      conversations: (businessId: string) =>
        request<{ conversations: any[] }>(`/v2/inbox/conversations/${businessId}`),
      reply: (data: { messageId: string; replyText: string }) =>
        request<{ success: boolean; message: any }>("/v2/inbox/reply", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      markRead: (messageId: string) =>
        request<{ success: boolean }>(`/v2/inbox/messages/${messageId}/read`, { method: "PATCH" }),
      stats: (businessId: string) =>
        request<{ total: number; unread: number; byPlatform: { platform: string; count: number }[] }>(`/v2/inbox/stats/${businessId}`),
    },
    // Review Tasks
    tasks: {
      list: (businessId: string, params?: { status?: string; taskType?: string }) => {
        const qs = new URLSearchParams();
        if (params?.status) qs.set("status", params.status);
        if (params?.taskType) qs.set("taskType", params.taskType);
        const query = qs.toString();
        return request<{ tasks: any[] }>(`/v2/tasks/tasks/${businessId}${query ? `?${query}` : ""}`);
      },
      create: (data: { businessId: string; title: string; description?: string; taskType?: string; priority?: string; source?: string; referenceId?: string; category?: string; dueAt?: string; assignedTo?: string }) =>
        request<{ success: boolean; task: any }>("/v2/tasks/tasks", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (taskId: string, data: { title?: string; description?: string; priority?: string; status?: string; category?: string; assignedTo?: string | null; resolutionNotes?: string | null; dueAt?: string | null }) =>
        request<{ success: boolean; task: any }>(`/v2/tasks/tasks/${taskId}`, {
          method: "PATCH",
          body: JSON.stringify(data),
        }),
      delete: (taskId: string) =>
        request<{ success: boolean }>(`/v2/tasks/tasks/${taskId}`, { method: "DELETE" }),
      autoGenerate: (businessId: string) =>
        request<{ success: boolean; created: number; tasks: any[] }>(`/v2/tasks/auto-generate/${businessId}`, { method: "POST" }),
      stats: (businessId: string) =>
        request<{ total: number; pending: number; inProgress: number; overdue: number; escalated: number; done: number; highPriority: number; recurring: number }>(`/v2/tasks/stats/${businessId}`),
      report: (businessId: string, days = 30) =>
        request<{
          report: {
            windowDays: number;
            totalIssues: number;
            openIssues: number;
            resolvedIssues: number;
            overdueIssues: number;
            escalatedIssues: number;
            highPriorityOpen: number;
            recurringIssuesOpen: number;
            postResolutionRecurrences: number;
            resolutionRate: number;
            avgResolutionHours: number | null;
            recurringIssues: {
              issueKey: string;
              category: string;
              label: string;
              taskCount: number;
              occurrences: number;
              openCount: number;
              resolvedCount: number;
              recurredAfterResolutionCount: number;
              lastSeenAt: string;
            }[];
            recentResolutions: {
              id: string;
              title: string;
              category: string;
              label: string;
              resolutionNotes: string;
              assignedTo: string | null;
              completedAt: string;
            }[];
            needsAttention: {
              id: string;
              title: string;
              category: string;
              label: string;
              status: string;
              priority: string;
              dueAt: string | null;
              occurrenceCount: number;
              recurredAfterResolution: boolean;
            }[];
          };
        }>(`/v2/tasks/report/${businessId}?days=${days}`),
      digest: (businessId: string, days = 7) =>
        request<{ sent: boolean; subject: string }>(`/v2/tasks/digest/${businessId}`, {
          method: "POST",
          body: JSON.stringify({ days }),
        }),
    },
    // Instagram @Mentions
    instagram: {
      sync: (businessId: string) =>
        request<{ success: boolean; synced: number; mentions: any[] }>(`/v2/instagram/sync/${businessId}`, { method: "POST" }),
      mentions: (businessId: string, replied?: string) =>
        request<{ mentions: any[] }>(`/v2/instagram/mentions/${businessId}${replied ? `?replied=${replied}` : ""}`),
      reply: (data: { mentionId: string; replyText: string }) =>
        request<{ success: boolean; mention: any }>("/v2/instagram/reply", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      stats: (businessId: string) =>
        request<{ total: number; unreplied: number; positive: number; negative: number }>(`/v2/instagram/stats/${businessId}`),
    },
    // Google GBP
    gbp: {
      reviews: (businessId: string, params?: { status?: string; minRating?: number; sort?: string }) => {
        const qs = new URLSearchParams();
        if (params?.status) qs.set("status", params.status);
        if (params?.minRating) qs.set("minRating", params.minRating.toString());
        if (params?.sort) qs.set("sort", params.sort);
        const query = qs.toString();
        return request<{ reviews: any[]; total: number }>(`/v2/gbp/reviews/${businessId}${query ? `?${query}` : ""}`);
      },
      reply: (data: { reviewId: string; replyText: string }) =>
        request<{ success: boolean; review: any; postedToGoogle: boolean }>("/v2/gbp/reviews/reply", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      bulkReply: (data: { reviewIds: string[]; replyText: string }) =>
        request<{ success: boolean; updatedCount: number }>("/v2/gbp/reviews/bulk-reply", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      deleteReview: (reviewId: string) =>
        request<{ success: boolean }>(`/v2/gbp/reviews/${reviewId}`, { method: "DELETE" }),
      sync: (businessId: string) =>
        request<{ success: boolean; synced: number }>(`/v2/gbp/sync/${businessId}`, { method: "POST" }),
      stats: (businessId: string) =>
        request<{ total: number; needsReply: number; replied: number; averageRating: number | null; ratingDistribution: { rating: number; count: number }[] }>(`/v2/gbp/stats/${businessId}`),
    },
  },
  consent: {
    status: () =>
      request<{ consents: { id: string; userId: string; type: string; granted: boolean; context: string | null; createdAt: string }[] }>("/auth/consent-status"),
    save: (consents: { type: string; granted: boolean; context?: string }[]) =>
      request<{ consents: any[] }>("/auth/consent", {
        method: "POST",
        body: JSON.stringify({ consents }),
      }),
  },
  payments: {
    plans: () =>
      request<{ plans: any[] }>("/payments/plans"),
    subscription: () =>
      request<{ subscription: any | null; previous?: any | null }>("/payments/subscription"),
    createSubscription: (planId: string) =>
      request<{ subscription: any; shortUrl: string | null; keyId?: string; razorpaySubscriptionId?: string }>("/payments/create-subscription", {
        method: "POST",
        body: JSON.stringify({ planId }),
      }),
    updateSubscription: (planId: string) =>
      request<{ subscription: any; upgrade: boolean; immediate: boolean; scheduledDate?: string; message: string }>("/payments/update-subscription", {
        method: "POST",
        body: JSON.stringify({ planId }),
      }),
    cancelPending: () =>
      request<{ success: boolean }>("/payments/cancel-pending", {
        method: "POST",
      }),
    cancel: () =>
      request<{ success: boolean; refunded?: boolean; message?: string }>("/payments/cancel", {
        method: "POST",
      }),
    creditPacks: () =>
      request<{ packs: { credits: number; amount: number; label: string }[] }>("/payments/credit-packs"),
    creditBalance: () =>
      request<{ balance: any | null }>("/payments/credit-balance"),
    createTopUp: (credits: number) =>
      request<{ shortUrl: string; credits: number; amount: number; id: string }>("/payments/create-top-up", {
        method: "POST",
        body: JSON.stringify({ credits }),
      }),
    autoRecharge: (data: { enabled: boolean; threshold?: number; amount?: number }) =>
      request<{ autoRechargeEnabled: boolean; autoRechargeThreshold: number; autoRechargeAmount: number }>("/payments/auto-recharge", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },
};
