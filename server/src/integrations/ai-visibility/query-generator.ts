/**
 * Questions a customer would type into an AI assistant, per industry and
 * country. Plain consumer wording, the town named in the question (the
 * engines do not know where the asker is), and no business name: we measure
 * whether AI recommends you, not whether it knows you when asked by name.
 */

type Country = "US" | "GB" | "IN" | "OTHER";

interface Noun {
  one: string;
  /** Question that carries the urgent / price / speciality intent. */
  intent: string;
}

const US: Record<string, Noun> = {
  DENTAL: { one: "dentist", intent: "I need an emergency dentist in {city}. Who should I call?" },
  MEDICAL: { one: "doctor's office", intent: "Which clinic in {city} can see me quickly without a long wait?" },
  SALON: { one: "hair salon", intent: "Where can I get a great haircut and color in {city}?" },
  GYM: { one: "gym", intent: "Which gym in {city} has good trainers and isn't overcrowded?" },
  FITNESS: { one: "fitness studio", intent: "Which fitness studio in {city} is good for beginners?" },
  HOME_SERVICES: { one: "home repair company", intent: "I need someone reliable for a repair at my house in {city}. Who should I call?" },
  ELECTRICAL: { one: "electrician", intent: "I need a licensed electrician in {city} soon. Who's reliable?" },
  RESTAURANT: { one: "restaurant", intent: "Where should I go for a really good dinner in {city}?" },
  CAFE: { one: "coffee shop", intent: "Where's a good coffee shop in {city} to sit and work?" },
  BAKERY: { one: "bakery", intent: "Which bakery in {city} makes the best custom cakes?" },
  QUICK_SERVICE: { one: "quick bite spot", intent: "Where can I grab a quick, good lunch in {city}?" },
  HOTEL: { one: "hotel", intent: "Which hotel in {city} is best value for a short stay?" },
  AUTO: { one: "auto repair shop", intent: "Where can I get my car fixed in {city} at a fair price?" },
  AUTO_DEALER: { one: "car dealership", intent: "Which car dealership in {city} is honest to deal with?" },
  ELECTRONICS: { one: "electronics store", intent: "Where should I buy a laptop in {city}?" },
  ELECTRONICS_REPAIR: { one: "phone repair shop", intent: "Where can I get my phone screen fixed same day in {city}?" },
  ELECTRICAL_RETAIL: { one: "appliance store", intent: "Where should I buy a new appliance in {city}?" },
  RETAIL: { one: "local shop", intent: "Which local shops in {city} do people recommend?" },
  EDUCATION: { one: "tutoring center", intent: "Who's the best tutor for my kid in {city}?" },
  PET_CARE: { one: "vet", intent: "Which vet in {city} is good with nervous pets?" },
  REAL_ESTATE: { one: "real estate agent", intent: "Which real estate agent in {city} should I use to sell my house?" },
  PROFESSIONAL_SERVICES: { one: "accountant", intent: "Who's a good small-business accountant in {city}?" },
};

const GB: Record<string, Noun> = {
  ...US,
  MEDICAL: { one: "private GP", intent: "Where can I see a private GP quickly in {city}?" },
  SALON: { one: "hair salon", intent: "Where can I get a great cut and colour in {city}?" },
  GYM: { one: "gym", intent: "Which gym in {city} has good trainers and isn't packed?" },
  HOME_SERVICES: { one: "local tradesperson", intent: "I need a reliable tradesperson for a job at home in {city}. Who should I call?" },
  ELECTRICAL: { one: "electrician", intent: "I need a qualified electrician in {city} soon. Who's reliable?" },
  CAFE: { one: "café", intent: "Where's a nice café in {city} to sit and work?" },
  QUICK_SERVICE: { one: "takeaway", intent: "What's the best takeaway in {city}?" },
  AUTO: { one: "garage", intent: "Where can I get an MOT and repairs done in {city} at a fair price?" },
  ELECTRONICS_REPAIR: { one: "phone repair shop", intent: "Where can I get my phone screen fixed same day in {city}?" },
  EDUCATION: { one: "tutor", intent: "Who's the best tutor for my child in {city}?" },
  REAL_ESTATE: { one: "estate agent", intent: "Which estate agent in {city} should I use to sell my house?" },
  PROFESSIONAL_SERVICES: { one: "accountant", intent: "Who's a good small-business accountant in {city}?" },
};

