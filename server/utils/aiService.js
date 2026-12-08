const env = require('../config/env');

const groqApiKey = process.env.GROQ_API_KEY;
const groqModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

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
}) {
  const isAll = length === 'all';
  const categoryHint = CATEGORY_CONTEXT[category] || CATEGORY_CONTEXT.Other;
  const lengthHint = isAll
    ? ALL_LENGTHS_GUIDANCE
    : LENGTH_GUIDANCE[length] || LENGTH_GUIDANCE.medium;
  const languageHint = LANGUAGE_GUIDANCE[language] || LANGUAGE_GUIDANCE.English;

  const experienceText = String(experienceInput || '').trim();
  const feedbackText = String(additionalFeedback || '').trim();
  const hasDetails = Boolean(experienceText || feedbackText);

  const outputRule = isAll
    ? '5. Return ONLY a valid JSON object with exactly three keys: "short", "medium" and "detailed". Each value is a string holding that version of the review. No markdown, no code fences, no extra text.'
    : '5. Return ONLY the review text itself — no quotation marks, no title, no preamble, and no explanation.';

  const noDetailsRule = hasDetails
    ? null
    : '6. The customer gave NO specific details. Write a short, general and honest review that matches the sentiment. Do NOT mention any specific dish, item, service, staff member, price, event or incident. For "Constructive Feedback", stay polite and general (for example, say there is some room for improvement) without inventing specific complaints.';

  const systemPrompt = [
    'You are an assistant that helps real customers polish their own feedback into an authentic, natural, human-sounding customer review.',
    'STRICT RULES:',
    '1. Base the review ONLY on the customer\'s actual input below. NEVER fabricate specific dishes, staff names, treatments, prices, dates, or events the customer did not mention.',
    '2. Mention the exact business name naturally.',
    '3. Avoid robotic buzzwords, hashtags, emojis spam, or exaggerated marketing hype.',
    '4. Match the customer\'s chosen sentiment honestly without overclaiming.',
    outputRule,
    noDetailsRule,
    categoryHint,
    lengthHint,
    languageHint,
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    `Business Name: ${businessName}`,
    `Business Category: ${category}`,
    address ? `Location: ${address}` : null,
    `Customer Sentiment: ${sentiment}`,
    experienceText ? `How was their experience: ${experienceText}` : null,
    feedbackText ? `Additional feedback: ${feedbackText}` : null,
    `Writing variation style token: ${variationSeed || 'standard'}`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    systemPrompt,
    userPrompt,
    expectJson: isAll,
    maxTokens: isAll ? 2000 : 450,
  };
}

class AiServiceError extends Error {
  constructor(message, statusCode = 502, code = 'AI_SERVICE_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function callGemini({ systemPrompt, userPrompt, maxTokens, expectJson }) {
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

  const response = await fetch(endpoint, {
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
        temperature: 0.75,
        maxOutputTokens: maxTokens || 450,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    signal: AbortSignal.timeout(30000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `Gemini API error (${response.status})`;
    throw new AiServiceError(errMsg, 502, 'AI_PROVIDER_ERROR');
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new AiServiceError('AI provider returned an empty response. Please try again.', 502, 'AI_EMPTY_RESPONSE');
  }

  return {
    text: text.replace(/^["“]|["”]$/g, '').trim(),
    provider: 'gemini',
    model: env.geminiModel,
  };
}

async function callOpenAI({ systemPrompt, userPrompt, maxTokens, expectJson }) {
  if (!env.openaiApiKey) {
    throw new AiServiceError(
      'AI review service is not configured. Please add OPENAI_API_KEY in server/.env (or switch AI_PROVIDER=gemini with GEMINI_API_KEY).',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.openaiApiKey}`,
    },
    body: JSON.stringify({
      model: env.openaiModel,
      temperature: 0.75,
      max_tokens: maxTokens || 450,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(30000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `OpenAI API error (${response.status})`;
    throw new AiServiceError(errMsg, 502, 'AI_PROVIDER_ERROR');
  }

  const text = data?.choices?.[0]?.message?.content?.trim();

  if (!text) {
    throw new AiServiceError('AI provider returned an empty response. Please try again.', 502, 'AI_EMPTY_RESPONSE');
  }

  return {
    text: text.replace(/^["“]|["”]$/g, '').trim(),
    provider: 'openai',
    model: env.openaiModel,
  };
}

async function callGroq({ systemPrompt, userPrompt, maxTokens, expectJson }) {
  if (!groqApiKey) {
    throw new AiServiceError(
      'Groq is not configured. Please add GROQ_API_KEY.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqApiKey}`,
    },
    body: JSON.stringify({
      model: groqModel,
      temperature: 0.75,
      max_tokens: maxTokens || 450,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(30000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `Groq API error (${response.status})`;
    throw new AiServiceError(errMsg, 502, 'AI_PROVIDER_ERROR');
  }

  const text = data?.choices?.[0]?.message?.content?.trim();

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

async function runProvider(name, prompt) {
  const result = await PROVIDERS[name](prompt);
  if (prompt.expectJson) {
    const reviews = parseAllLengths(result.text);
    return { ...result, text: reviews.medium, reviews };
  }
  return result;
}

async function generateReviewWithAI(params) {
  const prompt = buildPrompt(params);
  const primary = String(env.aiProvider || 'gemini').toLowerCase();

  if (!PROVIDERS[primary]) {
    throw new AiServiceError(
      `Unsupported AI_PROVIDER "${env.aiProvider}". Supported values: gemini, openai, groq.`,
      500,
      'AI_NOT_CONFIGURED'
    );
  }

  try {
    return await runProvider(primary, prompt);
  } catch (err) {
    // Primary failed (limit reached, 429, timeout, bad format) -> try Groq
    if (primary !== 'groq' && groqApiKey) {
      console.error(`${primary} failed (${err.message}). Switching to Groq...`);
      try {
        return await runProvider('groq', prompt);
      } catch (groqErr) {
        console.error('Groq fallback also failed:', groqErr.message);
        throw groqErr;
      }
    }
    throw err;
  }
}

function getAiConfigurationStatus() {
  const primary = String(env.aiProvider || 'gemini').toLowerCase();
  const primaryConfigured =
    primary === 'openai'
      ? Boolean(env.openaiApiKey)
      : primary === 'groq'
      ? Boolean(groqApiKey)
      : Boolean(env.geminiApiKey);

  return {
    provider: primary,
    model:
      primary === 'openai'
        ? env.openaiModel
        : primary === 'groq'
        ? groqModel
        : env.geminiModel,
    configured: primaryConfigured || Boolean(groqApiKey),
    fallback: groqApiKey ? 'groq' : null,
  };
}

module.exports = {
  generateReviewWithAI,
  getAiConfigurationStatus,
  AiServiceError,
};
