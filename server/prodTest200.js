#!/usr/bin/env node
/*
 * 200-scenario production generation test.
 * POSTs to the live production API paced at one call per 24s
 * (production limits: 25/10min, 6/60s per IP).
 * Records every response, then reports:
 *  - exact duplicate rate (identical draft texts)
 *  - high-similarity rate (Jaccard trigram > 0.65 between any two drafts)
 *  - opening repetition rate (same first-6-words opening)
 *  - structural diversity (writing style distribution)
 *  - context accuracy (draft mentions the business name)
 * Usage: node prodTest200.js <baseUrl> <count>
 */
const BASE = process.argv[2] || 'https://ai-review-genrated-2.onrender.com';
const COUNT = Math.min(Number(process.argv[3]) || 200, 400);
const INTERVAL_MS = 24000; // 25 per 10 min, also satisfies 6-per-60s

const SCENARIOS = [];
const businesses = [
  { slug: 'b-alpha-fitness', name: 'B Alpha Fitness' },
  { slug: 'tattoolovers-2', name: 'TattooLovers' },
  { slug: 'tattoolovers', name: 'TattooLovers' },
  { slug: 'cravings', name: 'Cravings' },
];
const experiences = [
  'The food was amazing and the staff was very friendly. Great atmosphere for a family dinner.',
  'Really clean facility, well-maintained and the team is always helpful and supportive.',
  'Service was quick and the quality of the products is excellent. Worth every rupee.',
  'Visited last week, very professional staff and a calm, welcoming environment. Highly satisfied.',
  'Loved the variety they offer. Prices are reasonable and everything was fresh and tasty.',
];
const feedbacks = [
  'Would recommend to everyone.',
  'The ambience is the best part. Will definitely come back.',
  'Parking was easy and the place is well organized.',
  'The owner personally greeted us, which made the visit special.',
  'Some minor issues but overall a great experience.',
];
const sentiments = ['Positive', 'Neutral', 'Constructive Feedback'];
const lengths = ['short', 'medium', 'detailed'];
const langs = ['English', 'Hinglish', 'Gujlish', 'Hindi', 'Gujarati'];

for (let i = 0; i < COUNT; i++) {
  const b = businesses[i % businesses.length];
  SCENARIOS.push({
    slug: b.slug,
    name: b.name,
    experienceInput: experiences[(i + Math.floor(i / 5)) % experiences.length],
    additionalFeedback: feedbacks[Math.floor(i / 3) % feedbacks.length],
    sentiment: sentiments[i % sentiments.length],
    length: lengths[i % lengths.length],
    language: i % 20 === 0 ? 'auto' : langs[i % langs.length],
    draftCount: 2,
    variationSeed: `scen${i}-${Date.now().toString(36)}${i}`,
  });
}

// --- helpers ---
function trigrams(s) {
  const w = String(s || '').toLowerCase().replace(/[^a-z\u0900-\u097f\u0a80-\u0aff ]/g, '').split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + 2 < w.length + 1; i++) {
    if (i + 3 <= w.length) set.add([w[i], w[i + 1], w[i + 2]].join(' '));
  }
  return set;
}
function jaccard(a, b) {
  const A = trigrams(a), B = trigrams(b);
  if (!A.size && !B.size) return 1;
  let inter = 0;
  A.forEach((t) => B.has(t) && inter++);
  const union = new Set([...A, ...B]).size;
  return union ? inter / union : 0;
}
function openingKey(t) {
  const w = String(t || '').trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6).join(' ');
  return w;
}

