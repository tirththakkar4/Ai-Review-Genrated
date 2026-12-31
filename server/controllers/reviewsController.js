const ReviewGeneration = require('../models/ReviewGeneration');
const Business = require('../models/Business');

const ALLOWED_SORTS = new Set(['-createdAt', 'createdAt']);
const PAGE_SIZE_MAX = 100;

// Admin: list review generations with search, filters, and pagination.
async function listReviews(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      PAGE_SIZE_MAX,
      Math.max(1, parseInt(req.query.limit, 10) || 25)
    );
    const skip = (page - 1) * limit;

    const search = String(req.query.search || '').trim();
    const businessObjectId = req.query.businessId ? String(req.query.businessId) : '';
    const sentiment = String(req.query.sentiment || '').trim();
    const language = String(req.query.language || '').trim();
    const style = String(req.query.style || '').trim();
    const showArchived = String(req.query.showArchived || '') === 'true';
    const from = req.query.from ? new Date(req.query.from) : null;
    const to = req.query.to ? new Date(req.query.to) : null;

    const filter = {};

    if (businessObjectId) {
      filter.businessObjectId = businessObjectId;
    }

    if (sentiment) {
      filter.sentiment = sentiment;
    }

    if (language) {
      filter.language = language;
    }

    if (style) {
      filter.writingStyle = style;
    }

    // Default view hides archived; showArchived=true includes them;
    // showArchived=false explicitly restricts to active.
    if (showArchived !== true) {
      filter.archived = false;
    }

    if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
      filter.createdAt = {};
      if (from && !Number.isNaN(from.getTime())) filter.createdAt.$gte = from;
      if (to && !Number.isNaN(to.getTime())) filter.createdAt.$lte = to;
    }

    if (search) {
      // Search across generated text + customer input. Escape regex specials.
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { generatedText: { $regex: escaped, $options: 'i' } },
        { experienceInput: { $regex: escaped, $options: 'i' } },
        { additionalFeedback: { $regex: escaped, $options: 'i' } },
      ];
    }

    const sort = ALLOWED_SORTS.has(req.query.sort) ? req.query.sort : '-createdAt';
    const sortKey = sort.replace('-', '');
    const sortDir = sort.startsWith('-') ? -1 : 1;

    const [items, total, businesses] = await Promise.all([
      ReviewGeneration.find(filter)
        .sort({ [sortKey]: sortDir })
        .skip(skip)
        .limit(limit)
        .populate('businessObjectId', 'businessName businessId slug category themeColor logo isActive')
        .lean(),
      ReviewGeneration.countDocuments(filter),
      // Category list is small; fetch active businesses once to expose as filter options.
      Business.find({ isActive: true }).select('businessName category slug').lean(),
    ]);

    res.json({
      success: true,
      reviews: items,
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      businessOptions: businesses,
    });
  } catch (err) {
    next(err);
  }
}

// Admin: single review detail (incl. archived).
async function getReviewById(req, res, next) {
  try {
    const review = await ReviewGeneration.findById(req.params.id)
      .populate('businessObjectId', 'businessName businessId slug category themeColor logo isActive')
      .lean();

    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found.' });
    }

    res.json({ success: true, review });
  } catch (err) {
    next(err);
  }
}

// Admin: archive / unarchive without deleting (non-destructive).
async function toggleReviewArchived(req, res, next) {
  try {
    const review = await ReviewGeneration.findById(req.params.id);
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found.' });
    }

    review.archived = !review.archived;
    await review.save();

    res.json({
      success: true,
      message: review.archived ? 'Review archived.' : 'Review restored.',
      review,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listReviews,
  getReviewById,
  toggleReviewArchived,
};