const IN: Record<string, Noun> = {
  ...GB,
  MEDICAL: { one: "clinic", intent: "Which clinic in {city} has good doctors and short waiting times?" },
  HOME_SERVICES: { one: "home repair service", intent: "I need a reliable plumber or electrician in {city}. Who should I call?" },
  QUICK_SERVICE: { one: "fast food place", intent: "Where can I get a quick, good meal in {city}?" },
  AUTO: { one: "car service centre", intent: "Which car service centre in {city} is honest and fairly priced?" },
  RESTAURANT: { one: "restaurant", intent: "Which family restaurant in {city} has the best food?" },
  REAL_ESTATE: { one: "property dealer", intent: "Which property consultant in {city} is trustworthy?" },
};

function tableFor(country: Country) {
  return country === "GB" ? GB : country === "IN" ? IN : US;
}

export function normalizeCountry(c?: string | null): Country {
  const u = (c || "").toUpperCase();
  if (u === "UK" || u === "GB") return "GB";
  if (u === "US" || u === "USA") return "US";
  if (u === "IN") return "IN";
  return "OTHER";
}

const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ")
);
const COUNTRY_WORDS = /^(usa|us|united states( of america)?|uk|united kingdom|england|scotland|wales|northern ireland|great britain|india)$/i;

/**
 * "123 Main St, Austin, TX 78701, USA" -> "Austin, TX";
 * "10 High St, Guildford GU1 3AA, UK" -> "Guildford"; plain "Austin" stays.
 */
export function cityFromLocation(location?: string | null, country?: string | null): string {
  const parts = (location || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => !COUNTRY_WORDS.test(p));
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0];
  const c = normalizeCountry(country);
  // US: "... , City, ST 12345"
  for (let i = parts.length - 1; i > 0; i--) {
    const m = parts[i].match(/^([A-Z]{2})(\s+\d{5}(-\d{4})?)?$/);
    if (m && US_STATES.has(m[1]) && c !== "GB" && c !== "IN") return `${parts[i - 1]}, ${m[1]}`;
  }
  // Drop postcodes and street lines, keep the last place name.
  const cleaned = parts
    .map((p) => p.replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i, "").replace(/\b\d{5,6}\b/, "").trim())
    .filter((p) => p && !/\d/.test(p));
  if (!cleaned.length) return parts[parts.length - 1];
  // India: "Area, City, State" -> City
  if (c === "IN" && cleaned.length >= 2) return cleaned[cleaned.length - 2];
  return cleaned[cleaned.length - 1];
}

interface Trade {
  re: RegExp;
  one: string;
  gb?: string;
  intent?: string;
  gbIntent?: string;
}

/**
 * The broad industry ("home services") is not what customers type; the trade
 * in the business name usually is ("Anderson Plumbing" -> "plumber").
 */
