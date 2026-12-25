import assert from "node:assert/strict"
import test from "node:test"
import { guestCountry, guestDefaultLanguage, guestLanguageOptions } from "./guest-language"
import { groundedFallbackDraft, speechLocale } from "./review-help"
import { localizeOptionLabel, mcqText } from "./review-localization"

test("country comes from the stored value, then the address", () => {
  assert.equal(guestCountry({ country: "CA" }), "CA")
  assert.equal(guestCountry({ country: "uk" }), "GB")
  assert.equal(guestCountry({ location: "1250 Rue Peel, Montréal, QC H3B 4W8, Canada" }), "CA")
  assert.equal(guestCountry({ location: "100 Queen St W, Toronto, ON M5H 2N2" }), "CA")
  assert.equal(guestCountry({ location: "233 S Wacker Dr, Chicago, IL 60606" }), "US")
  assert.equal(guestCountry({ location: "10 Downing St, London SW1A 2AA, United Kingdom" }), "GB")
  assert.equal(guestCountry({ location: "MG Road, Bengaluru" }), "IN")
  assert.equal(guestCountry(null), "IN")
})

test("Canada offers English and French; UK guests never see the India picker", () => {
  assert.deepEqual(guestLanguageOptions("CA"), ["english", "french"])
  assert.deepEqual(guestLanguageOptions("US"), ["english", "spanish"])
  assert.deepEqual(guestLanguageOptions("GB"), ["english"])
  assert.deepEqual(guestLanguageOptions("GB", "fr-FR"), ["english", "french"])
  assert.equal(guestDefaultLanguage(guestLanguageOptions("CA", "fr-CA"), "fr-CA"), "french")
  assert.equal(guestDefaultLanguage(guestLanguageOptions("CA", "en-CA"), "en-CA"), "english")
  assert.equal(guestDefaultLanguage(guestLanguageOptions("US", "es-MX"), "es-MX"), "spanish")
})

test("French guests get French chips, screen text and voice locale", () => {
  assert.equal(localizeOptionLabel("Takeout / Delivery", "french"), "Pour emporter / Livraison")
  assert.equal(localizeOptionLabel("Parking", "french"), "Stationnement")
  assert.equal(mcqText("french", "reviewPostGoogle"), "Publier mon avis sur Google")
  assert.equal(speechLocale("french", { country: "CA" }), "fr-CA")
})

test("offline draft is in the guest's language, never English labels", () => {
  assert.equal(groundedFallbackDraft("", ["Taste & Flavor", "Freshness"], 5, "french"), "J'ai apprécié : goût et saveur, fraîcheur.")
  assert.equal(groundedFallbackDraft("la soupe était froide", ["Wait Time"], 2, "french"), "La soupe était froide. Points décevants : temps d'attente.")
  assert.equal(groundedFallbackDraft("", ["Service"], 3, "spanish"), "Podría mejorar: servicio.")
  // English is unchanged
  assert.equal(groundedFallbackDraft("great carnitas", ["Friendliness"], 5), "Great carnitas. I liked the friendliness.")
})
