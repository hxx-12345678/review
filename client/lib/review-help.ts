/**
 * Customer review writing help that works without the server (fallbacks) and the
 * speech-recognition locale. Mirrors server/src/utils/review-draft.ts: nothing is ever
 * added that the customer didn't say or tick.
 */

const FILLERS_EN = /\b(um+|uh+|erm+|hmm+|you know|i mean|like,|kind of like|sort of like)\b[,]?\s*/gi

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

/** A draft from only the customer's words and ticked options — no opener, no closer. */
export function groundedFallbackDraft(customerWords: string, selectedTopics: string[]): string {
  const words = tidyTranscriptBasic(customerWords)
  const lowerWords = words.toLowerCase()
  const extra = selectedTopics
    .map((t) => t.trim())
    .filter((t) => t && !lowerWords.includes(t.toLowerCase()))
    .map((t, i) => (i > 0 && /^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t))
  if (!extra.length) return words
  const list = extra.length === 1 ? extra[0] : `${extra.slice(0, -1).join(", ")} and ${extra[extra.length - 1]}`
  const sentence = `${list.charAt(0).toUpperCase()}${list.slice(1)}.`
  return words ? `${words} ${sentence}` : sentence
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
  if (ENGLISH_BY_COUNTRY[country]) return ENGLISH_BY_COUNTRY[country]
  if (/^en-/i.test(device)) return device
  return opts.isUS ? "en-US" : "en-IN"
}