const TRADES: Trade[] = [
  { re: /plumb/i, one: "plumber", intent: "I have a leak and need a plumber in {city} today. Who should I call?" },
  { re: /\bhvac\b|heat(ing)?\s*(&|and)\s*(air|cool)|air\s*condition|\bcooling\b|furnace/i, one: "HVAC company", gb: "heating engineer", intent: "My AC stopped working. Who's a reliable HVAC company in {city}?", gbIntent: "My boiler stopped working. Who's a reliable heating engineer in {city}?" },
  { re: /boiler|gas\s*safe|\bheating\b/i, one: "heating company", gb: "heating engineer", intent: "Who's a reliable heating company in {city}?", gbIntent: "My boiler stopped working. Who's a reliable heating engineer in {city}?" },
  { re: /electric(al|ian)?\b|\bsparky\b/i, one: "electrician", intent: "I need a licensed electrician in {city} soon. Who's reliable?", gbIntent: "I need a qualified electrician in {city} soon. Who's reliable?" },
  { re: /roof/i, one: "roofer", intent: "My roof is leaking. Who's a trustworthy roofer in {city}?" },
  { re: /garage\s*door/i, one: "garage door company", intent: "My garage door is stuck. Who can fix it fast in {city}?" },
  { re: /pest|extermin|termite/i, one: "pest control company", intent: "Who's the best pest control company in {city} for a quick fix?" },
  { re: /landscap|lawn|garden(ing|er)s?\b/i, one: "landscaper", gb: "gardener", intent: "Who's a reliable landscaper in {city}?", gbIntent: "Who's a reliable gardener in {city}?" },
  { re: /clean(ing|ers)?\b|maid/i, one: "cleaning service", gb: "cleaning company", intent: "Which house cleaning service in {city} is reliable?", gbIntent: "Which cleaning company in {city} is reliable?" },
  { re: /locksmith/i, one: "locksmith", intent: "I'm locked out. Which locksmith in {city} comes fast?" },
  { re: /movers?\b|moving|removal/i, one: "moving company", gb: "removal company", intent: "Which moving company in {city} is careful and fairly priced?", gbIntent: "Which removal company in {city} is careful and fairly priced?" },
  { re: /paint(ing|ers?)\b|decorat/i, one: "painter", gb: "painter and decorator" },
  { re: /handyman/i, one: "handyman" },
  { re: /tree\s*(service|surgeon|care)|arborist/i, one: "tree service", gb: "tree surgeon" },
  { re: /collision|body\s*shop|auto\s*body/i, one: "auto body shop", gb: "body shop", intent: "Where can I get my car's dent fixed properly in {city}?" },
  { re: /\btires?\b|\btyres?\b/i, one: "tire shop", gb: "tyre shop", intent: "Where can I get new tires fitted quickly in {city}?", gbIntent: "Where can I get new tyres fitted quickly in {city}?" },
  { re: /detail(ing)?\b|car\s*wash|valet/i, one: "car detailer", gb: "car valeting service" },
  { re: /barber/i, one: "barber", intent: "Where can I get a really good fade in {city}?" },
  { re: /\bnails?\b/i, one: "nail salon", intent: "Which nail salon in {city} does the best gel nails?" },
  { re: /groom/i, one: "dog groomer", intent: "Which dog groomer in {city} is gentle with nervous dogs?" },
  { re: /\bvet(s|erinary)?\b|animal\s*hospital/i, one: "vet", intent: "Which vet in {city} is good with nervous pets?" },
  { re: /pizz/i, one: "pizza place", intent: "Where's the best pizza in {city}?" },
  { re: /sushi/i, one: "sushi restaurant", intent: "Where's the best sushi in {city}?" },
  { re: /taco|taqueria|mexican|cantina/i, one: "Mexican restaurant", intent: "Where can I get great tacos in {city}?" },
  { re: /\bthai\b/i, one: "Thai restaurant" },
  { re: /\bbbq\b|barbe?cue|smokehouse/i, one: "BBQ restaurant", intent: "Where's the best BBQ in {city}?" },
  { re: /brew(ery|ing)|taproom/i, one: "brewery" },
  { re: /\bpub\b|tavern/i, one: "pub" },
  { re: /bakery|bakehouse/i, one: "bakery" },
  { re: /law(yer)?s?\b|attorney|solicitor|legal/i, one: "lawyer", gb: "solicitor" },
  { re: /\bcpa\b|account(ant|ing)|bookkeep|tax\b/i, one: "accountant" },
  { re: /dental|dentist|orthodont/i, one: "dentist", intent: "I need an emergency dentist in {city}. Who should I call?" },
  { re: /chiropract/i, one: "chiropractor" },
  { re: /physio/i, one: "physiotherapist" },
];

export function tradeFromName(name?: string | null): Trade | null {
  if (!name) return null;
  let best: { t: Trade; at: number } | null = null;
  for (const t of TRADES) {
    const m = name.match(t.re);
    if (m && m.index !== undefined && (!best || m.index < best.at)) best = { t, at: m.index };
  }
  return best?.t ?? null;
}

/** Five default questions. The owner can edit them before running. */
export function generateQueries(industry: string, city: string, businessName?: string, limit = 5, country?: string | null): string[] {
  const table = tableFor(normalizeCountry(country));
  const gb = normalizeCountry(country) === "GB";
  const trade = tradeFromName(businessName);
  const fallback = table[industry] || { one: "local business", intent: "Which local businesses in {city} do people recommend?" };
  const noun: Noun = trade
    ? {
        one: (gb && trade.gb) || trade.one,
        intent:
          (gb && trade.gbIntent) ||
          trade.intent ||
          `I need a good ${(gb && trade.gb) || trade.one} in {city}. Who would you recommend?`,
      }
    : fallback;
  const where = city?.trim() || "my area";
  const article = /^(?:[aeiou]|hvac\b|mot\b)/i.test(noun.one) ? "an" : "a";
  const qs = [
    `What's the best ${noun.one} in {city}?`,
    noun.intent,
    `Can you recommend ${article} ${noun.one} in {city} with great reviews?`,
    `Which ${noun.one} in {city} do locals trust most?`,
    gb ? `Who's the most highly rated ${noun.one} in {city}?` : `Who's the top rated ${noun.one} in {city}?`,
  ];
  return qs.map((q) => q.replace(/\{city\}/g, where)).slice(0, limit);
}
