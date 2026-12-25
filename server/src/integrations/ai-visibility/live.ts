/**
 * Live AI visibility check.
 *
 * Asks real AI models (with web search on) the questions a customer would ask,
 * then reads each answer: was the business named, where in the list, which
 * other businesses were named, and which websites the answer used.
 *
 * Answers vary from run to run, so every question is asked more than once and
 * the result is a rate with its sample size, never a single yes/no.
 */
import { getOpenRouterConfig } from "../../config/env";

export type LiveEngineId = "openai" | "perplexity" | "gemini";

export interface LiveEngine {
  id: LiveEngineId;
  label: string;
  model: string;
}

/** Models are overridable so a retired model can be swapped without a deploy of code. */
export function liveEngines(): LiveEngine[] {
  return [
    { id: "openai", label: "ChatGPT (OpenAI + web)", model: process.env.AIV_MODEL_OPENAI || "openai/gpt-4.1-mini:online" },
    { id: "perplexity", label: "Perplexity", model: process.env.AIV_MODEL_PERPLEXITY || "perplexity/sonar" },
    { id: "gemini", label: "Gemini (Google + web)", model: process.env.AIV_MODEL_GEMINI || "google/gemini-2.5-flash-lite:online" },
  ];
}

export const LIVE_SAMPLES_PER_QUESTION = 2;
export const LIVE_MAX_QUESTIONS = 5;