// --- run ---
(async () => {
  const results = [];
  let failures = 0;
  let rateLimited = 0;
  for (let i = 0; i < SCENARIOS.length; i++) {
    const s = SCENARIOS[i];
    let attempt = 0;
    let ok = false;
    while (!ok && attempt < 4) {
      try {
        const res = await fetch(`${BASE}/api/public/businesses/${s.slug}/generate-review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(s),
        });
        if (res.status === 429) {
          rateLimited++;
          attempt++;
          await new Promise((r) => setTimeout(r, 70000 * attempt));
          continue;
        }
        const j = await res.json();
        if (j.success) {
          const drafts = Array.isArray(j.drafts)
            ? j.drafts.map((d) => d.text)
            : [j.review];
          if (j.reviews) for (const k of ['short', 'medium', 'detailed']) if (j.reviews[k]) drafts.push(j.reviews[k]);
          results.push({
            idx: i,
            slug: s.slug,
            language: s.language,
            languageUsed: j.languageUsed,
            echoedLanguage: j.language,
            style: j.writingStyle,
            drafts,
            provider: j.provider,
            model: j.model,
          });
          ok = true;
        } else {
          console.error(`FAIL ${i}: ${j.message}`);
          failures++;
          ok = true; // don't retry non-429 failures forever
        }
      } catch (e) {
        console.error(`NET ${i}: ${e.message}`);
        failures++;
        ok = true;
      }
      if (!ok) await new Promise((r) => setTimeout(r, 3000));
    }
    if (i % 10 === 0) console.error(`progress ${i + 1}/${SCENARIOS.length} ok=${results.length} fail=${failures}`);
    if (i < SCENARIOS.length - 1) await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }

  // --- metrics ---
  const all = results.flatMap((r) => r.drafts.filter(Boolean));
  const uniq = new Set(all.map((t) => t.trim()));
  const exactDupRate = all.length ? (all.length - uniq.size) / all.length : 0;

  // pairwise similarity: cap comparisons; compare each draft to the 40 before it
  let highSim = 0;
  const simPairs = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = Math.max(0, i - 40); j < i; j++) {
      const sim = jaccard(all[i], all[j]);
      if (sim > 0.65) {
        highSim++;
        simPairs.push({ i, j, sim });
      }
    }
  }
  const totalPairs = simPairs.length ? undefined : Math.max(1, (all.length * Math.min(all.length, 40)) / 2);

  // opening repetition
  const opens = all.map(openingKey);
  const openCounts = {};
  opens.forEach((o) => (openCounts[o] = (openCounts[o] || 0) + 1));
  const repeatedOpens = Object.values(openCounts).filter((c) => c > 1).reduce((a, b) => a + b, 0);

  // style distribution
  const styleDist = {};
  results.forEach((r) => (styleDist[r.style || '?'] = (styleDist[r.style || '?'] || 0) + 1));

  // context accuracy: draft mentions the business name
  let contextHits = 0, contextTotal = 0;
  results.forEach((r) =>
    r.drafts.forEach((d) => {
      contextTotal++;
      if (String(d).toLowerCase().includes(r.name.toLowerCase())) contextHits++;
    })
  );

  // language checks
  const autoResults = results.filter((r) => r.language === 'auto');
  const autoLangs = {};
  autoResults.forEach((r) => (autoLangs[r.languageUsed || r.echoedLanguage] = (autoLangs[r.languageUsed || r.echoedLanguage] || 0) + 1));
  const hindiGujReq = results.filter((r) => ['Hindi', 'Gujarati'].includes(r.language));
  const otherLangReq = results.filter((r) => ['English', 'Hinglish', 'Gujlish'].includes(r.language));
  const langEcho = {};
  results.forEach((r) => (langEcho[r.echoedLanguage || r.languageUsed] = (langEcho[r.echoedLanguage || r.languageUsed] || 0) + 1));

  const report = {
    generated: results.length,
    failed: failures,
    rateLimited,
    draftsCaptured: all.length,
    exactDuplicates: all.length - uniq.size,
    exactDuplicateRate: +exactDupRate.toFixed(4),
    highSimilarityPairs: highSim,
    comparedPairsWindow: totalPairs,
    highSimRate: highSim && totalPairs ? +(highSim / totalPairs).toFixed(4) : null,
    openingRepetitions: repeatedOpens,
    openingUniqueRate: +((all.length - repeatedOpens) / Math.max(1, all.length)).toFixed(4),
    styleDistribution: styleDist,
    contextAccuracy: `${contextHits}/${contextTotal}`,
    autoMode: { requested: autoResults.length, languageUsedBreakdown: autoLangs },
    languageEcho: langEcho,
    providers: (() => {
      const p = {};
      results.forEach((r) => (p[r.provider || '?'] = (p[r.provider || '?'] || 0) + 1));
      return p;
    })(),
    sampleDrafts: results.slice(0, 3).map((r) => ({ language: r.language, style: r.style, text: r.drafts[0] })),
  };
  console.log(JSON.stringify(report, null, 2));
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
