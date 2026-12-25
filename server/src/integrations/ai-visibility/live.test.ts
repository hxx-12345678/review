import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeAnswer,
  buildLiveFixes,
  domainOf,
  extractBusinessNames,
  matchBusiness,
  normalizeName,
  runLiveCheck,
  sourceLabel,
  summarizeLive,
  type LiveEngine,
} from "./live";
import { cityFromLocation, generateQueries } from "./query-generator";

test("normalizeName drops legal suffixes, & and possessives", () => {
  assert.equal(normalizeName("Joe's Plumbing & Heating, LLC"), "joes plumbing and heating");
  assert.equal(normalizeName("The Barbary Ltd."), "barbary");
  assert.equal(normalizeName("Café Rouge"), "cafe rouge");
});

test("matchBusiness: exact, & vs and, suffixes; no partial false positives", () => {
  const name = "Joe's Plumbing & Heating LLC";
  assert.ok(matchBusiness("Try **Joe's Plumbing and Heating** on Main St.", name));
  assert.ok(matchBusiness("1. Joes Plumbing & Heating Inc - fast and fair", name));
  assert.ok(!matchBusiness("Joe's Pizza is great, and so is ABC Heating.", name));
  assert.ok(!matchBusiness("Joe's is a popular choice.", name));
  assert.ok(matchBusiness("Anderson Plumbing has 4.9 stars", "Anderson Plumbing, Inc."));
  assert.ok(!matchBusiness("Anderson Electric has 4.9 stars", "Anderson Plumbing"));
  // Single-word names need the exact word.
  assert.ok(matchBusiness("Akoko is a West African tasting menu.", "Akoko"));
  assert.ok(!matchBusiness("Akokoa Bar", "Akoko"));
});

const ANSWER = `Here are some of the best plumbers in Austin, TX:

1. **Radiant Plumbing & Air Conditioning** – 4.9 stars with 3,000+ Google reviews. ([maps.google.com](https://maps.google.com/?cid=1))
2. **Joe's Plumbing and Heating** – Known for fast emergency service.
3. **S&D Plumbing** - Family owned since 1984.

### Things to Consider
- **Licensing:** Make sure they are licensed in Texas.
- **Pricing:** Ask for a written quote.

**Summary:** All three are highly rated.`;

test("extractBusinessNames reads numbered bold lists and skips headings", () => {
  const names = extractBusinessNames(ANSWER, "Austin, TX");
  assert.deepEqual(names, ["Radiant Plumbing & Air Conditioning", "Joe's Plumbing and Heating", "S&D Plumbing"]);
});

test("extractBusinessNames handles plain numbered lines and markdown tables", () => {
  const plain = "1. Noble Rot Soho: wine bar with food\n2. The Barbary - North African small plates\n3. Rating: 4.5";
  assert.deepEqual(extractBusinessNames(plain), ["Noble Rot Soho", "The Barbary"]);
  const table = "| Name | Rating |\n|---|---|\n| Akoko | 4.8 |\n| Portland | 4.6 |";
  assert.deepEqual(extractBusinessNames(table), ["Akoko", "Portland"]);
});