export interface LiveAnswer {
  engine: LiveEngineId;
  engineLabel: string;
  query: string;
  sample: number;
  ok: boolean;
  error?: string;
  /** Business named in the answer text, or its own website linked inside the answer. */
  mentioned: boolean;
  /** Its own website is among the sources the answer used. */
  cited: boolean;
  /** 1-based place among the businesses the answer listed, when it was listed. */
  position: number | null;
  listed: number;
  answer: string;
  snippet: string;
  citations: string[];
  competitors: string[];
  costUsd: number;
  latencyMs: number;
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const LEGAL_SUFFIX = /\b(llc|l\.l\.c|inc|incorporated|ltd|limited|llp|plc|co|company|corp|corporation|pvt|private)\b\.?/g;

export function normalizeName(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’`]s\b/g, "s")
    .replace(/['’`]/g, "")
    .replace(LEGAL_SUFFIX, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function domainOf(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Google Maps links count as "Google Maps", not as google.com search. */
export function sourceLabel(url: string): string {
  const d = domainOf(url);
  if (!d) return "";
  if (/^(maps\.)?google\.[a-z.]+$/.test(d) && /\/maps|maps\.google/.test(url)) return "Google Maps";
  if (/^maps\.app\.goo\.gl$/.test(d)) return "Google Maps";
  return d;
}

function tokens(s: string): string[] {
  return normalizeName(s).split(" ").filter(Boolean);
}

/**
 * Is the business named in this text? Exact phrase first; then a token
 * window match that tolerates "and"/"&", dropped suffixes and small wording
 * changes, but needs most of the distinctive words, so "Joe's" alone does not
 * match "Joe's Plumbing & Heating".
 */
export function matchBusiness(text: string, name: string): boolean {
  const n = normalizeName(name);
  if (!n) return false;
  const hay = ` ${normalizeName(text)} `;
  if (hay.includes(` ${n} `)) return true;
  const nt = n.split(" ").filter((t) => t !== "and");
  if (nt.length < 2) return false;
  const ht = hay.trim().split(" ").filter((t) => t !== "and");
  const need = new Set(nt);
  const w = nt.length;
  for (let i = 0; i + w <= ht.length + 1; i++) {
    const win = new Set(ht.slice(i, i + w + 1));
    let hit = 0;
    for (const t of need) if (win.has(t)) hit++;
    if (hit / need.size >= 0.75 && hit >= 2) return true;
  }
  return false;
}

// Words that make a heading, not a business name.
const GENERIC = new Set(
  (
    "a an the and or of for in on at to with by from near best top great good highly rated recommended popular local " +
    "options option picks pick choices choice list summary conclusion final thoughts tips tip notes note overview " +
    "why how what where when who which key factors factor consider considerations things more other others also " +
    "price prices pricing range cost costs budget affordable location locations address phone hours contact website " +
    "rating ratings reviews review stars star services service specialties specialty highlights highlight features " +
    "pros cons strengths known reputation experience quality customer customers here are some few several " +
    "recommendation recommendations sources source references reference additional resources resource " +
    "emergency availability available open now today tonight 24 7 hour hours day days family friendly " +
    "how choose choosing finding find look looking getting get your you my our their this these those it is"
  ).split(" ")
);

// Review and listing sites the engines bold when citing them; not competitors.
const PLATFORMS = new Set(
  [
    "google", "yelp", "angi", "angie s list", "angies list", "homeadvisor", "home advisor", "thumbtack", "houzz", "porch",
    "bbb", "better business bureau", "tripadvisor", "facebook", "instagram", "nextdoor", "reddit", "yellow pages",
    "yellowpages", "consumer affairs", "consumeraffairs", "birdeye", "trustpilot", "checkatrade", "trustatrader",
    "mybuilder", "rated people", "yell", "opentable", "zocdoc", "healthgrades", "booksy", "fresha", "vagaro",
    "justdial", "zomato", "practo", "taskrabbit", "expertise", "expertise com", "homeguide", "chatgpt", "perplexity", "gemini",
  ].map((s) => s.replace(/[^a-z0-9 ]/g, ""))
);

function cleanCandidate(raw: string): string {
  return raw
    .replace(/\[(\d+)\]/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[#>\-*\s\d.)]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[:.,;\-–—]+$/, "")
    .trim();
}

function looksLikeName(s: string, city: string): boolean {
  if (s.length < 3 || s.length > 60) return false;
  if (/https?:|www\.|\.com\b|\.co\.uk\b|@/i.test(s)) return false;
  if (/\?$/.test(s)) return false;
  if (!/^[A-Z0-9'"’]/.test(s)) return false;
  const words = s.split(/\s+/);
  if (words.length > 8) return false;
  const norm = normalizeName(s);
  if (!norm) return false;
  if (city && normalizeName(city).startsWith(norm)) return false;
  // "Bethany, OK" is a place, not a business.
  if (/,\s*[A-Z]{2}$/.test(s)) return false;
  if (PLATFORMS.has(norm) || norm.startsWith("google ")) return false;
  const meaningful = norm.split(" ").filter((t) => !GENERIC.has(t) && !/^\d+$/.test(t));
  if (meaningful.length === 0) return false;
  // "Rating 4.8" or "4.9 stars" style fragments.
  if (/^\d/.test(s) && /star|rating|review/i.test(s)) return false;
  return true;
}

/**
 * The businesses an answer lists, in order. Reads bold names, numbered items
 * and headings, the three shapes these engines use for recommendations.
 */
export function extractBusinessNames(answer: string, city = ""): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const c = cleanCandidate(raw);
    if (!looksLikeName(c, city)) return;
    const k = normalizeName(c);
    if (seen.has(k)) return;
    // "Joe's Plumbing" after "Joe's Plumbing & Heating" is the same business.
    for (const s of seen) if (s.startsWith(k + " ") || k.startsWith(s + " ")) return;
    seen.add(k);
    found.push(c);
  };
  const lines = answer.split(/\r?\n/);
  const TABLE_RULE = /^\s*\|\s*:?-+/;
  for (let li = 0; li < lines.length; li++) {
    // "**[Name](maps link)**" -> "**Name**"; "[1]" reference marks dropped.
    const line = lines[li]
      .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^()\s]*\))*\)/g, "$1")
      .replace(/\[\d+\]/g, "");
    if (/^\s*\|/.test(line)) {
      if (!TABLE_RULE.test(line) && !TABLE_RULE.test(lines[li + 1] || "")) {
        const cell = line.split("|").map((x) => x.trim()).filter(Boolean)[0];
        if (cell) add(cell);
      }
      continue;
    }
    // "**Pricing:** ask for a quote" is a label, not a name.
    const bold = [...line.matchAll(/\*\*([^*]{2,80})\*\*(\s*:)?/g)]
      .filter((m) => !m[2] && !/:\s*$/.test(m[1]))
      .map((m) => m[1]);
    const numbered = line.match(/^\s*(?:#{1,4}\s*)?\d{1,2}[.)]\s+(.+)$/);
    const heading = line.match(/^\s*#{2,4}\s+(.+)$/);
    if (numbered && !/\*\*/.test(numbered[1])) add(numbered[1].split(/\s[-–—:(]\s?|:\s/)[0]);
    else if (heading && !/\*\*/.test(heading[1])) add(heading[1].split(/\s[-–—]\s|:\s/)[0]);
    // Engines bold business names both in lists and mid-sentence; looksLikeName
    // filters emphasis like "**4.9 stars**" or "**highly rated**".
    for (const b of bold) add(b.split(/\s[-–—]\s|:\s/)[0]);
  }
  return found;
}

function snippetAround(text: string, name: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const words = tokens(name);
  const lower = flat.toLowerCase();
  let at = lower.indexOf(name.toLowerCase());
  if (at < 0 && words[0]) at = lower.indexOf(words[0]);
  if (at < 0) return flat.slice(0, 220) + (flat.length > 220 ? "…" : "");
  const start = Math.max(0, at - 60);
  return (start > 0 ? "…" : "") + flat.slice(start, start + 260) + (flat.length > start + 260 ? "…" : "");
}

/** Read one engine answer into the row we store. */
export function analyzeAnswer(opts: {
  answer: string;
  citations: string[];
  businessName: string;
  website?: string | null;
  city?: string;
}): Pick<LiveAnswer, "mentioned" | "cited" | "position" | "listed" | "snippet" | "competitors"> {
  const { answer, citations, businessName, website, city = "" } = opts;
  const ownDomain = website ? domainOf(website) : "";
  const inlineUrls = [...answer.matchAll(/https?:\/\/[^\s)\]]+/g)].map((m) => m[0]);
  const linksOwn = !!ownDomain && inlineUrls.some((u) => domainOf(u) === ownDomain || domainOf(u).endsWith("." + ownDomain));
  const cited = !!ownDomain && citations.some((u) => domainOf(u) === ownDomain || domainOf(u).endsWith("." + ownDomain));
  const named = matchBusiness(answer, businessName);
  const listedNames = extractBusinessNames(answer, city);
  const idx = listedNames.findIndex((n) => matchBusiness(n, businessName) || matchBusiness(businessName, n));
  const competitors = listedNames.filter((_, i) => i !== idx).filter((n) => !matchBusiness(n, businessName));
  const mentioned = named || linksOwn;
  return {
    mentioned,
    cited,
    position: idx >= 0 ? idx + 1 : null,
    listed: listedNames.length,
    snippet: mentioned ? snippetAround(answer, businessName) : snippetAround(answer, ""),
    competitors,
  };
}

// ---------------------------------------------------------------------------
// Calling the engines
// ---------------------------------------------------------------------------

export function hasLiveEngines(): boolean {
  try {
    return !!getOpenRouterConfig().apiKey;
  } catch {
    return false;
  }
}

interface RawAnswer {
  text: string;
  citations: string[];
  costUsd: number;
}

export async function askEngine(engine: LiveEngine, question: string, timeoutMs = 60000): Promise<RawAnswer> {
  const cfg = getOpenRouterConfig();
  if (!cfg.apiKey) throw new Error("No AI search key is configured");
  const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": cfg.appUrl,
      "X-Title": cfg.appName,
    },
    body: JSON.stringify({
      model: engine.model,
      // The customer's question exactly as asked: no system prompt, no hints
      // about which business we are checking.
      messages: [{ role: "user", content: question }],
      max_tokens: 1200,
      usage: { include: true },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const err: Error & { status?: number } = new Error(`${engine.label} returned ${res.status}${body ? `: ${body.slice(0, 160)}` : ""}`);
    err.status = res.status;
    throw err;
  }
  const data: any = await res.json();
  const msg = data?.choices?.[0]?.message || {};
  const text: string = typeof msg.content === "string" ? msg.content : "";
  if (!text.trim()) throw new Error(`${engine.label} returned an empty answer`);
  const urls = new Set<string>();
  for (const a of msg.annotations || []) {
    const u = a?.url_citation?.url || a?.url;
    if (typeof u === "string") urls.add(u);
  }
  for (const u of data?.citations || []) if (typeof u === "string") urls.add(u);
  for (const s of data?.search_results || []) if (typeof s?.url === "string") urls.add(s.url);
  return { text, citations: [...urls].slice(0, 25), costUsd: Number(data?.usage?.cost) || 0 };
}

function friendlyError(engine: LiveEngine, e: any): string {
  const s = Number(e?.status) || 0;
  if (e?.name !== "TimeoutError" && s !== 429) console.warn(`[ai-visibility] ${engine.model}: ${String(e?.message || e).slice(0, 200)}`);
  if (e?.name === "TimeoutError") return `${engine.label} took too long to answer`;
  if (s === 429 || s === 402) return `${engine.label} was busy and did not answer`;
  if (s >= 500) return `${engine.label} had an error on its side`;
  return `${engine.label} did not answer`;
}

async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function runLiveCheck(opts: {
  questions: string[];
  businessName: string;
  website?: string | null;
  city: string;
  samples?: number;
  engines?: LiveEngine[];
  concurrency?: number;
  ask?: (engine: LiveEngine, q: string) => Promise<RawAnswer>;
  retryDelaysMs?: number[];
  /** Called once per finished answer (success or final failure), never per retry. */
  onProgress?: (done: number, total: number) => void | Promise<void>;
}): Promise<LiveAnswer[]> {
  const engines = opts.engines || liveEngines();
  const samples = opts.samples ?? LIVE_SAMPLES_PER_QUESTION;
  const baseAsk = opts.ask || ((e: LiveEngine, q: string) => askEngine(e, q));
  const retryDelays = opts.retryDelaysMs ?? [2500, 6000];
  // Busy (429), out of in-flight budget (402) and server errors (5xx) usually
  // clear within seconds; retry those, fail fast on anything else.
  const ask = async (e: LiveEngine, q: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await baseAsk(e, q);
      } catch (err: any) {
        const s = Number(err?.status) || 0;
        const retryable = s === 429 || s === 402 || s >= 500 || err?.name === "TimeoutError";
        if (!retryable || attempt >= retryDelays.length) throw err;
        await new Promise((r) => setTimeout(r, retryDelays[attempt]));
      }
    }
  };
  const jobs: { engine: LiveEngine; query: string; sample: number }[] = [];
  for (let s = 1; s <= samples; s++)
    for (const query of opts.questions) for (const engine of engines) jobs.push({ engine, query, sample: s });

  let done = 0;
  return pool(jobs, opts.concurrency ?? 6, async (job) => {
    const row = await answerJob(job);
    done++;
    try {
      await opts.onProgress?.(done, jobs.length);
    } catch {
      // Progress is cosmetic; never fail the check over it.
    }
    return row;
  });

  async function answerJob({ engine, query, sample }: { engine: LiveEngine; query: string; sample: number }): Promise<LiveAnswer> {
    const start = Date.now();
    try {
      const raw = await ask(engine, query);
      const a = analyzeAnswer({
        answer: raw.text,
        citations: raw.citations,
        businessName: opts.businessName,
        website: opts.website,
        city: opts.city,
      });
      return {
        engine: engine.id,
        engineLabel: engine.label,
        query,
        sample,
        ok: true,
        ...a,
        answer: raw.text.slice(0, 6000),
        citations: raw.citations,
        costUsd: raw.costUsd,
        latencyMs: Date.now() - start,
      };
    } catch (e: any) {
      return {
        engine: engine.id,
        engineLabel: engine.label,
        query,
        sample,
        ok: false,
        // Owners see a plain reason; the provider's raw message goes to the server log.
        error: friendlyError(engine, e),
        mentioned: false,
        cited: false,
        position: null,
        listed: 0,
        answer: "",
        snippet: "",
        citations: [],
        competitors: [],
        costUsd: 0,
        latencyMs: Date.now() - start,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

export interface LiveSummary {
  method: "live";
  version: 1;
  ranAt: string;
  city: string;
  samplesPerQuestion: number;
  totalAnswers: number;
  failedAnswers: number;
  namedAnswers: number;
  citedAnswers: number;
  mentionRate: number;
  /** Average 1-based place when the business was in a list. */
  avgPosition: number | null;
  perEngine: { engine: LiveEngineId; label: string; model: string; named: number; total: number; failed: number }[];
  perQuestion: { query: string; named: number; total: number }[];
  /** Answers that quoted star ratings or review counts: reviews are what AI leans on. */
  reviewSignalAnswers: number;
  costUsd: number;
  /** Under 20 answers the rate moves a lot between runs. */
  smallSample: boolean;
}

export interface Competitor {
  name: string;
  answers: number;
  engines: LiveEngineId[];
}

export interface SourceCount {
  source: string;
  answers: number;
  own: boolean;
}

const REVIEW_SIGNAL = /\b\d(\.\d)?\s*(\/\s*5|stars?|-star|★)|\b\d[\d,]*\+?\s+(google\s+)?reviews\b|\brated\s+\d(\.\d)?\b/i;

export function summarizeLive(
  rows: LiveAnswer[],
  opts: { city: string; samples: number; engines?: LiveEngine[]; website?: string | null }
): { summary: LiveSummary; competitors: Competitor[]; sources: SourceCount[] } {
  const engines = opts.engines || liveEngines();
  const ok = rows.filter((r) => r.ok);
  const named = ok.filter((r) => r.mentioned);
  const positions = ok.map((r) => r.position).filter((p): p is number => typeof p === "number");
  const queries = [...new Set(rows.map((r) => r.query))];

  const compMap = new Map<string, { name: string; answers: number; engines: Set<LiveEngineId> }>();
  for (const r of ok) {
    const seenHere = new Set<string>();
    for (const c of r.competitors) {
      let k = normalizeName(c);
      if (!k) continue;
      // "Radiant Plumbing" and "Radiant Plumbing & Air Conditioning" are one business.
      for (const existing of compMap.keys()) {
        if (existing.startsWith(k + " ") || k.startsWith(existing + " ")) {
          k = existing;
          break;
        }
      }
      if (seenHere.has(k)) continue;
      seenHere.add(k);
      const cur = compMap.get(k) || { name: c, answers: 0, engines: new Set<LiveEngineId>() };
      if (c.length > cur.name.length) cur.name = c;
      cur.answers++;
      cur.engines.add(r.engine);
      compMap.set(k, cur);
    }
  }
  const competitors = [...compMap.values()]
    .filter((c) => c.answers >= 2 || ok.length < 6)
    .sort((a, b) => b.answers - a.answers || b.engines.size - a.engines.size)
    .slice(0, 8)
    .map((c) => ({ name: c.name, answers: c.answers, engines: [...c.engines] }));

  const ownDomain = opts.website ? domainOf(opts.website) : "";
  const srcMap = new Map<string, number>();
  for (const r of ok) {
    const here = new Set(r.citations.map(sourceLabel).filter(Boolean));
    for (const s of here) srcMap.set(s, (srcMap.get(s) || 0) + 1);
  }
  const sources = [...srcMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([source, answers]) => ({ source, answers, own: !!ownDomain && (source === ownDomain || source.endsWith("." + ownDomain)) }));

  const summary: LiveSummary = {
    method: "live",
    version: 1,
    ranAt: new Date().toISOString(),
    city: opts.city,
    samplesPerQuestion: opts.samples,
    totalAnswers: ok.length,
    failedAnswers: rows.length - ok.length,
    namedAnswers: named.length,
    citedAnswers: ok.filter((r) => r.cited).length,
    mentionRate: ok.length ? Math.round((named.length / ok.length) * 100) : 0,
    avgPosition: positions.length ? Math.round((positions.reduce((s, p) => s + p, 0) / positions.length) * 10) / 10 : null,
    perEngine: engines.map((e) => {
      const mine = rows.filter((r) => r.engine === e.id);
      const good = mine.filter((r) => r.ok);
      return { engine: e.id, label: e.label, model: e.model, named: good.filter((r) => r.mentioned).length, total: good.length, failed: mine.length - good.length };
    }),
    perQuestion: queries.map((q) => {
      const mine = ok.filter((r) => r.query === q);
      return { query: q, named: mine.filter((r) => r.mentioned).length, total: mine.length };
    }),
    reviewSignalAnswers: ok.filter((r) => REVIEW_SIGNAL.test(r.answer)).length,
    costUsd: Math.round(rows.reduce((s, r) => s + (r.costUsd || 0), 0) * 10000) / 10000,
    smallSample: ok.length < 20,
  };
  return { summary, competitors, sources };
}

// ---------------------------------------------------------------------------
// Next steps, each tied to something the answers showed
// ---------------------------------------------------------------------------

export interface LiveFix {
  id: string;
  title: string;
  why: string;
  evidence: string;
  generateType: "description" | "service_section" | "faq" | "inconsistency" | "response_plan";
  /** Steps the owner does themselves; nothing to generate. */
  checklist?: string[];
}

const LISTING_SITES: Record<string, string> = {
  "Google Maps": "Google Business Profile",
  "yelp.com": "Yelp",
  "tripadvisor.com": "Tripadvisor",
  "tripadvisor.co.uk": "Tripadvisor",
  "angi.com": "Angi",
  "homeadvisor.com": "HomeAdvisor",
  "thumbtack.com": "Thumbtack",
  "bbb.org": "Better Business Bureau",
  "checkatrade.com": "Checkatrade",
  "trustatrader.com": "TrustATrader",
  "mybuilder.com": "MyBuilder",
  "ratedpeople.com": "Rated People",
  "yell.com": "Yell",
  "trustpilot.com": "Trustpilot",
  "facebook.com": "Facebook",
  "nextdoor.com": "Nextdoor",
  "opentable.com": "OpenTable",
  "zocdoc.com": "Zocdoc",
  "healthgrades.com": "Healthgrades",
  "booksy.com": "Booksy",
  "fresha.com": "Fresha",
  "vagaro.com": "Vagaro",
  "carfax.com": "CARFAX",
  "repairpal.com": "RepairPal",
  "justdial.com": "Justdial",
  "zomato.com": "Zomato",
  "practo.com": "Practo",
};

export function buildLiveFixes(input: {
  summary: LiveSummary;
  sources: SourceCount[];
  competitors: Competitor[];
  hasWebsite: boolean;
  praise: { phrase: string; count: number }[];
  missedQuestions: string[];
}): LiveFix[] {
  const { summary, sources, competitors, hasWebsite, praise, missedQuestions } = input;
  const fixes: LiveFix[] = [];
  const total = summary.totalAnswers || 1;

  const listings = sources.filter((s) => LISTING_SITES[s.source]).slice(0, 4);
  if (listings.length) {
    const names = listings.map((s) => LISTING_SITES[s.source]);
    fixes.push({
      id: "listings",
      title: `Make sure you are on ${names.slice(0, 3).join(", ")}`,
      why: "AI answers lean on these sites. If you are missing there, or your details differ, AI has less to go on.",
      evidence: listings.map((s) => `${LISTING_SITES[s.source]} used in ${s.answers} of ${total} answers`).join(" · "),
      generateType: "inconsistency",
      checklist: [
        ...names.map((n) => `Claim or check your ${n} listing: same name, address, phone and website everywhere`),
        "Add your main services and service area to each listing",
      ],
    });
  }

  if (summary.reviewSignalAnswers > 0) {
    fixes.push({
      id: "reviews",
      title: "Get more recent Google reviews",
      why: "AI answers quote star ratings and review counts when choosing who to recommend. More recent reviews give it more to quote.",
      evidence: `${summary.reviewSignalAnswers} of ${total} answers quoted ratings or review counts`,
      generateType: "response_plan",
    });
  }

  if (missedQuestions.length) {
    fixes.push({
      id: "faq",
      title: "Answer the questions you were not named for, on your website",
      why: "A clear page that answers these questions in your own words gives AI search something to find and quote.",
      evidence: `Not named for: ${missedQuestions.slice(0, 3).map((q) => `“${q}”`).join(", ")}`,
      generateType: "faq",
    });
  }

  const top = praise[0];
  fixes.push({
    id: "website",
    title: hasWebsite
      ? top
        ? `Say “${top.phrase}” on your website`
        : "Describe your services and area clearly on your website"
      : "Add a simple website",
    why: hasWebsite
      ? "AI repeats what it can read. Put what customers praise, your services and your town in plain words on your site."
      : "No website is on your profile. One page with services, area, hours and contact details gives AI a source it can cite.",
    evidence: hasWebsite
      ? summary.citedAnswers
        ? `Your site was used as a source in ${summary.citedAnswers} of ${total} answers`
        : `Your site was not used as a source in any of ${total} answers${top ? ` · customers praise “${top.phrase}” (${top.count}×)` : ""}`
      : "No website on your business profile",
    generateType: "service_section",
  });

  if (competitors[0] && summary.namedAnswers < total / 2) {
    fixes.push({
      id: "compare",
      title: `See what ${competitors[0].name} has that AI picks up`,
      why: "Open the answers that name them and note what AI says: review count, specialities, hours. Match what is true for you.",
      evidence: `${competitors[0].name} named in ${competitors[0].answers} of ${total} answers`,
      generateType: "description",
      checklist: [
        `Read the answers below that name ${competitors[0].name}`,
        "Note the reasons AI gives (reviews, services, hours, location)",
        "Add the ones that are true for you to your website and Google profile",
      ],
    });
  }
  return fixes.slice(0, 4);
}
