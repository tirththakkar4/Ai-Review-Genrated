const Business = require('../models/Business');
const Analytics = require('../models/Analytics');
const ReviewGeneration = require('../models/ReviewGeneration');
const { generateReviewWithAI, hasEnoughDetails } = require('../utils/aiService');
const { cleanText, isValidHttpUrl } = require('../utils/validators');

const ALLOWED_PUBLIC_EVENTS = new Set([
  'page_visit',
  'qr_visit',
  'copy_click',
  'google_redirect_click',
  'whatsapp_click',
  'instagram_click',
]);

async function getPublicBusiness(req, res, next) {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const business = await Business.findOne({ slug }).lean();

    if (!business) {
      return res.status(404).json({
        success: false,
        code: 'BUSINESS_NOT_FOUND',
        message: 'We could not find a review page for this business.',
      });
    }

    if (!business.isActive) {
      return res.json({
        success: true,
        isActive: false,
        business: {
          businessName: business.businessName,
          category: business.category,
          logo: business.logo,
          themeColor: business.themeColor,
        },
      });
    }

    const whatsappActive = Boolean(
      business.whatsappEnabled && business.whatsappUrl && isValidHttpUrl(business.whatsappUrl)
    );
    const instagramActive = Boolean(
      business.instagramEnabled && business.instagramUrl && isValidHttpUrl(business.instagramUrl)
    );

    return res.json({
      success: true,
      isActive: true,
      business: {
        businessId: business.businessId,
        businessName: business.businessName,
        slug: business.slug,
        category: business.category,
        description: business.description,
        logo: business.logo,
        address: business.address,
        googleReviewUrl: business.googleReviewUrl,
        preferredLanguage: business.preferredLanguage,
        welcomeMessage: business.welcomeMessage,
        themeColor: business.themeColor,
        whatsapp: whatsappActive
          ? { enabled: true, url: business.whatsappUrl }
          : { enabled: false, url: '' },
        instagram: instagramActive
          ? {
              enabled: true,
              url: business.instagramUrl,
              username: business.instagramUsername,
            }
          : { enabled: false, url: '', username: '' },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function trackPublicEvent(req, res, next) {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const { eventType, sessionId = '', metadata = {} } = req.body || {};

    if (!ALLOWED_PUBLIC_EVENTS.has(eventType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid analytics event type.',
      });
    }

    const business = await Business.findOne({ slug }).select('_id businessId isActive');
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    if (!business.isActive) {
      return res.status(403).json({ success: false, message: 'Business page is inactive.' });
    }

    await Analytics.create({
      businessId: business.businessId,
      businessObjectId: business._id,
      eventType,
      sessionId: cleanText(sessionId, 120),
      userAgent: cleanText(req.headers['user-agent'] || '', 300),
      metadata: typeof metadata === 'object' && metadata !== null ? metadata : {},
    });

    return res.status(201).json({ success: true });
  } catch (err) {
    return next(err);
  }
}

async function generatePublicReview(req, res, next) {
  try {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const business = await Business.findOne({ slug });

    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    if (!business.isActive) {
      return res.status(403).json({
        success: false,
        message: 'This business review page is currently inactive.',
      });
    }

    const body = req.body || {};
    // experienceInput is now OPTIONAL (can be an empty string)
    const experienceInput = cleanText(body.experienceInput, 1000);
    const additionalFeedback = cleanText(body.additionalFeedback, 600);

    const allowedSentiments = ['Auto', 'Positive', 'Neutral', 'Constructive Feedback'];
    const sentiment = allowedSentiments.includes(body.sentiment) ? body.sentiment : 'Auto';

    // 'all' = generate short, medium and detailed in a single AI call
    const allowedLengths = ['short', 'medium', 'detailed', 'all'];
    const length = allowedLengths.includes(body.length) ? body.length : 'medium';

    const allowedLanguages = ['English', 'Hinglish', 'Gujlish', 'Hindi', 'Gujarati', 'auto'];
    const language = allowedLanguages.includes(body.language)
      ? body.language
      : business.preferredLanguage || 'English';

    const sessionId = cleanText(body.sessionId, 120);
    const variationSeed = cleanText(body.variationSeed, 40);

    // Regenerate asks the engine to avoid the style used last time so the new
    // draft is genuinely different. Multiple distinct drafts can be requested
    // in a single call (server-side only; no keys or prompts are exposed).
    const avoidStyleId = cleanText(body.avoidStyleId, 60);
    const draftCount = Math.min(3, Math.max(1, Number(body.draftCount) || 1));

    const aiResult = await generateReviewWithAI({
      businessName: business.businessName,
      category: business.category,
      address: business.address,
      experienceInput,
      additionalFeedback,
      sentiment,
      length,
      language,
      variationSeed,
      avoidStyleId,
      draftCount,
    });

    // The database only stores one length per record, so 'all' is saved as 'medium'
    const storedLength = length === 'all' ? 'medium' : length;

    // Authenticity rule: when the customer gave almost no details we still
    // produce a grounded, general review (the AI is instructed never to
    // invent specifics), but we surface a flag so the UI can gently ask the
    // customer for a bit more detail instead of presenting a thin draft.
    const needsMoreDetails = !hasEnoughDetails(experienceInput, additionalFeedback);

    const storedLanguage =
      language === 'auto' ? aiResult.languageUsed || 'English' : language;

    await Promise.all([
      ReviewGeneration.create({
        businessId: business.businessId,
        businessObjectId: business._id,
        experienceInput,
        additionalFeedback,
        sentiment,
        length: storedLength,
        language: storedLanguage,
        generatedText: aiResult.text,
        aiProvider: aiResult.provider,
        modelUsed: aiResult.model,
        sessionId,
        writingStyle: aiResult.writingStyle || '',
      }),
      Analytics.create({
        businessId: business.businessId,
        businessObjectId: business._id,
        eventType: 'review_generation',
        sessionId,
        userAgent: cleanText(req.headers['user-agent'] || '', 300),
        metadata: {
          sentiment,
          length: storedLength,
          language,
          ...(language === 'auto' ? { languageUsed: aiResult.languageUsed || 'English' } : {}),
          ...(aiResult.writingStyle ? { writingStyle: aiResult.writingStyle } : {}),
          ...(aiResult.drafts ? { draftCount: aiResult.drafts.length } : {}),
        },
      }),
    ]);

    return res.json({
      success: true,
      review: aiResult.text,
      ...(aiResult.reviews ? { reviews: aiResult.reviews } : {}),
      ...(aiResult.drafts ? { drafts: aiResult.drafts } : {}),
      writingStyle: aiResult.writingStyle || '',
      needsMoreDetails,
      length: storedLength,
      language,
      sentiment,
      provider: aiResult.provider,
      model: aiResult.model,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPublicBusiness,
  trackPublicEvent,
  generatePublicReview,
};
