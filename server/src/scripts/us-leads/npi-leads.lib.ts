/**
 * Pure helpers for the US lead builder (see us-leads.ts).
 *
 * Source of record: the CMS NPPES NPI Registry API v2.1 — free, keyless,
 * updated daily. Organisation records (NPI-2) carry the practice's legal
 * name, practice-location address and phone, which is exactly what a
 * first-touch call or letter needs.
 *
 * Optional second source: Google Places (New) Text Search, used only to read
 * the public review signal (rating, review count, website) that decides who
 * to contact first. Nothing here sends a message to anyone.
 */

export interface NpiAddress {
  address_purpose?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  telephone_number?: string;
}

export interface NpiTaxonomy {
  desc?: string;
  primary?: boolean;
  state?: string;
  license?: string;
}

export interface NpiResult {
  number?: string | number;
  enumeration_type?: string;
  basic?: {
    organization_name?: string;
    status?: string;
    last_updated?: string;
    authorized_official_first_name?: string;
    authorized_official_last_name?: string;
    authorized_official_title_or_position?: string;
    authorized_official_telephone_number?: string;
  };
  addresses?: NpiAddress[];
  taxonomies?: NpiTaxonomy[];
}

export interface Lead {
  npi: string;
  name: string;
  specialty: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  /** Owner/decision maker as filed with CMS (the "authorized official"). */
  decisionMaker: string;
  decisionMakerTitle: string;
  npiLastUpdated: string;
  // Filled by the optional Google enrichment step.
  googleName?: string;
  rating?: number;
  reviewCount?: number;
  website?: string;
  mapsUrl?: string;
  priority?: number;
  reason?: string;
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** US 10-digit phone formatted as (512) 555-0199; anything else → "". */
export function formatUsPhone(raw: unknown): string {
  const digits = clean(raw).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) return "";
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** Turn one NPI organisation record into a lead, or null if it is unusable. */
export function npiResultToLead(result: NpiResult): Lead | null {
  if (result.enumeration_type && result.enumeration_type !== "NPI-2") return null;
  const basic = result.basic ?? {};
  // "A" = active. Deactivated providers are not prospects.
  if (basic.status && basic.status !== "A") return null;
  const name = clean(basic.organization_name);
  if (!name) return null;

  const location = (result.addresses ?? []).find((a) => a.address_purpose === "LOCATION");
  if (!location) return null;
  const phone = formatUsPhone(location.telephone_number);
  if (!phone) return null;

  const primary = (result.taxonomies ?? []).find((t) => t.primary) ?? result.taxonomies?.[0];
  const decisionMaker = [basic.authorized_official_first_name, basic.authorized_official_last_name]
    .map(clean)
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");

  return {
    npi: String(result.number ?? ""),
    name,
    specialty: clean(primary?.desc),
    address: [clean(location.address_1), clean(location.address_2)].filter(Boolean).join(", "),
    city: clean(location.city),
    state: clean(location.state),
    zip: clean(location.postal_code).slice(0, 5),
    phone,
    decisionMaker,
    decisionMakerTitle: clean(basic.authorized_official_title_or_position),
    npiLastUpdated: clean(basic.last_updated),
  };
}

/**
 * Several NPIs often share one practice (group + individual billing entities).
 * Keep one lead per phone number; the most recently updated record wins.
 */
export function dedupeLeads(leads: Lead[]): Lead[] {
  const byPhone = new Map<string, Lead>();
  for (const lead of leads) {
    const existing = byPhone.get(lead.phone);
    if (!existing || lead.npiLastUpdated > existing.npiLastUpdated) byPhone.set(lead.phone, lead);
  }
  return [...byPhone.values()];
}

/**
 * Who to contact first. The product sells best to practices that are
 * clearly active but under-reviewed relative to what wins the local pack,
 * or whose rating is being dragged down — they feel the pain today.
 * Score 0–100; higher = call sooner.
 */
export function scoreLead(lead: Pick<Lead, "rating" | "reviewCount" | "website">, benchmarkReviews = 150): {
  priority: number;
  reason: string;
} {
  if (lead.reviewCount === undefined || lead.rating === undefined) {
    return { priority: 40, reason: "No Google listing matched — verify by phone; may lack a claimed profile" };
  }
  const reasons: string[] = [];
  let score = 30;

  const gap = benchmarkReviews - lead.reviewCount;
  if (gap > 0) {
    score += Math.min(35, Math.round((gap / benchmarkReviews) * 35));
    reasons.push(`${lead.reviewCount} reviews vs ~${benchmarkReviews} for top local results`);
  }
  if (lead.rating < 4.0) {
    score += 25;
    reasons.push(`rating ${lead.rating.toFixed(1)} is below the 4.0 many patients filter on`);
  } else if (lead.rating < 4.5) {
    score += 12;
    reasons.push(`rating ${lead.rating.toFixed(1)} has room to climb`);
  }
  if (lead.reviewCount < 10) {
    // Too small or brand-new: still a prospect, but slower to buy.
    score -= 10;
    reasons.push("very few reviews — may be new or inactive");
  }
  if (lead.reviewCount > benchmarkReviews * 3 && lead.rating >= 4.7) {
    score -= 25;
    reasons.push("already strong on reviews — likely has a tool");
  }
  if (!lead.website) {
    score -= 5;
    reasons.push("no website listed");
  }
  return { priority: Math.max(0, Math.min(100, score)), reason: reasons.join("; ") || "steady profile" };
}

const CSV_COLUMNS: Array<keyof Lead> = [
  "priority",
  "name",
  "specialty",
  "decisionMaker",
  "decisionMakerTitle",
  "phone",
  "address",
  "city",
  "state",
  "zip",
  "rating",
  "reviewCount",
  "website",
  "mapsUrl",
  "reason",
  "npi",
  "npiLastUpdated",
];

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return "";
  const text = String(value);
  // Neutralise spreadsheet formula injection from third-party text.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function leadsToCsv(leads: Lead[]): string {
  const rows = [CSV_COLUMNS.join(",")];
  for (const lead of leads) rows.push(CSV_COLUMNS.map((c) => csvCell(lead[c])).join(","));
  return `${rows.join("\n")}\n`;
}