test("analyzeAnswer: mention, position, competitors, own-site citation", () => {
  const a = analyzeAnswer({
    answer: ANSWER,
    citations: ["https://www.joesplumbing.com/about", "https://www.yelp.com/biz/x"],
    businessName: "Joe's Plumbing & Heating LLC",
    website: "https://joesplumbing.com",
    city: "Austin, TX",
  });
  assert.equal(a.mentioned, true);
  assert.equal(a.cited, true);
  assert.equal(a.position, 2);
  assert.equal(a.listed, 3);
  assert.deepEqual(a.competitors, ["Radiant Plumbing & Air Conditioning", "S&D Plumbing"]);
  assert.match(a.snippet, /Joe's Plumbing/);

  const b = analyzeAnswer({ answer: ANSWER, citations: [], businessName: "Zurn Plumbing", website: null });
  assert.equal(b.mentioned, false);
  assert.equal(b.position, null);
  assert.equal(b.competitors.length, 3);
});

test("domainOf and sourceLabel group Google Maps links", () => {
  assert.equal(domainOf("https://www.Yelp.com/biz/a"), "yelp.com");
  assert.equal(sourceLabel("https://maps.google.com/?cid=1"), "Google Maps");
  assert.equal(sourceLabel("https://www.google.com/maps/place/x"), "Google Maps");
  assert.equal(sourceLabel("https://www.angi.com/x"), "angi.com");
});

const ENGINES: LiveEngine[] = [
  { id: "openai", label: "OpenAI", model: "m1" },
  { id: "perplexity", label: "Perplexity", model: "m2" },
];

test("runLiveCheck samples every question on every engine and survives failures", async () => {
  let calls = 0;
  const rows = await runLiveCheck({
    questions: ["best plumber in Austin?", "emergency plumber Austin?"],
    businessName: "Joe's Plumbing & Heating",
    website: "joesplumbing.com",
    city: "Austin, TX",
    samples: 2,
    engines: ENGINES,
    concurrency: 3,
    ask: async (engine, q) => {
      calls++;
      if (engine.id === "perplexity" && q.startsWith("emergency")) throw new Error("boom");
      return { text: engine.id === "openai" ? ANSWER : "1. **Radiant Plumbing**\n2. **S&D Plumbing**", citations: ["https://www.yelp.com/a", "https://maps.google.com/?cid=2"], costUsd: 0.01 };
    },
  });
  assert.equal(calls, 8);
  assert.equal(rows.length, 8);
  assert.equal(rows.filter((r) => !r.ok).length, 2);

  const { summary, competitors, sources } = summarizeLive(rows, { city: "Austin, TX", samples: 2, engines: ENGINES, website: "joesplumbing.com" });
  assert.equal(summary.totalAnswers, 6);
  assert.equal(summary.failedAnswers, 2);
  assert.equal(summary.namedAnswers, 4); // every OpenAI answer, no Perplexity answer
  assert.equal(summary.mentionRate, 67);
  assert.equal(summary.avgPosition, 2);
  assert.equal(summary.smallSample, true);
  assert.equal(summary.reviewSignalAnswers, 4);
  assert.deepEqual(summary.perEngine.map((e) => [e.engine, e.named, e.total, e.failed]), [["openai", 4, 4, 0], ["perplexity", 0, 2, 2]]);
  assert.deepEqual(
    competitors.map((c) => [c.name, c.answers]).sort(),
    [["Radiant Plumbing & Air Conditioning", 6], ["S&D Plumbing", 6]]
  );
  assert.deepEqual(sources.map((s) => s.source).sort(), ["Google Maps", "yelp.com"]);
  assert.equal(Math.round(summary.costUsd * 100), 6);

  const fixes = buildLiveFixes({ summary, sources, competitors, hasWebsite: true, praise: [{ phrase: "fast service", count: 5 }], missedQuestions: [] });
  assert.equal(fixes[0].id, "listings");
  assert.match(fixes[0].title, /Google Business Profile/);
  assert.ok(fixes.some((f) => f.id === "reviews" && /4 of 6/.test(f.evidence)));
  assert.ok(fixes.every((f) => f.evidence.length > 0));
});

test("questions are country-aware and name the town", () => {
  const us = generateQueries("AUTO", "Tulsa, OK", "X", 5, "US");
  const gb = generateQueries("AUTO", "Guildford", "X", 5, "GB");
  assert.equal(us.length, 5);
  assert.ok(us.every((q) => q.includes("Tulsa, OK")));
  assert.ok(us.some((q) => /auto repair shop/.test(q)));
  assert.ok(gb.some((q) => /MOT/.test(q)));
  assert.ok(gb.some((q) => /garage/.test(q)));
  assert.ok(!us.join(" ").includes("₹"));
  assert.ok(generateQueries("ELECTRICAL", "Leeds", "X", 5, "GB").some((q) => /an electrician/.test(q)));
});

test("cityFromLocation pulls a town from full addresses", () => {
  assert.equal(cityFromLocation("123 Main St, Austin, TX 78701, USA", "US"), "Austin, TX");
  assert.equal(cityFromLocation("10 High St, Guildford GU1 3AA, UK", "GB"), "Guildford");
  assert.equal(cityFromLocation("Alkapuri, Vadodara, Gujarat 390007, India", "IN"), "Vadodara");
  assert.equal(cityFromLocation("Austin", "US"), "Austin");
  assert.equal(cityFromLocation("", "US"), "");
});

// Shapes copied from real engine answers (Dec 2026 live run).
test("extracts names from real OpenAI, Perplexity and Gemini answer shapes", () => {
  const openai = `Based on recent evaluations, here are some of the top-rated HVAC companies in Oklahoma City, OK:

**[Comfort Wave Home Services](https://www.google.com/maps/search/Comfort+Wave+Home+Services%2C+Oklahoma+City%2C+OK?utm_source=openai)**
_Oklahoma City, OK_
Holding a 4.9-star rating from over 6,000 reviews.

**[Anderson Plumbing Heat and Air](https://www.google.com/maps/search/Anderson+Plumbing?utm_source=openai)**
_Bethany, OK_
With a 4.9-star rating from 586 reviews.`;
  const a = analyzeAnswer({ answer: openai, citations: [], businessName: "Anderson Plumbing Heat and Air", city: "Oklahoma City, OK" });
  assert.equal(a.mentioned, true);
  assert.equal(a.position, 2);
  assert.deepEqual(a.competitors, ["Comfort Wave Home Services"]);

  const perplexity = `There isn’t a single universally agreed **best** HVAC company in Oklahoma City; the strongest overall candidates are **A&T Mechanical Heat & Air Services, Inc.** and **Hill & Company Service, Inc.** for top-tier scores.[1][4]

- **Best by review volume:** **Air Comfort Solutions** was called the best HVAC company by OmniEstimate, citing a **4.8-star** Google rating.[4]
- **Emergency/24-7 service:** **Comfort Wave Home Services** or **Norman Air**.[1][3]
- Check them on **Angi** and **Google Maps** before booking.`;
  assert.deepEqual(extractBusinessNames(perplexity, "Oklahoma City, OK"), [
    "A&T Mechanical Heat & Air Services, Inc",
    "Hill & Company Service, Inc",
    "Air Comfort Solutions",
    "Comfort Wave Home Services",
    "Norman Air",
  ]);

  const gemini = `Based on the provided search results, **Comfort Wave Home Services** appears to be the top-rated HVAC company in Oklahoma City, OK.

*   **Highest Overall Rating and Review Volume:** It has a 4.9-star rating [serviceagent.ai](https://serviceagent.ai/directory/oklahoma/)
*   **Interstate Heating & Air Conditioning** [serviceagent.ai](https://serviceagent.ai/directory/oklahoma/)`;
  assert.deepEqual(extractBusinessNames(gemini, "Oklahoma City, OK"), ["Comfort Wave Home Services", "Interstate Heating & Air Conditioning"]);
});

test("retryable provider errors are retried, others fail fast", async () => {
  const engines: LiveEngine[] = [{ id: "openai", label: "OpenAI", model: "m" }];
  let n = 0;
  const rows = await runLiveCheck({
    questions: ["best plumber in Austin?"],
    businessName: "X Plumbing",
    city: "Austin",
    samples: 1,
    engines,
    retryDelaysMs: [1, 1],
    ask: async () => {
      n++;
      if (n < 3) throw Object.assign(new Error("busy"), { status: 402 });
      return { text: "1. **Y Plumbing**", citations: [], costUsd: 0 };
    },
  });
  assert.equal(n, 3);
  assert.equal(rows[0].ok, true);

  const failed = await runLiveCheck({
    questions: ["q one two"], businessName: "X", city: "A", samples: 1, engines, retryDelaysMs: [1, 1],
    ask: async () => { throw Object.assign(new Error("raw provider text sk-123"), { status: 400 }); },
  });
  assert.equal(failed[0].ok, false);
  assert.equal(failed[0].error, "OpenAI did not answer"); // no raw provider text shown to owners
});

test("default questions use the trade in the business name", () => {
  const q = generateQueries("HOME_SERVICES", "Oklahoma City, OK", "Anderson Plumbing Heat and Air", 5, "US");
  assert.ok(q.some((x) => /best plumber in Oklahoma City, OK/.test(x)), q.join(" | "));
  assert.ok(!q.join(" ").includes("home repair"));
  const hvac = generateQueries("HOME_SERVICES", "Tulsa, OK", "Comfort Wave Heating & Air", 5, "US");
  assert.ok(hvac.some((x) => /an HVAC company/.test(x)), hvac.join(" | "));
  const gb = generateQueries("HOME_SERVICES", "Leeds", "JKM Boiler Services Ltd", 5, "GB");
  assert.ok(gb.some((x) => /heating engineer/.test(x)) && gb.some((x) => /boiler/.test(x)), gb.join(" | "));
  const pizza = generateQueries("RESTAURANT", "Austin, TX", "Home Slice Pizza", 5, "US");
  assert.ok(pizza.some((x) => /best pizza in Austin/.test(x)));
  // No trade in the name: falls back to the industry wording.
  assert.ok(generateQueries("RESTAURANT", "Austin, TX", "Carlita's", 5, "US").some((x) => /best restaurant/.test(x)));
});

test("progress is reported once per answer, not per retry", async () => {
  const seen: number[] = [];
  let n = 0;
  await runLiveCheck({
    questions: ["best plumber in Austin?"], businessName: "X", city: "A", samples: 2,
    engines: [{ id: "openai", label: "OpenAI", model: "m" }], retryDelaysMs: [1],
    ask: async () => { if (n++ === 0) throw Object.assign(new Error("busy"), { status: 429 }); return { text: "ok", citations: [], costUsd: 0 }; },
    onProgress: (d) => { seen.push(d); },
  });
  assert.deepEqual(seen, [1, 2]);
});
