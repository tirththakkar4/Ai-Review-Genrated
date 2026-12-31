const env = require('../config/env');

const groqApiKey = process.env.GROQ_API_KEY;
const groqModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

// ---------------------------------------------------------------------------
// Similarity detection — catches drafts that are too alike in wording/structure
// so we can retry with a fresh approach instead of returning near-duplicates.
// ---------------------------------------------------------------------------
const SIMILARITY_THRESHOLD = 0.65; // Jaccard on word 3-grams; above this = too similar
const MAX_RETRIES = 2; // max extra attempts per draft beyond the first generation

function getWordTrigrams(text) {
  const str = String(text || '');
  const words = str
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length < 3) return new Set([str.trim()]);
  const trigrams = new Set();
  for (let i = 0; i <= words.length - 3; i += 1) {
    trigrams.add(words.slice(i, i + 3).join(' '));
  }
  return trigrams;
}

function jaccardSimilarity(a, b) {
  const setA = getWordTrigrams(a);
  const setB = getWordTrigrams(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function maxPairwiseSimilarity(drafts) {
  let maxSim = 0;
  for (let i = 0; i < drafts.length; i += 1) {
    for (let j = i + 1; j < drafts.length; j += 1) {
      const sim = jaccardSimilarity(drafts[i].text, drafts[j].text);
      if (sim > maxSim) maxSim = sim;
    }
  }
  return maxSim;
}

function draftsTooSimilar(drafts) {
  return maxPairwiseSimilarity(drafts) > SIMILARITY_THRESHOLD;
}

// ---------------------------------------------------------------------------
// Category context — kept from the proven prompt. Drafts stay grounded in
// what the customer actually said; this only steers which aspects are natural
// to emphasize for each business type.
// ---------------------------------------------------------------------------
const CATEGORY_CONTEXT = {
  Restaurant: 'Focus naturally on aspects relevant to a restaurant such as food quality, flavor, hospitality, cleanliness, and service when mentioned by the customer.',
  Hotel: 'Focus naturally on aspects relevant to a hotel such as room comfort, hospitality, cleanliness, facilities, and overall stay experience when mentioned by the customer.',
  Cafe: 'Focus naturally on aspects relevant to a cafe such as ambience, coffee, food, seating, and customer service when mentioned by the customer.',
  Resort: 'Focus naturally on aspects relevant to a resort such as hospitality, accommodation, facilities, surroundings, and overall getaway experience when mentioned by the customer.',
  Gym: 'Focus naturally on aspects relevant to a gym such as equipment, trainers, cleanliness, atmosphere, and workout experience when mentioned by the customer.',
  Salon: 'Focus naturally on aspects relevant to a salon such as service quality, staff behaviour, hygiene, and overall grooming/styling experience when mentioned by the customer.',
  Hospital: 'Focus naturally on aspects relevant to a hospital/clinic such as medical care, staff attentiveness, cleanliness, and patient experience when mentioned by the customer.',
  'Shopping Store': 'Focus naturally on aspects relevant to a retail store such as product selection, quality, staff assistance, and shopping experience when mentioned by the customer.',
  Other: 'Focus naturally on service quality, professionalism, atmosphere, and overall customer experience when mentioned by the customer.',
};

const LENGTH_GUIDANCE = {
  short: 'Write a concise 2-3 sentence review (around 25-45 words).',
  medium: 'Write a balanced 4-5 sentence review (around 55-90 words).',
  detailed: 'Write a rich, thoughtful 6-8 sentence review (around 100-150 words).',
};

const ALL_LENGTHS_GUIDANCE =
  'Write THREE versions of the same review, all based on the same customer facts: ' +
  '"short" (2-3 sentences, around 25-45 words), ' +
  '"medium" (4-5 sentences, around 55-90 words), and ' +
  '"detailed" (6-8 sentences, around 100-150 words).';

const LANGUAGE_GUIDANCE = {
  English: 'Write the review strictly in natural, fluent English only.',
  Hinglish:
    'Write the review in natural Hinglish — everyday Hindi words mixed with English words, written ONLY in Roman (Latin) script, exactly the way a customer would type it in chat. Never use Devanagari script, and never write purely in Hindi; blend Hindi and English naturally.',
  Gujlish:
    'Write the review in natural Gujlish — everyday Gujarati words mixed with English words, written ONLY in Roman (Latin) script, exactly the way a customer would type it in chat. Never use Gujarati script, and never write purely in Gujarati; blend Gujarati and English naturally.',
  Hindi: 'Write the review strictly in natural, fluent Hindi (Devanagari script).',
  Gujarati: 'Write the review strictly in natural, fluent Gujarati (Gujarati script).',
};

// ---------------------------------------------------------------------------
// Auto language mode: the AI dynamically chooses between English, Hinglish
// and Gujlish, varying the choice across consecutive generations. Pure Hindi
// and pure Gujarati are NEVER chosen automatically — only when the customer
// explicitly selects them.
// ---------------------------------------------------------------------------
const AUTO_LANGUAGE_POOL = ['English', 'Hinglish', 'Gujlish'];
const RECENT_AUTO_LANGUAGES = [];
const RECENT_AUTO_LIMIT = 6;

function pickAutoLanguage({ seed, avoidLanguages }) {
  const avoid = new Set(avoidLanguages || []);
  // Prefer a language not used in the recent window, so consecutive
  // generations genuinely vary; the seed keeps the choice deterministic.
  const fresh = AUTO_LANGUAGE_POOL.filter((l) => !avoid.has(l));
  const pool = fresh.length ? fresh : AUTO_LANGUAGE_POOL;
  const offset = hashSeed(`auto-lang::${seed || 'auto'}`) % pool.length;
  const chosen = pool[offset] || AUTO_LANGUAGE_POOL[0];
  RECENT_AUTO_LANGUAGES.push(chosen);
  while (RECENT_AUTO_LANGUAGES.length > RECENT_AUTO_LIMIT) RECENT_AUTO_LANGUAGES.shift();
  return chosen;
}

// ---------------------------------------------------------------------------
// Diversity engine — 8 distinct writing styles. Each style produces a
// recognizably different voice so consecutive drafts never read alike.
// Styles are chosen context-aware (category fit) and deterministically varied
// by seed, so "regenerate" yields a genuinely different alternative.
// ---------------------------------------------------------------------------
const WRITING_STYLES = [
  {
    id: 'short_simple',
    label: 'Short & Simple',
    description:
      'A few plain, straightforward sentences. No fancy words, no marketing tone. Sounds like a busy person who appreciates keeping it brief.',
    fits: ['Restaurant', 'Cafe', 'Gym', 'Shopping Store'],
  },
  {
    id: 'detailed_experience',
    label: 'Detailed Experience',
    description:
      'A thorough, well-organized account of the visit, moving from first impression to specific moments to a clear conclusion. Only details the customer actually provided.',
    fits: ['Hotel', 'Resort', 'Hospital'],
  },
  {
    id: 'casual_conversational',
    label: 'Casual Conversational',
    description:
      'Relaxed, spoken-word style — like telling a friend how it went. Natural contractions, light phrasing, still completely honest and grounded in the customer\u2019s input.',
    fits: ['Cafe', 'Restaurant', 'Gym'],
  },
  {
    id: 'professional',
    label: 'Professional',
    description:
      'Polished, courteous, businesslike tone. Precise wording, no slang, suitable for a company-style customer base, without sounding like a template.',
    fits: ['Hospital', 'Hotel', 'Other'],
  },
  {
    id: 'friendly_natural',
    label: 'Friendly & Natural',
    description:
      'Warm, genuine, human. A little personality, a little gratitude, but zero exaggeration. Reads like a kind customer who actually had a good time.',
    fits: ['Restaurant', 'Salon', 'Cafe'],
  },
  {
    id: 'service_focused',
    label: 'Service-Focused',
    description:
      'Centers on how the staff behaved and how well the service went — greeting, attention, follow-through — as described by the customer.',
    fits: ['Hotel', 'Salon', 'Restaurant', 'Resort', 'Hospital'],
  },
  {
    id: 'product_focused',
    label: 'Product-Focused',
    description:
      'Centers on what the customer actually experienced — food, rooms, products, treatments, facilities — as mentioned in their input, with clear, concrete phrasing.',
    fits: ['Restaurant', 'Shopping Store', 'Cafe', 'Gym'],
  },
  {
    id: 'balanced_descriptive',
    label: 'Balanced & Descriptive',
    description:
      'Evenly weighted: a touch of atmosphere, a touch of service, a touch of quality. Evenly paced sentences, clear and complete, never repetitive.',
    fits: ['Other', 'Resort', 'Gym'],
  },
];

const CATEGORY_DEFAULT_STYLE = {
  Restaurant: 'friendly_natural',
  Hotel: 'detailed_experience',
  Cafe: 'casual_conversational',
  Resort: 'balanced_descriptive',
  Gym: 'short_simple',
  Salon: 'service_focused',
  Hospital: 'professional',
  'Shopping Store': 'product_focused',
  Other: 'balanced_descriptive',
};

function hashSeed(input) {
  const str = String(input || '');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Deterministic but varied: context-aware pick that also rotates through the
// 8 styles as the seed changes, so repeated regenerations genuinely differ.
function pickStyle({ category, seed, avoidStyleId, length }) {
  const allIds = WRITING_STYLES.map((s) => s.id);
  const styleById = (id) => WRITING_STYLES.find((s) => s.id === id);

  // Short reviews pair best with concise styles; detailed with expansive ones.
  const lengthPreferred = {
    short: ['short_simple', 'casual_conversational'],
    medium: ['friendly_natural', 'service_focused', 'product_focused', 'professional'],
    detailed: ['detailed_experience', 'balanced_descriptive', 'product_focused'],
  }[length] || [];

  const categoryStyle = CATEGORY_DEFAULT_STYLE[category] || 'balanced_descriptive';

  // Ordered pool: length-preferred first, then category-default, then the
  // remainder — each excluding the style to avoid.
  const pool = [
    ...lengthPreferred,
    categoryStyle,
    ...allIds,
  ]
    .filter((id, i, arr) => id !== avoidStyleId && arr.indexOf(id) === i);

  const offset = hashSeed(`${seed}::${category}::${length}`) % Math.max(1, pool.length);
  const chosenId = pool[offset] || allIds.find((id) => id !== avoidStyleId) || allIds[0];

  return styleById(chosenId) || styleById(categoryStyle) || styleById('balanced_descriptive');
}

// ---------------------------------------------------------------------------
// 200+ variation engine — combinatorial writing-variation dimensions.
//
// Instead of a fixed template set, each generation draws a deterministic,
// context-aware combination from four dimension banks — opening approach,
// sentence structure, word-choice register and paragraph organization —
// filtered through the chosen style's variation rules. The distinct-combination
// space far exceeds 200 (hundreds of thousands), so consecutive generations
// for the same business and same input genuinely differ in opening,
// structure, wording and flow. Banned combos (used in retries) plus a rolling
// in-memory history of recent drafts keep the engine from converging.
// ---------------------------------------------------------------------------

// 20+ opening approaches
const OPENINGS = [
  { id: 'op_rating_first', directive: 'Lead with your overall rating or a clear verdict about the visit, then support it with the customer\u2019s facts.' },
  { id: 'op_question', directive: 'Start with a short genuine question (for example, whether someone should try it), then answer it using the customer\u2019s facts.' },
  { id: 'op_recommendation', directive: 'Begin with a clear recommendation or verdict for other customers, then explain why using the customer\u2019s input.' },
  { id: 'op_experience', directive: 'Open by briefly stating the type of experience \u2014 a first visit, a regular routine, a specific session \u2014 only as the customer described it.' },
  { id: 'op_gratitude', directive: 'Start with a short thanks to the team, then move on to the customer\u2019s actual feedback.' },
  { id: 'op_expectation', directive: 'Open with an honest remark about what was expected versus how things actually were.' },
  { id: 'op_detail', directive: 'Open with the single strongest specific detail the customer mentioned, then broaden out.' },
  { id: 'op_casual', directive: 'Begin with an everyday conversational phrase about how things turned out.' },
  { id: 'op_timing', directive: 'Mention the time of day or how long the visit lasted, only if the customer indicated it.' },
  { id: 'op_company', directive: 'Begin with who the customer was with \u2014 only if they mentioned it \u2014 and how it went for them.' },
  { id: 'op_purpose', directive: 'Start with the reason for the visit (a booking, a routine session, a specific need) as the customer stated it.' },
  { id: 'op_regular', directive: 'Mention the customer\u2019s familiarity with the place, only if they implied being a repeat customer.' },
  { id: 'op_comparison', directive: 'Begin with a modest, honest comparison to what one usually gets elsewhere, without naming competitors.' },
  { id: 'op_facts', directive: 'Open by stating two or three concrete facts from the customer\u2019s input before any commentary.' },
  { id: 'op_feeling', directive: 'Start with the overall feeling the visit left, stated plainly.' },
  { id: 'op_lighthearted', directive: 'Open with a small, light, natural remark that keeps the tone warm but professional.' },
  { id: 'op_service', directive: 'Begin with the first interaction with the staff and how it set the tone.' },
  { id: 'op_setting', directive: 'Open with one line about the atmosphere or surroundings, only as the customer described it.' },
  { id: 'op_result', directive: 'State the outcome or what the customer got out of the visit up front.' },
  { id: 'op_value', directive: 'Start with an honest impression of the value or pricing, only if the customer touched on it.' },
  { id: 'op_wish', directive: 'Begin with what the customer would like to see (especially for constructive feedback), then balance it with the positives.' },
  { id: 'op_direct', directive: 'Use a short, no-frills sentence that gets straight to the main point.' },
  { id: 'op_story', directive: 'Begin like a brief anecdote (\u201cso here is what happened\u201d style), without adding anything the customer did not say.' },
  { id: 'op_fellow_customers', directive: 'Address other customers directly and tell them what to expect.' },
];

// 20+ sentence structure patterns
const STRUCTURES = [
  { id: 'st_single_flow', directive: 'Keep the whole review as one short flowing paragraph.' },
  { id: 'st_short_sents', directive: 'Use mostly short, direct sentences, with just one or two longer ones.' },
  { id: 'st_varied_rhythm', directive: 'Vary sentence length deliberately \u2014 short, medium, long, short \u2014 for natural rhythm.' },
  { id: 'st_contrast', directive: 'Build one point with a gentle contrast (\u201cbefore/after\u201d or \u201cwhat was expected versus what was there\u201d).' },
  { id: 'st_listish', directive: 'Weave in two or three parallel points with light listing (\u201cplus \u2026\u201d, \u201cand also \u2026\u201d).' },
  { id: 'st_conditional', directive: 'Use a practical conditional (\u201cif you are looking for \u2026, this is worth a try\u201d) somewhere in the review.' },
  { id: 'st_cause_effect', directive: 'Connect observations to results with natural cause-and-effect phrasing.' },
  { id: 'st_two_views', directive: 'Frame the review in two short views: what stood out most, and what comes next.' },
  { id: 'st_rhetorical', directive: 'Use one light rhetorical question, then answer it honestly.' },
  { id: 'st_framing', directive: 'Frame one point with an \u201chonestly, \u2026\u201d or \u201cto be fair, \u2026\u201d style framing.' },
  { id: 'st_split_focus', directive: 'Give one sentence to the service side and one to the quality side.' },
  { id: 'st_temporal', directive: 'Move through the visit in time order: start, middle, end.' },
  { id: 'st_priority', directive: 'Front-load the most important point, then soften into secondary details.' },
  { id: 'st_parallel', directive: 'Use balanced parallel clauses (\u201cthe team was \u2026 and the place felt \u2026\u201d).' },
  { id: 'st_aside', directive: 'Add one brief aside (a parenthetical or \u201cand what I liked was \u2026\u201d) for a natural feel.' },
  { id: 'st_catchphrase', directive: 'Anchor the review with one memorable phrase drawn from the customer\u2019s own words, used sparingly.' },
  { id: 'st_escalation', directive: 'Build gently from a quiet observation to the stronger point.' },
  { id: 'st_downshift', directive: 'Start with a bolder sentence, then settle into calmer, plainer wording.' },
  { id: 'st_fragment', directive: 'Allow one natural fragment or incomplete sentence, the way real speakers talk.' },
  { id: 'st_double_ref', directive: 'Refer to the same point twice from different angles, without repeating the exact wording.' },
  { id: 'st_inversion', directive: 'Occasionally invert the word order (\u201cworth the time, this place is\u201d) for a natural spoken feel.' },
  { id: 'st_no_filler', directive: 'Avoid all filler phrases; let every sentence carry a new fact or feeling.' },
];

// 15+ vocabulary / expression combos
const VOCABULARY = [
  { id: 'vo_daily', directive: 'Use plain everyday vocabulary, the words a busy person would type.' },
  { id: 'vo_warm', directive: 'Favour warm, approachable word choices.' },
  { id: 'vo_precise', directive: 'Favour precise, formal vocabulary without sounding stiff.' },
  { id: 'vo_neutral', directive: 'Keep the vocabulary neutral and matter-of-fact.' },
  { id: 'vo_enthusiastic', directive: 'Use lightly enthusiastic wording, only when the sentiment is positive.' },
  { id: 'vo_loyal', directive: 'Use the vocabulary of a returning, familiar customer.' },
  { id: 'vo_practical', directive: 'Use practical, outcome-focused wording about what the customer got.' },
  { id: 'vo_sensory', directive: 'Use sensory wording about what was seen, heard or tasted, only as the customer described it.' },
  { id: 'vo_minimal', directive: 'Keep adjectives to a minimum; let the facts do the talking.' },
  { id: 'vo_local', directive: 'Use friendly local phrasing in the target language; avoid anglicized terms when writing in Hindi or Gujarati.' },
  { id: 'vo_polite', directive: 'Use polite, courteous wording throughout.' },
  { id: 'vo_concrete', directive: 'Prefer concrete nouns and verbs over abstract praise.' },
  { id: 'vo_refined', directive: 'Use a slightly elevated, refined tone that still sounds natural.' },
  { id: 'vo_contractions', directive: 'Use natural contractions where the language allows them (for example: \u201cI\u2019d\u201d, \u201cit\u2019s\u201d in English).' },
  { id: 'vo_hedges', directive: 'Use honest softening hedges (\u201cseemed\u201d, \u201cfelt like\u201d, \u201cturned out\u201d).' },
  { id: 'vo_reassurance', directive: 'Use reassuring wording for prospective customers deciding whether to try it.' },
];

// 15+ paragraph organization approaches
const ORGANIZATIONS = [
  { id: 'or_verdict_first', directive: 'Organize as verdict first, supporting details second, a short close third.' },
  { id: 'or_details_then_verdict', directive: 'Organize as details first, with the verdict held until the end.' },
  { id: 'or_thesis_evidence', directive: 'Organize as one thesis line, evidence from the customer\u2019s facts, then a one-line close.' },
  { id: 'or_two_beats', directive: 'Organize in two beats: one about the experience, one about who it suits.' },
  { id: 'or_single_peak', directive: 'Build toward one central point, then close softly.' },
  { id: 'or_bookends', directive: 'Open with one short line, close with one short line, and keep the middle factual.' },
  { id: 'or_service_quality', directive: 'Organize around two sides \u2014 the service side and the quality side \u2014 in one paragraph.' },
  { id: 'or_timeline', directive: 'Organize the review as a brief timeline of the visit.' },
  { id: 'or_interleave', directive: 'Interleave atmosphere, service and quality naturally instead of separating them.' },
  { id: 'or_focus_drift', directive: 'Start with one focused aspect, then drift gently into the wider view.' },
  { id: 'or_broaden', directive: 'End by zooming out to who would enjoy this place.' },
  { id: 'or_closing_question', directive: 'Close with a light question or thought for other customers.' },
  { id: 'or_closing_gratitude', directive: 'Close with a short, natural thank-you or well-wish.' },
  { id: 'or_closing_direct', directive: 'End on a direct, decisive line.' },
  { id: 'or_closing_soft', directive: 'End with a soft, understated line that leaves room for others.' },
  { id: 'or_no_closer', directive: 'Let the last fact simply end the review; add no sign-off phrase.' },
];

// Per-style variation rules: which slice of each bank a style may draw from.
// Every style still combines every dimension, so the total number of distinct
// directive combinations across all styles far exceeds 200.
const STYLE_VARIATION_RULES = {
  short_simple: { openings: 20, structures: 18, vocab: 12, org: 10 },
  detailed_experience: { openings: 24, structures: 20, vocab: 14, org: 12 },
  casual_conversational: { openings: 22, structures: 20, vocab: 14, org: 12 },
  professional: { openings: 20, structures: 22, vocab: 14, org: 10 },
  friendly_natural: { openings: 24, structures: 18, vocab: 14, org: 12 },
  service_focused: { openings: 22, structures: 18, vocab: 14, org: 12 },
  product_focused: { openings: 22, structures: 20, vocab: 14, org: 12 },
  balanced_descriptive: { openings: 24, structures: 20, vocab: 16, org: 16 },
};

const STYLE_VARIATIONS = {};
for (const s of WRITING_STYLES) {
  const r = STYLE_VARIATION_RULES[s.id] || { openings: OPENINGS.length, structures: STRUCTURES.length, vocab: VOCABULARY.length, org: ORGANIZATIONS.length };
  STYLE_VARIATIONS[s.id] = {
    openings: OPENINGS.slice(0, Math.min(r.openings, OPENINGS.length)),
    structures: STRUCTURES.slice(0, Math.min(r.structures, STRUCTURES.length)),
    vocab: VOCABULARY.slice(0, Math.min(r.vocab, VOCABULARY.length)),
    orgs: ORGANIZATIONS.slice(0, Math.min(r.org, ORGANIZATIONS.length)),
  };
}

function variationSpace(styleId) {
  const set = STYLE_VARIATIONS[styleId] || STYLE_VARIATIONS[WRITING_STYLES[0].id];
  return set.openings.length * set.structures.length * set.vocab.length * set.orgs.length;
}

function variationSpaceTotal() {
  return WRITING_STYLES.reduce((sum, s) => sum + variationSpace(s.id), 0);
}

// Combos used in similarity retries are banned so the next attempt takes a
// genuinely different corner of the space. Bounded so memory stays tiny.
const BANNED_COMBOS = new Set();
const BANNED_COMBOS_LIMIT = 50000;

function comboAt(set, idx) {
  const O = set.openings.length;
  const S = set.structures.length;
  const V = set.vocab.length;
  const o = idx % O;
  const r1 = Math.floor(idx / O);
  const s = r1 % S;
  const r2 = Math.floor(r1 / S);
  const v = r2 % V;
  const g = Math.floor(r2 / V);
  return {
    opening: set.openings[o],
    structure: set.structures[s],
    vocabulary: set.vocab[v],
    organization: set.orgs[g],
    key: `${set.openings[o].id}|${set.structures[s].id}|${set.vocab[v].id}|${set.orgs[g].id}`,
  };
}

// Deterministic seed-rotated draw that skips banned combos, so repeated
// generations (same business, same input, any seed) keep moving through the
// combination space instead of landing on the same corner.
function pickVariation(style, seed, attempt = 0) {
  const set = STYLE_VARIATIONS[style.id];
  if (!set) return null;
  if (BANNED_COMBOS.size > BANNED_COMBOS_LIMIT) BANNED_COMBOS.clear();
  const total = set.openings.length * set.structures.length * set.vocab.length * set.orgs.length;
  const start = total ? hashSeed(`${seed || 'standard'}::${style.id}::${attempt}`) % total : 0;
  for (let i = 0; i < total; i += 1) {
    const combo = comboAt(set, (start + i) % total);
    if (!BANNED_COMBOS.has(combo.key)) return combo;
  }
  return comboAt(set, start);
}

// ---------------------------------------------------------------------------
// Rolling in-memory generation history. The server keeps only a small window
// of recent drafts (fingerprints + a text clip) so new drafts can be checked
// against what was just generated. No new DB collection and no extra
// per-request writes \u2014 existing ReviewGeneration records stay the source
// of truth and are not overloaded.
// ---------------------------------------------------------------------------
const HISTORY_LIMIT = 30;
const HISTORY_TTL_MS = 30 * 60 * 1000;
const HISTORY_CLIP = 1200; // characters kept per draft for comparison
const HISTORY_NEAR_THRESHOLD = 0.55; // trigram Jaccard above this = near-duplicate
const HISTORY_RETRY_MAX = 1; // bounded: at most one extra generation attempt when history collides
const RECENT_HISTORY = [];

function normalizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function openingFingerprint(text) {
  const w = normalizeWords(text);
  return w.length >= 4 ? w.slice(0, 6).join(' ') : w.join(' ');
}

function endingFingerprint(text) {
  const w = normalizeWords(text);
  return w.length >= 4 ? w.slice(-6).join(' ') : w.join(' ');
}

function pruneHistory() {
  const cutoff = Date.now() - HISTORY_TTL_MS;
  while (RECENT_HISTORY.length && RECENT_HISTORY[0].at < cutoff) RECENT_HISTORY.shift();
}

function commitHistory(texts, styleId) {
  const now = Date.now();
  for (const t of texts) {
    RECENT_HISTORY.push({
      at: now,
      style: styleId || '',
      clip: String(t || '').slice(0, HISTORY_CLIP),
      opening: openingFingerprint(t),
      ending: endingFingerprint(t),
    });
  }
  while (RECENT_HISTORY.length > HISTORY_LIMIT) RECENT_HISTORY.shift();
}

// Detects exact duplicates, high phrase overlap, and repetitive openings /
// endings against the recent history window.
function evaluateAgainstHistory(texts) {
  pruneHistory();
  const verdict = { exact: false, near: false, openingHits: 0, endingHits: 0 };
  if (RECENT_HISTORY.length === 0) return verdict;
  for (const text of texts) {
    const fp = openingFingerprint(text);
    const ep = endingFingerprint(text);
    const clipped = String(text || '').slice(0, HISTORY_CLIP);
    let best = 0;
    for (const h of RECENT_HISTORY) {
      if (clipped && h.clip && clipped === h.clip) {
        verdict.exact = true;
        continue;
      }
      const sim = jaccardSimilarity(text, h.clip);
      if (sim > best) best = sim;
      if (fp && fp === h.opening) verdict.openingHits += 1;
      if (ep && ep === h.ending) verdict.endingHits += 1;
    }
    if (best > HISTORY_NEAR_THRESHOLD) verdict.near = true;
  }
  return verdict;
}

function recentOpeningsForPrompt(limit = 3) {
  pruneHistory();
  const seen = new Set();
  const out = [];
  for (let i = RECENT_HISTORY.length - 1; i >= 0 && out.length < limit; i -= 1) {
    const o = RECENT_HISTORY[i].opening;
    if (o && o.length >= 12 && !seen.has(o)) {
      seen.add(o);
      out.unshift(o);
    }
  }
  return out;
}

function recentEndingsForPrompt(limit = 3) {
  pruneHistory();
  const seen = new Set();
  const out = [];
  for (let i = RECENT_HISTORY.length - 1; i >= 0 && out.length < limit; i -= 1) {
    const e = RECENT_HISTORY[i].ending;
    if (e && e.length >= 12 && !seen.has(e)) {
      seen.add(e);
      out.unshift(e);
    }
  }
  return out;
}

function clearHistoryForTest() {
  RECENT_HISTORY.length = 0;
  BANNED_COMBOS.clear();
}

// Insufficient input threshold: below this the customer gave us almost nothing
// to ground a review in — ask for more instead of inventing.
const MIN_INPUT_CHARS = 20;

function hasEnoughDetails(experienceInput, additionalFeedback) {
  const total =
    String(experienceInput || '').trim().length +
    String(additionalFeedback || '').trim().length;
  return total >= MIN_INPUT_CHARS;
}

function buildPrompt({
  businessName,
  category,
  address,
  experienceInput,
  additionalFeedback,
  sentiment,
  length,
  language,
  variationSeed,
  style,
  draftCount = 1,
  variation, // { opening, structure, vocabulary, organization, key } — single-draft variation draw
  variations, // { [index]: variation } — per-draw draws for multi-draft mode
  avoidOpenings, // string[] of recent opening phrases to steer clear of
  avoidEndings, // string[] of recent closing phrases to steer clear of
}) {
  const isAll = length === 'all';
  const multiDraft = draftCount > 1 && !isAll;
  const categoryHint = CATEGORY_CONTEXT[category] || CATEGORY_CONTEXT.Other;
  const lengthHint = isAll
    ? ALL_LENGTHS_GUIDANCE
    : multiDraft
      ? `${LENGTH_GUIDANCE[length] || LENGTH_GUIDANCE.medium} Write ${draftCount} clearly distinct drafts, each using a different writing style and a different opening sentence. All drafts must stay grounded in exactly the same customer facts — vary the voice, structure and word choice, never the substance.`
      : LENGTH_GUIDANCE[length] || LENGTH_GUIDANCE.medium;
  const languageHint = LANGUAGE_GUIDANCE[language] || LANGUAGE_GUIDANCE.English;

  const experienceText = String(experienceInput || '').trim();
  const feedbackText = String(additionalFeedback || '').trim();

  const outputRule = isAll
    ? `5. Return ONLY a valid JSON object with exactly three keys: "short", "medium" and "detailed". Each value is a string holding that version of the review. No markdown, no code fences, no extra text.`
    : multiDraft
      ? `5. Return ONLY a valid JSON object with one key "drafts": an array of ${draftCount} objects, each shaped as { "style": "<style label>", "text": "<the draft text>" }. No markdown, no code fences, no extra text.`
      : '5. Return ONLY the review text itself — no quotation marks, no title, no preamble, and no explanation.';

  let rules = [
    'You are an assistant that helps real customers polish their own feedback into an authentic, natural, human-sounding customer review.',
    'STRICT RULES:',
    "1. Base the review ONLY on the customer's actual input below. NEVER fabricate specific dishes, staff names, treatments, prices, dates, or events the customer did not mention.",
    '2. Mention the exact business name naturally.',
    '3. Avoid robotic buzzwords, hashtags, emojis spam, or exaggerated marketing hype.',
    "4. Match the customer's chosen sentiment honestly without overclaiming. If sentiment is \"Auto\", determine the most appropriate tone (Positive, Neutral, or Constructive Feedback) based on the customer's facts and language.",
    outputRule,
  ];

  const noDetailsRule =
    '6. The customer gave almost no specific details, so keep the review general and honest: do NOT name any specific dish, item, service, staff member, price, event or incident. For "Constructive Feedback", stay polite and general (for example, say there is some room for improvement) without inventing specific complaints.';
  rules.push(noDetailsRule);
  rules.push(categoryHint);
  rules.push(lengthHint);
  rules.push(languageHint);

  if (multiDraft) {
    const drafts = Array.from(
      { length: draftCount },
      (_, i) => styleLabelsForMultiDraft(style, i, category)
    );
    rules.push(
      `7. The ${draftCount} drafts must each use one of these distinct writing styles, in this order: ${drafts
        .map((d) => `"${d.label}" — ${d.description}`)
        .join(' ; ')}. Make every draft read differently — different opening, different sentence rhythm, different emphasis — while staying 100% faithful to the same facts.`
    );

    // Per-draft variation directives: each draft draws its own corner of the
    // combination space so even drafts inside one response differ in
    // opening, structure, word choice and flow.
    const perDraft = Array.isArray(variations) ? variations : null;
    if (perDraft) {
      for (let i = 0; i < Math.min(perDraft.length, draftCount); i += 1) {
        const v = perDraft[i];
        if (!v) continue;
        rules.push(
          `7a${i + 1}. Variation directives for draft ${i + 1} only (combine into one natural review, not a checklist): ` +
          `Opening — ${v.opening.directive} ` +
          `Sentence structure — ${v.structure.directive} ` +
          `Word choice — ${v.vocabulary.directive} ` +
          `Organization — ${v.organization.directive}`
        );
      }
    }
  } else if (style) {
    rules.push(
      `6b. Writing style for this draft: "${style.label}" — ${style.description}`
    );
  }

  if (variation) {
    rules.push(
      `7b. Variation directives for this draft (combine all of these into one natural review, not as a checklist): ` +
      `Opening — ${variation.opening.directive} ` +
      `Sentence structure — ${variation.structure.directive} ` +
      `Word choice — ${variation.vocabulary.directive} ` +
      `Organization — ${variation.organization.directive}`
    );
  }

  // Steer the output away from openings and endings already used for this
  // business recently, so consecutive reviews do not feel templated.
  const recentOpenings = Array.isArray(avoidOpenings) ? avoidOpenings.filter(Boolean) : [];
  const recentEndings = Array.isArray(avoidEndings) ? avoidEndings.filter(Boolean) : [];
  if (recentOpenings.length || recentEndings.length) {
    const parts = [];
    if (recentOpenings.length) {
      parts.push(
        `Do NOT open with any of these recent openings: ${recentOpenings.map((o) => `"${o}"`).join(', ')}.`
      );
    }
    if (recentEndings.length) {
      parts.push(
        `Do NOT close with any of these recent endings: ${recentEndings.map((e) => `"${e}"`).join(', ')}.`
      );
    }
    rules.push(`8. Freshness rule: ${parts.join(' ')}`);
  }

  const systemPrompt = rules.join('\n');

  const userPrompt = [
    `Business Name: ${businessName}`,
    `Business Category: ${category}`,
    address ? `Location: ${address}` : null,
    `Customer Sentiment: ${sentiment}`,
    experienceText ? `How was their experience: ${experienceText}` : null,
    feedbackText ? `Additional feedback: ${feedbackText}` : null,
    `Variation seed: ${variationSeed || 'standard'}`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    systemPrompt,
    userPrompt,
    expectJson: isAll || multiDraft,
    multiDraft,
    draftCount: multiDraft ? draftCount : 1,
    styles: multiDraft
      ? Array.from({ length: draftCount }, (_, i) => styleLabelsForMultiDraft(style, i, category))
      : [style],
    maxTokens: isAll ? 2000 : multiDraft ? 450 * draftCount + 200 : 450,
  };
}

function styleLabelsForMultiDraft(baseStyle, index, category) {
  // Build a distinct, ordered style lineup: base style first, then others that
  // fit the category, avoiding repeats. The seed rotates which alternative
  // style fills each remaining slot so drafts genuinely differ.
  const base = baseStyle || WRITING_STYLES[0];
  const others = WRITING_STYLES.filter((s) => s.id !== base.id);
  const fits = others.filter((s) => s.fits?.includes(category));
  const rest = others.filter((s) => !s.fits?.includes(category));
  const candidates = [base, ...fits, ...rest];
  const offset = hashSeed(`${base.id}::${category}`) % Math.max(1, others.length + 1);

  if (index === 0) return candidates[0];
  // Rotate through the remaining styles for drafts 1..n without repeating.
  const remaining = candidates.slice(1);
  const pickIndex = (offset + index - 1) % remaining.length;
  return remaining[pickIndex] || base;
}

class AiServiceError extends Error {
  constructor(message, statusCode = 502, code = 'AI_SERVICE_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Provider calls — timeouts + a single bounded retry on transient failures.
// ---------------------------------------------------------------------------
const RETRYABLE_HTTP = new Set([429, 500, 502, 503, 504]);

async function fetchWithRetry(url, options, { timeoutMs = 30000, retries = 1 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (RETRYABLE_HTTP.has(response.status) && attempt < retries) {
        lastErr = new AiServiceError(
          `Provider returned ${response.status}. Retrying...`,
          502,
          'AI_PROVIDER_ERROR'
        );
        // brief backoff for rate limits / transient 5xx
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      return response;
    } catch (err) {
      lastErr =
        err.name === 'TimeoutError' || err.name === 'AbortError'
          ? new AiServiceError('AI provider timed out. Please try again.', 504, 'AI_PROVIDER_TIMEOUT')
          : err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr;
}

function extractText(result, shape) {
  if (shape === 'gemini') {
    return (
      result?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || ''
    );
  }
  return result?.choices?.[0]?.message?.content?.trim() || '';
}

async function callGemini({ systemPrompt, userPrompt, maxTokens, expectJson, temperature = 0.85 }) {
  if (!env.geminiApiKey) {
    throw new AiServiceError(
      'AI review service is not configured. Please add GEMINI_API_KEY in server/.env (or switch AI_PROVIDER=openai with OPENAI_API_KEY).',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.geminiModel
  )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

  const response = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens || 450,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `Gemini API error (${response.status})`;
    throw new AiServiceError(errMsg, 502, 'AI_PROVIDER_ERROR');
  }

  const text = extractText(data, 'gemini');

  if (!text) {
    throw new AiServiceError('AI provider returned an empty response. Please try again.', 502, 'AI_EMPTY_RESPONSE');
  }

  return {
    text: text.replace(/^["“]|["”]$/g, '').trim(),
    provider: 'gemini',
    model: env.geminiModel,
  };
}

async function callOpenAI({ systemPrompt, userPrompt, maxTokens, expectJson, temperature = 0.85 }) {
  if (!env.openaiApiKey) {
    throw new AiServiceError(
      'AI review service is not configured. Please add OPENAI_API_KEY in server/.env (or switch AI_PROVIDER=gemini with GEMINI_API_KEY).',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const response = await fetchWithRetry('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: env.openaiModel,
      temperature,
      max_tokens: maxTokens || 450,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `OpenAI API error (${response.status})`;
    throw new AiServiceError(errMsg, 502, 'AI_PROVIDER_ERROR');
  }

  const text = extractText(data, 'openai');

  if (!text) {
    throw new AiServiceError('AI provider returned an empty response. Please try again.', 502, 'AI_EMPTY_RESPONSE');
  }

  return {
    text: text.replace(/^["“]|["”]$/g, '').trim(),
    provider: 'openai',
    model: env.openaiModel,
  };
}

async function callGroq({ systemPrompt, userPrompt, maxTokens, expectJson, temperature = 0.85 }) {
  if (!groqApiKey) {
    throw new AiServiceError(
      'Groq is not configured. Please add GROQ_API_KEY.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const response = await fetchWithRetry('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqApiKey}`,
    },
    body: JSON.stringify({
      model: groqModel,
      temperature,
      max_tokens: maxTokens || 450,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `Groq API error (${response.status})`;
    throw new AiServiceError(errMsg, 502, 'AI_PROVIDER_ERROR');
  }

  const text = extractText(data, 'openai');

  if (!text) {
    throw new AiServiceError('AI provider returned an empty response. Please try again.', 502, 'AI_EMPTY_RESPONSE');
  }

  return {
    text: text.replace(/^["“]|["”]$/g, '').trim(),
    provider: 'groq',
    model: groqModel,
  };
}

const PROVIDERS = {
  gemini: callGemini,
  openai: callOpenAI,
  groq: callGroq,
};

function providerConfigured(name) {
  if (name === 'gemini') return Boolean(env.geminiApiKey);
  if (name === 'openai') return Boolean(env.openaiApiKey);
  if (name === 'groq') return Boolean(groqApiKey);
  return false;
}

// Ordered fallback chain: primary first, then whichever configured providers
// remain. Groq and OpenAI are auto-fallbacks when configured.
function fallbackChain(primary) {
  const chain = [primary];
  for (const name of ['gemini', 'openai', 'groq']) {
    if (name !== primary && providerConfigured(name) && !chain.includes(name)) {
      chain.push(name);
    }
  }
  return chain;
}

function parseAllLengths(rawText) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  let data;
  try {
    data = JSON.parse(cleaned.slice(start, end + 1));
  } catch (err) {
    throw new AiServiceError('AI returned an unexpected format. Please try again.', 502, 'AI_BAD_FORMAT');
  }

  const pick = (key) => String(data?.[key] || '').replace(/^["“]|["”]$/g, '').trim();
  const reviews = {
    short: pick('short'),
    medium: pick('medium'),
    detailed: pick('detailed'),
  };

  if (!reviews.short || !reviews.medium || !reviews.detailed) {
    throw new AiServiceError('AI returned an incomplete response. Please try again.', 502, 'AI_BAD_FORMAT');
  }

  return reviews;
}

function parseMultiDrafts(rawText, expectedCount) {
  const cleaned = String(rawText || '').replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  let data;
  try {
    data = JSON.parse(cleaned.slice(start, end + 1));
  } catch (err) {
    throw new AiServiceError('AI returned an unexpected format. Please try again.', 502, 'AI_BAD_FORMAT');
  }

  let drafts = Array.isArray(data?.drafts) ? data.drafts : null;
  if (!drafts) {
    // Some models return a flat object; be forgiving.
    if (data && typeof data === 'object' && Array.isArray(data)) drafts = data;
  }

  const cleanedDrafts = (drafts || [])
    .map((d) => ({
      style: String(d?.style || '').trim(),
      text: String(d?.text || '').replace(/^["“]|["”]$/g, '').trim(),
    }))
    .filter((d) => d.text)
    .slice(0, expectedCount);

  if (cleanedDrafts.length < 2) {
    throw new AiServiceError('AI returned an incomplete response. Please try again.', 502, 'AI_BAD_FORMAT');
  }

  return cleanedDrafts;
}

async function runProvider(name, prompt) {
  const temperature = prompt.temperature || 0.85;
  const result = await PROVIDERS[name]({ ...prompt, temperature });

  if (prompt.expectJson && prompt.multiDraft) {
    const drafts = parseMultiDrafts(result.text, prompt.draftCount);
    return {
      ...result,
      text: drafts[0].text,
      drafts,
      provider: name,
    };
  }
  if (prompt.expectJson) {
    const reviews = parseAllLengths(result.text);
    return { ...result, text: reviews.medium, reviews };
  }
  return result;
}

async function runWithFallbacks(prompt) {
  const primary = String(env.aiProvider || 'gemini').toLowerCase();

  if (!PROVIDERS[primary]) {
    throw new AiServiceError(
      `Unsupported AI_PROVIDER "${env.aiProvider}". Supported values: gemini, openai, groq.`,
      500,
      'AI_NOT_CONFIGURED'
    );
  }

  const chain = fallbackChain(primary);
  let lastErr;
  for (const name of chain) {
    try {
      let result = await runProvider(name, prompt);

      // If multi-draft, check for similarity and retry with a fresh style
      // rotation, banned variation combos and a higher temperature.
      if (prompt.multiDraft && result.drafts && result.drafts.length > 1) {
        let retryCount = 0;

        while (draftsTooSimilar(result.drafts) && retryCount < MAX_RETRIES) {
          retryCount += 1;
          console.warn(
            `Drafts too similar (attempt ${retryCount}/${MAX_RETRIES}). Retrying with a fresh variation space...`
          );

          // Ban the combos the similar set used so the next draw lands in a
          // different corner of the combination space (not just a new seed).
          const drew = Array.isArray(prompt.variations)
            ? prompt.variations.map((v) => v && v.key).filter(Boolean)
            : [];
          banCombos(drew);

          // Adjust the variation seed to force a different style rotation
          const adjustedSeed = `${prompt.variationSeed || 'standard'}::retry${retryCount}`;
          const adjustedPrompt = { ...prompt, variationSeed: adjustedSeed };

          // Also slightly increase temperature for more variation
          const tempAdjust = Math.min(1.0, 0.85 + retryCount * 0.08);

          try {
            result = await runProviderWithTemperature(name, adjustedPrompt, tempAdjust);
            // Keep the banned-combo state current for subsequent retries.
            const nextDrew = Array.isArray(adjustedPrompt.variations)
              ? adjustedPrompt.variations.map((v) => v && v.key).filter(Boolean)
              : [];
            banCombos(nextDrew);
          } catch (retryErr) {
            // If retry fails, keep the last valid result
            console.warn(`Retry ${retryCount} failed: ${retryErr.message}`);
            break;
          }
        }
      }

      return result;
    } catch (err) {
      lastErr = err;
      // Configuration errors are not recoverable by trying another provider.
      if (err?.code === 'AI_NOT_CONFIGURED' && name === primary) {
        // Primary was explicitly unconfigured: still allow a configured fallback.
      }
      if (name !== primary) {
        console.error(`AI provider ${name} failed (${err.message}).`);
        continue;
      }
      if (name === primary && chain.length > 1) {
        console.error(`${name} failed (${err.message}). Trying fallback chain: ${chain.slice(1).join(', ')}...`);
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new AiServiceError('No AI provider available.', 503, 'AI_NOT_CONFIGURED');
}

async function runProviderWithTemperature(name, prompt, temperature, previousDrafts) {
  const providerFn = PROVIDERS[name];
  if (!providerFn) {
    throw new AiServiceError(`Unknown provider: ${name}`, 500, 'AI_NOT_CONFIGURED');
  }

  const result = await providerFn({
    ...prompt,
    temperature,
    maxTokens: prompt.maxTokens,
  });

  if (prompt.expectJson && prompt.multiDraft) {
    const drafts = parseMultiDrafts(result.text, prompt.draftCount);
    return {
      ...result,
      text: drafts[0].text,
      drafts,
      provider: name,
    };
  }
  if (prompt.expectJson) {
    const reviews = parseAllLengths(result.text);
    return { ...result, text: reviews.medium, reviews };
  }
  return result;
}

// ---------------------------------------------------------------------------
// Variation draws: for a given style lineup, draw one corner of the
// combination space per draft (banned combos skipped), and record which combo
// keys were used so a similarity retry can ban them and draw fresh ones.
// ---------------------------------------------------------------------------
function drawVariations(baseStyle, safeDraftCount, category, variationSeed, attempt) {
  if (safeDraftCount > 1) {
    const per = [];
    for (let i = 0; i < safeDraftCount; i += 1) {
      const draftStyle = styleLabelsForMultiDraft(baseStyle, i, category);
      per.push(pickVariation(draftStyle, `${variationSeed || 'standard'}::d${i}`, attempt));
    }
    return {
      variations: per,
      usedKeys: per.filter(Boolean).map((v) => v.key),
    };
  }
  const v = pickVariation(baseStyle, variationSeed, attempt);
  return { variation: v, usedKeys: v ? [v.key] : [] };
}

function banCombos(keys) {
  for (const k of keys || []) BANNED_COMBOS.add(k);
}

function resultTexts(result) {
  if (result.drafts && result.drafts.length) return result.drafts.map((d) => d.text);
  if (result.reviews) return Object.values(result.reviews);
  return [result.text];
}

// Backwards-compatible entry point. `draftCount` (1–3) requests multiple
// distinct alternative drafts in one call. When the client regenerates it can
// pass `avoidStyleId` (the id of the style just shown) so the next draft uses
// a different voice. Unknown ids are safely ignored.
//
// Every call draws deterministic, context-aware writing-variation
// combinations (200+ total directive space). After generation the drafts are
// checked against a rolling in-memory history of recent drafts; on an exact or
// near-duplicate hit the engine does ONE bounded retry with banned combos and
// a different style, then commits the winning drafts to the history window.
async function generateReviewWithAI(params) {
  const {
    variationSeed,
    avoidStyleId,
    draftCount,
    ...rest
  } = params;

  const safeDraftCount = Math.min(3, Math.max(1, Number(draftCount) || 1));
  const validAvoid = WRITING_STYLES.some((s) => s.id === avoidStyleId)
    ? avoidStyleId
    : undefined;

  // Auto language mode: the engine dynamically chooses English / Hinglish /
  // Gujlish, avoiding the languages used in the recent window so consecutive
  // generations vary. Pure Hindi and Gujarati are NEVER chosen automatically —
  // they only appear when the customer explicitly selects them.
  let resolvedLanguage = rest.language;
  if (!resolvedLanguage || resolvedLanguage === 'auto' || resolvedLanguage === 'Auto') {
    const recent = RECENT_AUTO_LANGUAGES.slice(-3);
    resolvedLanguage = pickAutoLanguage({ seed: `${variationSeed || 'auto'}`, avoidLanguages: recent });
  }
  rest.language = resolvedLanguage;

  const style = pickStyle({
    category: rest.category,
    seed: variationSeed,
    avoidStyleId: validAvoid,
    length: rest.length,
  });

  const buildAttempt = (attemptStyle, attempt) => {
    const draws = drawVariations(attemptStyle, safeDraftCount, rest.category, variationSeed, attempt);
    return {
      prompt: buildPrompt({
        ...rest,
        variationSeed,
        style: attemptStyle,
        draftCount: safeDraftCount,
        variation: draws.variation,
        variations: draws.variations,
        avoidOpenings: recentOpeningsForPrompt(3),
        avoidEndings: recentEndingsForPrompt(3),
      }),
      usedKeys: draws.usedKeys,
      style: attemptStyle,
    };
  };

  let attempt = buildAttempt(style, 0);
  let result = await runWithFallbacks(attempt.prompt);

  // Bounded history check: if this output collides with a recent draft,
  // ban its combos, switch style and regenerate exactly once.
  let verdict = evaluateAgainstHistory(resultTexts(result));
  if ((verdict.exact || verdict.near) && HISTORY_RETRY_MAX > 0) {
    console.warn(
      `Generated draft collided with recent history (exact=${verdict.exact} near=${verdict.near}). Retrying with fresh variation combos...`
    );
    banCombos(attempt.usedKeys);
    const retryStyle =
      pickStyle({
        category: rest.category,
        seed: `${variationSeed}::retry1`,
        avoidStyleId: attempt.style.id,
        length: rest.length,
      }) || attempt.style;
    const retry = buildAttempt(retryStyle, 1);
    try {
      const retryResult = await runWithFallbacks(retry.prompt);
      const retryVerdict = evaluateAgainstHistory(resultTexts(retryResult));
      if (!retryVerdict.exact) {
        result = retryResult;
        verdict = retryVerdict;
        banCombos(retry.usedKeys);
      } else {
        // Retry is also exact; keep the first result but ban both combos so
        // the next request starts from a completely different corner.
        banCombos(retry.usedKeys);
      }
    } catch (retryErr) {
      // The retry is best-effort: keep the first valid result rather than
      // failing a generation that already produced usable drafts.
      console.warn(`History-collision retry failed: ${retryErr.message}`);
    }
  }

  commitHistory(resultTexts(result), attempt.style.id);

  return {
    ...result,
    writingStyle: style ? style.label : '',
    writingStyleId: style ? style.id : '',
    languageUsed: resolvedLanguage,
    variationCombosUsed: attempt.usedKeys.length || undefined,
  };
}

function getAiConfigurationStatus() {
  const primary = String(env.aiProvider || 'gemini').toLowerCase();
  const primaryConfigured = providerConfigured(primary);

  return {
    provider: primary,
    model:
      primary === 'openai'
        ? env.openaiModel
        : primary === 'groq'
          ? groqModel
          : env.geminiModel,
    configured: primaryConfigured || Boolean(groqApiKey) || Boolean(env.openaiApiKey),
    fallback: fallbackChain(primary).slice(1).join(', ') || null,
    fallbackProviders: fallbackChain(primary).slice(1),
  };
}

module.exports = {
  generateReviewWithAI,
  getAiConfigurationStatus,
  AiServiceError,
  WRITING_STYLES,
  hasEnoughDetails,
  // Exported for testing/debugging
  getWordTrigrams,
  jaccardSimilarity,
  maxPairwiseSimilarity,
  draftsTooSimilar,
  SIMILARITY_THRESHOLD,
  MAX_RETRIES,
  pickStyle,
  styleLabelsForMultiDraft,
  CATEGORY_DEFAULT_STYLE,
  // 200+ variation engine
  OPENINGS,
  STRUCTURES,
  VOCABULARY,
  ORGANIZATIONS,
  STYLE_VARIATIONS,
  STYLE_VARIATION_RULES,
  variationSpace,
  variationSpaceTotal,
  pickVariation,
  BANNED_COMBOS,
  evaluateAgainstHistory,
  commitHistory,
  clearHistoryForTest,
  HISTORY_LIMIT,
  HISTORY_NEAR_THRESHOLD,
  HISTORY_RETRY_MAX,
  LANGUAGE_GUIDANCE,
  pickAutoLanguage,
};
