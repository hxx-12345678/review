/**
 * Customer review writing help that stays inside the rules.
 *
 * The line we hold (FTC 16 CFR 465 and Google's Maps content policy):
 *  - the review must come from the customer's real experience, in their words;
 *  - AI may phrase, shorten, punctuate and translate what the customer said, but never add
 *    a fact, item, number, name or opinion the customer did not give;
 *  - the business never supplies wording or steers content (no signature items,
 *    no staff names, no "mention X");
 *  - the customer sees the text, can change all of it, and decides whether to post.
 *
 * Two modes:
 *  - "draft": turn the customer's own notes (typed or spoken) and the options they ticked
 *    into a short review;
 *  - "tidy": clean up a spoken or typed review (punctuation, filler words, repeats) without
 *    changing what it says.
 */

export type DraftMode = "draft" | "tidy";
export type DraftLength = "short" | "detailed";

const FILLERS_EN = /\b(um+|uh+|erm+|hmm+|you know|i mean|like,|kind of like|sort of like)\b[,]?\s*/gi;

/** Words in the customer's input (notes + ticked options). */
export function inputWordCount(customerWords: string, selectedTopics: string[]): number {
  const text = `${customerWords} ${selectedTopics.join(" ")}`.trim();
  return text ? text.split(/\s+/).length : 0;
}

/**
 * How long the draft may be. A draft is never much longer than what the customer gave us:
 * three ticked options become one or two sentences, not a paragraph.
 */
export function draftWordBudget(customerWords: string, selectedTopics: string[], length: DraftLength): { min: number; max: number } {
  const words = inputWordCount(customerWords, selectedTopics);
  const base = Math.max(12, Math.round(words * 2) + selectedTopics.length * 5);
  const max = length === "detailed" ? Math.min(90, Math.max(30, base + 20)) : Math.min(50, Math.max(18, base));
  return { min: Math.min(8, max), max };
}

/** True when there is enough of the customer's own input to write from. */
export function hasCustomerInput(customerWords: string, selectedTopics: string[]): boolean {
  return customerWords.trim().length >= 3 || selectedTopics.length > 0;
}

const NUMBER_RE = /(?:[$₹€£]\s?)?\d+(?:[.,:]\d+)*\s?(?:%|percent|minutes?|mins?|hours?|hrs?|days?|weeks?|years?|dollars?|bucks|rupees?|stars?)?/gi;

function digitsIn(text: string): Set<string> {
  return new Set((text.match(NUMBER_RE) ?? []).map((m) => m.replace(/[^\d.]/g, "")).filter(Boolean));
}

/**
 * Details in the draft that the customer never gave: numbers (prices, waits, counts) and
 * capitalised names. Returns what was added, so the caller can reject the draft.
 * Names: a capitalised word mid-sentence that appears nowhere in the input, the business
 * name, or the selected options.
 */
export function ungroundedDetails(draft: string, source: string, businessName = ""): string[] {
  const added: string[] = [];
  const srcDigits = digitsIn(source);
  for (const d of digitsIn(draft)) if (!srcDigits.has(d)) added.push(d);

  const allowed = `${source} ${businessName}`.toLowerCase();
  const common = new Set(["I", "I'm", "I've", "I'd", "I'll", "Google", "OK", "Okay"]);
  const sentences = draft.split(/(?<=[.!?])\s+/);
  for (const s of sentences) {
    const words = s.split(/\s+/).slice(1); // the first word of a sentence is capitalised anyway
    for (const raw of words) {
      const w = raw.replace(/[^\p{L}'’-]/gu, "");
      if (!w || !/^\p{Lu}/u.test(w) || common.has(w)) continue;
      if (!allowed.includes(w.toLowerCase())) added.push(w);
    }
  }
  return [...new Set(added)];
}

/** Deterministic clean-up of spoken text when no AI provider is available. */
export function tidyTranscriptBasic(text: string): string {
  let t = ` ${text} `.replace(FILLERS_EN, " ");
  t = t.replace(/\b(\w+)(\s+\1\b)+/gi, "$1"); // "the the" → "the"
  t = t.trim().replace(/^(?:(?:ok(?:ay)?|well|so)\b[,]?\s+)+/i, ""); // spoken lead-in "okay so…"
  t = t.replace(/\s+([,.!?])/g, "$1").replace(/\s{2,}/g, " ").trim();
  if (!t) return "";
  t = t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_m, p: string, c: string) => p + c.toUpperCase());
  t = t.replace(/\bi\b/g, "I");
  if (!/[.!?।]$/.test(t)) t += ".";
  return t;
}

