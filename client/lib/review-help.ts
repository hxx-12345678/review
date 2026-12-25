/**
 * Customer review writing help that works without the server (fallbacks) and the
 * speech-recognition locale. Mirrors server/src/utils/review-draft.ts: nothing is ever
 * added that the customer didn't say or tick.
 */

import { localizeOptionLabel } from "./review-localization"

const FILLERS_EN =/\b(um+|uh+|erm+|hmm+|you know|i mean|like,|kind of like|sort of like)\b[,]?\s*/gi

/** Punctuate and clean dictated text: fillers, repeated words, capitals, final full stop. */
export function tidyTranscriptBasic(text: string): string {
  let t = ` ${text} `.replace(FILLERS_EN, " ")
  t = t.replace(/\b(\w+)(\s+\1\b)+/gi, "$1")
  t = t.trim().replace(/^(?:(?:ok(?:ay)?|well|so)\b[,]?\s+)+/i, "")
  t = t.replace(/\s+([,.!?])/g, "$1").replace(/\s{2,}/g, " ").trim()
  if (!t) return ""
  t = t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_m, p: string, c: string) => p + c.toUpperCase())
  t = t.replace(/\bi\b/g, "I")
  if (!/[.!?।]$/.test(t)) t += "."
  return t
}

/**
 * A draft from only the customer's words and ticked options — no opener, no closer.
 * With a rating, the ticks are framed the way the customer picked them: under "What did you
 * love?" (4–5★) they were liked, under "What went wrong?" (1–2★) they disappointed, under
 * 3★ they could have been better. Without that, a 2★ customer's complaints read as praise.
 * Used when the AI is unavailable or rate-limited, so it must read like a sentence, never
 * like a list of option labels.
 */
export function groundedFallbackDraft(customerWords: string, selectedTopics: string[], rating?: number, language = "english"): string {
  if (language === "spanish" || language === "french") {
    return groundedFallbackDraftLatin(customerWords, selectedTopics, rating, language)
  }
  const words = tidyTranscriptBasic(customerWords)
  const lowerWords = words.toLowerCase()
  const label = (t: string) => t.replace(/\s*&\s*/g, " and ").replace(/\s*\/\s*/g, " and ")
  const extra = selectedTopics
    .map((t) => t.trim())
    .filter((t) => t && !lowerWords.includes(t.toLowerCase()))
  if (!extra.length) return words
  if (rating === undefined) {
    const items = extra.map((t, i) => (i > 0 && /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t))
    const list = items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
    const sentence = `${list.charAt(0).toUpperCase()}${list.slice(1)}.`
    return words ? `${words} ${sentence}` : sentence
  }
  // option labels are Title Case ("Wait Time"); inside a sentence they read lower case
  const items = extra.map((t) => label(t).toLowerCase())
  const list = items.length === 1 ? items[0] : items.length === 2 ? `${items[0]} and ${items[1]}` : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`
  const sentence =
    rating >= 4 ? `I liked the ${list}.` :
    rating === 3 ? `The ${list} could have been better.` :
    `I was disappointed with the ${list}.`
  return words ? `${words} ${sentence}` : sentence
}

/**
 * Spanish/French version of the grounded fallback: the ticked options are shown in the
 * guest's language (the same labels they tapped) and framed by the rating, so a Québec
 * guest never gets "I liked the..." in English. Still only their own words and ticks.
 */
function groundedFallbackDraftLatin(customerWords: string, selectedTopics: string[], rating: number | undefined, language: "spanish" | "french"): string {
  const words = tidyLatin(customerWords)
  const lowerWords = words.toLowerCase()
  const items = selectedTopics
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => localizeOptionLabel(t, language))
    .filter((t) => !lowerWords.includes(t.toLowerCase()))
    .map((t) => t.toLowerCase())
  if (!items.length) return words
  // After a colon a plain comma list reads naturally, and labels like "goût et saveur"
  // already contain the conjunction, so no "et"/"y" is added between items.
  const list = items.join(", ")
  let sentence: string
  if (language === "french") {
    sentence =
      rating === undefined ? `${list.charAt(0).toUpperCase()}${list.slice(1)}.` :
      rating >= 4 ? `J'ai apprécié : ${list}.` :
      rating === 3 ? `À améliorer : ${list}.` :
      `Points décevants : ${list}.`
  } else {
    sentence =
      rating === undefined ? `${list.charAt(0).toUpperCase()}${list.slice(1)}.` :
      rating >= 4 ? `Me gustó: ${list}.` :
      rating === 3 ? `Podría mejorar: ${list}.` :
      `Me decepcionó: ${list}.`
  }
  return words ? `${words} ${sentence}` : sentence
}

/** Light clean-up for Spanish/French dictation: spacing, first capital, final full stop. */
function tidyLatin(text: string): string {
  let t = text.replace(/\s+([,.!?])/g, "$1").replace(/\s{2,}/g, " ").trim()
  if (!t) return ""
  t = t.charAt(0).toUpperCase() + t.slice(1)
  if (!/[.!?]$/.test(t)) t += "."
  return t
}

/** Looks like raw dictation: several words and no sentence punctuation. */
export function looksLikeRawDictation(text: string): boolean {
  const t = text.trim()
  return t.split(/\s+/).length >= 8 && !/[.!?।]/.test(t)
}

const ENGLISH_BY_COUNTRY: Record<string, string> = {
  US: "en-US",
  CA: "en-CA",
  GB: "en-GB",
  UK: "en-GB",
  IE: "en-IE",
  AU: "en-AU",
  NZ: "en-NZ",
  IN: "en-IN",
  SG: "en-SG",
  AE: "en-GB",
  SA: "en-GB",
  QA: "en-GB",
}

const INDIAN_LANGUAGES: Record<string, string> = {
  hinglish: "hi-IN",
  gujlish: "gu-IN",
  hindi: "hi-IN",
  marathi: "mr-IN",
  gujarati: "gu-IN",
  tamil: "ta-IN",
  telugu: "te-IN",
  bengali: "bn-IN",
  kannada: "kn-IN",
}

/**
 * Speech-recognition language: the review language, in the accent of the business's
 * country (a UK café gets en-GB, not en-IN). Falls back to the phone's own language.
 */
export function speechLocale(language: string, opts: { country?: string | null; isUS?: boolean; deviceLang?: string | null } = {}): string {
  if (INDIAN_LANGUAGES[language]) return INDIAN_LANGUAGES[language]
  const country = (opts.country || (opts.isUS ? "US" : "")).toUpperCase()
  const device = opts.deviceLang || ""
  if (language === "spanish") {
    if (country === "US") return "es-US"
    return /^es-/i.test(device) ? device : "es-US"
  }
  if (language === "french") {
    if (country === "CA") return "fr-CA"
    return /^fr-/i.test(device) ? device : "fr-CA"
  }
  if (ENGLISH_BY_COUNTRY[country]) return ENGLISH_BY_COUNTRY[country]
  if (/^en-/i.test(device)) return device
  return opts.isUS ? "en-US" : "en-IN"
}
