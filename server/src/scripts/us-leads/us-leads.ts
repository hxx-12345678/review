/**
 * US lead builder — free, official sources only.
 *
 *   npx tsx src/scripts/us-leads/us-leads.ts --state TX --city Austin
 *   npx tsx src/scripts/us-leads/us-leads.ts --state TX --zips 78701,78704 --taxonomy "Dentist" --enrich
 *
 * 1. Pulls active organisation records (practices, not individual clinicians)
 *    from the CMS NPPES NPI Registry API v2.1 — free, keyless, updated daily.
 *    Each record has the practice-location phone and the "authorized official"
 *    (usually the owner) as filed with the federal government.
 * 2. With --enrich and GOOGLE_PLACES_API_KEY set, looks each practice up on
 *    Google Places (New) Text Search to read rating, review count and website,
 *    then scores who to contact first. Text Search Pro has a free monthly quota
 *    (5,000 calls at the time of writing); --max-enrich caps spend.
 *
 * Output: server/leads/us-<state>-<city|zips>-<taxonomy>-<date>.csv (git-ignored).
 *
 * Scope: healthcare practices that hold an NPI (dentists, orthodontists,
 * chiropractors, optometrists, physical therapists, med-spa clinics with a
 * medical director, veterinarians do NOT have NPIs). For restaurants, auto
 * repair and salons use the city/state datasets listed in
 * docs/GTM-US-FIRST-LEADS-AND-PRICING.md.
 *
 * This script only reads public registries. It sends nothing to anyone.
 */

import * as fs from "fs";
import * as path from "path";
import { dedupeLeads, leadsToCsv, npiResultToLead, scoreLead, type Lead, type NpiResult } from "./npi-leads.lib";

const NPI_API = "https://npiregistry.cms.hhs.gov/api/";
const PAGE = 200; // API maximum per request
const MAX_SKIP = 1000; // API stops paging past skip=1000; narrow by ZIP for big cities
const PLACES_API = "https://places.googleapis.com/v1/places:searchText";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const next = process.argv[i + 1];
  return next && !next.startsWith("--") ? next : "true";
}

function loadDotEnv(): void {
  const envPath = path.resolve(__dirname, "../../../.env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eq = trimmed.indexOf("=");
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchNpiPage(params: Record<string, string>, skip: number): Promise<NpiResult[]> {
  const qs = new URLSearchParams({ version: "2.1", enumeration_type: "NPI-2", limit: String(PAGE), skip: String(skip), ...params });
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${NPI_API}?${qs}`, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body: any = await res.json();
      if (body?.Errors?.length) throw new Error(body.Errors.map((e: any) => e.description).join("; "));
      return Array.isArray(body?.results) ? body.results : [];
    } catch (err: any) {
      if (attempt === 3) throw err;
      await sleep(1000 * attempt);
    }
  }
  return [];
}

async function pullNpi(base: Record<string, string>): Promise<NpiResult[]> {
  const all: NpiResult[] = [];
  for (let skip = 0; skip <= MAX_SKIP; skip += PAGE) {
    const page = await fetchNpiPage(base, skip);
    all.push(...page);
    if (page.length < PAGE) return all;
    await sleep(300); // be polite to a free public API
  }
  console.warn(`  ! hit the ${MAX_SKIP + PAGE}-record paging ceiling for ${JSON.stringify(base)} — split by --zips to get the rest`);
  return all;
}

async function enrich(lead: Lead, apiKey: string, benchmark: number): Promise<void> {
  const res = await fetch(PLACES_API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "places.displayName,places.rating,places.userRatingCount,places.websiteUri,places.googleMapsUri,places.nationalPhoneNumber",
    },
    body: JSON.stringify({ textQuery: `${lead.name} ${lead.address} ${lead.city} ${lead.state}`, maxResultCount: 1 }),
    signal: AbortSignal.timeout(15000),
  });
  if (res.ok) {
    const place = ((await res.json()) as any)?.places?.[0];
    if (place) {
      lead.googleName = place.displayName?.text;
      lead.rating = typeof place.rating === "number" ? place.rating : undefined;
      lead.reviewCount = typeof place.userRatingCount === "number" ? place.userRatingCount : 0;
      if (lead.rating === undefined && lead.reviewCount === 0) lead.rating = 0;
      lead.website = place.websiteUri;
      lead.mapsUrl = place.googleMapsUri;
    }
  } else {
    console.warn(`  ! Places lookup failed for ${lead.name}: HTTP ${res.status}`);
  }
  const { priority, reason } = scoreLead(lead, benchmark);
  lead.priority = priority;
  lead.reason = reason;
}

async function main(): Promise<void> {
  loadDotEnv();
  const state = arg("state")?.toUpperCase();
  const city = arg("city");
  const zips = arg("zips")?.split(",").map((z) => z.trim()).filter(Boolean) ?? [];
  const taxonomy = arg("taxonomy") ?? "Dentist";
  const doEnrich = arg("enrich") === "true";
  const maxEnrich = Number(arg("max-enrich") ?? 300);
  const benchmark = Number(arg("benchmark-reviews") ?? 150);

  if (!state || (!city && zips.length === 0)) {
    console.error('Usage: --state TX (--city Austin | --zips 78701,78704) [--taxonomy "Dentist"] [--enrich] [--max-enrich 300]');
    process.exit(1);
  }

  const queries: Record<string, string>[] = zips.length
    ? zips.map((postal_code) => ({ state, postal_code, taxonomy_description: taxonomy }))
    : [{ state, city: city!, taxonomy_description: taxonomy }];

  const raw: NpiResult[] = [];
  for (const q of queries) {
    console.log(`→ NPI registry: ${JSON.stringify(q)}`);
    raw.push(...(await pullNpi(q)));
  }
  let leads = dedupeLeads(raw.map(npiResultToLead).filter((l): l is Lead => l !== null));
  console.log(`  ${raw.length} records → ${leads.length} unique active practices with a valid phone`);

  if (doEnrich) {
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
      console.warn("  ! --enrich needs GOOGLE_PLACES_API_KEY in server/.env; skipping enrichment");
    } else {
      const batch = leads.slice(0, maxEnrich);
      console.log(`→ Google Places review signal for ${batch.length} practices`);
      for (const [i, lead] of batch.entries()) {
        await enrich(lead, apiKey, benchmark);
        if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${batch.length}`);
        await sleep(120);
      }
      leads = [...leads].sort((a, b) => (b.priority ?? -1) - (a.priority ?? -1));
    }
  }

  const outDir = path.resolve(__dirname, "../../../leads");
  fs.mkdirSync(outDir, { recursive: true });
  const where = (city ?? zips.join("-")).toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const what = taxonomy.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const file = path.join(outDir, `us-${state.toLowerCase()}-${where}-${what}-${new Date().toISOString().slice(0, 10)}.csv`);
  fs.writeFileSync(file, leadsToCsv(leads));
  console.log(`✓ ${leads.length} leads → ${file}`);
}

main().catch((err) => {
  console.error("Lead build failed:", err?.message ?? err);
  process.exit(1);
});