export const DRAFT_SYSTEM_PROMPT = `You help a customer put THEIR OWN experience into a short review. You are a writing aid, not an author.

RULES (all mandatory):
1. Use ONLY what the customer gave: their own words and the options they ticked. Do not add any fact, dish, product, service, price, number, time, person, name, comparison or opinion that is not in their input.
2. Keep their meaning and their strength of feeling. Never make it more positive or more negative than they did, and match the star rating they chose.
3. First person, plain everyday language. Short sentences are fine. No marketing words, no emojis, no hashtags.
4. Do not mention staff names, even if present in the input, unless the customer typed the name themselves in their own words.
5. Never invent a reason to recommend the business, and never tell other people what to do ("you must try", "go here").
6. Keep EVERY point the customer made (good and bad). The word limit is a ceiling for your wording, never a reason to drop one of their points. If the input is thin, write less — one honest sentence is better than padding.
7. Do not state the star rating or count stars ("five stars", "4/5").
8. Output only the review text — no quotation marks, labels or notes.`;

export const TIDY_SYSTEM_PROMPT = `You clean up a customer's own review text, usually dictated by voice.

Do: add punctuation and capital letters, remove filler words (um, uh, like, you know), remove accidental repeats, fix obvious speech-to-text mistakes, split run-on sentences.
Do not: add, remove or change any fact or opinion; change the tone; make it longer; add a recommendation or a closing line; translate (keep the same language and script).
Output only the cleaned text.`;

export function buildDraftPrompt(opts: {
  customerWords: string;
  selectedTopics: string[];
  rating?: number;
  businessName?: string;
  industryLabel?: string;
  length: DraftLength;
  languageInstruction: string;
}): string {
  const { min, max } = draftWordBudget(opts.customerWords, opts.selectedTopics, opts.length);
  const lines = [
    opts.businessName && opts.businessName !== "a local business" ? `Business: ${opts.businessName}` : "",
    opts.industryLabel ? `Business category: ${opts.industryLabel}` : "",
    `Star rating the customer chose: ${opts.rating ?? "not given"}/5`,
    `Customer's own words: "${opts.customerWords.trim() || "(none — use only the ticked options)"}"`,
    opts.selectedTopics.length ? `Options the customer ticked about their visit: ${opts.selectedTopics.join("; ")}` : "",
    "",
    `Length: ${min}–${max} words.`,
    `Language: ${opts.languageInstruction}`,
    "",
    "Write the review now using only the input above.",
  ];
  return lines.filter((l, i) => l !== "" || i > 0).join("\n");
}

export function buildTidyPrompt(text: string, languageInstruction: string): string {
  return `Language and script to keep: ${languageInstruction}\n\nText to clean up:\n"""${text.trim()}"""`;
}

/**
 * Draft without AI: only the customer's own words (cleaned) and the options they ticked.
 * No opening line, no closing line, no sentiment the customer didn't express.
 */
export function groundedFallbackDraft(customerWords: string, selectedTopics: string[]): string {
  const words = tidyTranscriptBasic(customerWords);
  const lowerWords = words.toLowerCase();
  const extra = selectedTopics
    .map((t) => t.trim())
    .filter((t) => t && !lowerWords.includes(t.toLowerCase()))
    // "Quick service" → "quick service" after the first item (keep acronyms and names like "WiFi", "BBQ").
    .map((t, i) => (i > 0 && /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t));
  if (!extra.length) return words;
  const list = extra.length === 1 ? extra[0] : `${extra.slice(0, -1).join(", ")} and ${extra[extra.length - 1]}`;
  const sentence = `${list.charAt(0).toUpperCase()}${list.slice(1)}.`;
  return words ? `${words} ${sentence}` : sentence;
}
