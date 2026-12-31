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
  English: 'Write the review strictly in natural, fluent English.',
  Hindi: 'Write the review strictly in natural, fluent Hindi (Devanagari script).',
  Gujarati: 'Write the review strictly in natural, fluent Gujarati (Gujarati script).',
};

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
    "4. Match the customer's chosen sentiment honestly without overclaiming.",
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
  } else if (style) {
    rules.push(
      `6b. Writing style for this draft: "${style.label}" — ${style.description}`
    );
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

      // If multi-draft, check for similarity and retry with adjusted seed/temperature
      if (prompt.multiDraft && result.drafts && result.drafts.length > 1) {
        let retryCount = 0;
        const previousDrafts = result.drafts.map((d) => ({ text: d.text, style: d.style }));

        while (draftsTooSimilar(result.drafts) && retryCount < MAX_RETRIES) {
          retryCount += 1;
          console.warn(
            `Drafts too similar (attempt ${retryCount}/${MAX_RETRIES}). Retrying with adjusted seed...`
          );

          // Adjust the variation seed to force a different style rotation
          const adjustedSeed = `${prompt.variationSeed || 'standard'}::retry${retryCount}`;
          const adjustedPrompt = {
            ...prompt,
            variationSeed: adjustedSeed,
          };

          // Also slightly increase temperature for more variation
          const tempAdjust = Math.min(1.0, 0.85 + retryCount * 0.08);

          try {
            // We need to call the provider directly with adjusted temperature
            result = await runProviderWithTemperature(name, adjustedPrompt, tempAdjust, previousDrafts);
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

// Backwards-compatible single-draft entry point. `draftCount` (1–3) requests
// multiple distinct alternative drafts in one call. When the client regenerates
// it can pass `avoidStyleId` (the id of the style just shown) so the next draft
// uses a different voice. Unknown ids are safely ignored.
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

  const style = pickStyle({
    category: rest.category,
    seed: variationSeed,
    avoidStyleId: validAvoid,
    length: rest.length,
  });

  const prompt = buildPrompt({
    ...rest,
    variationSeed,
    style,
    draftCount: safeDraftCount,
  });

  const result = await runWithFallbacks(prompt);

  return {
    ...result,
    writingStyle: style ? style.label : '',
    writingStyleId: style ? style.id : '',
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
};
