const Business = require('../models/Business');
const Analytics = require('../models/Analytics');
const ReviewGeneration = require('../models/ReviewGeneration');

async function getDashboardAnalytics(_req, res, next) {
  try {
    const [
      totalBusinesses,
      activeBusinesses,
      inactiveBusinesses,
      eventCounts,
      recentEvents,
      topBusinessRows,
      dailyRows,
    ] = await Promise.all([
      Business.countDocuments(),
      Business.countDocuments({ isActive: true }),
      Business.countDocuments({ isActive: false }),
      Analytics.aggregate([
        { $group: { _id: '$eventType', count: { $sum: 1 } } },
      ]),
      Analytics.find()
        .sort({ createdAt: -1 })
        .limit(20)
        .populate('businessObjectId', 'businessName slug category themeColor logo')
        .lean(),
      Analytics.aggregate([
        {
          $group: {
            _id: '$businessObjectId',
            qrScans: { $sum: { $cond: [{ $eq: ['$eventType', 'qr_visit'] }, 1, 0] } },
            pageVisits: { $sum: { $cond: [{ $eq: ['$eventType', 'page_visit'] }, 1, 0] } },
            reviewGenerations: {
              $sum: { $cond: [{ $eq: ['$eventType', 'review_generation'] }, 1, 0] },
            },
            copyClicks: { $sum: { $cond: [{ $eq: ['$eventType', 'copy_click'] }, 1, 0] } },
            googleRedirects: {
              $sum: { $cond: [{ $eq: ['$eventType', 'google_redirect_click'] }, 1, 0] },
            },
            whatsappClicks: {
              $sum: { $cond: [{ $eq: ['$eventType', 'whatsapp_click'] }, 1, 0] },
            },
            instagramClicks: {
              $sum: { $cond: [{ $eq: ['$eventType', 'instagram_click'] }, 1, 0] },
            },
          },
        },
        { $sort: { qrScans: -1, reviewGenerations: -1, pageVisits: -1 } },
        { $limit: 10 },
        {
          $lookup: {
            from: 'Businesses',
            localField: '_id',
            foreignField: '_id',
            as: 'business',
          },
        },
        { $unwind: '$business' },
        {
          $project: {
            _id: 1,
            businessId: '$business.businessId',
            businessName: '$business.businessName',
            slug: '$business.slug',
            category: '$business.category',
            isActive: '$business.isActive',
            themeColor: '$business.themeColor',
            qrScans: 1,
            pageVisits: 1,
            reviewGenerations: 1,
            copyClicks: 1,
            googleRedirects: 1,
            whatsappClicks: 1,
            instagramClicks: 1,
          },
        },
      ]),
      Analytics.aggregate([
        {
          $match: {
            createdAt: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              eventType: '$eventType',
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.date': 1 } },
      ]),
    ]);

    const totals = {
      totalBusinesses,
      activeBusinesses,
      inactiveBusinesses,
      totalPageVisits: 0,
      totalQrScans: 0,
      totalReviewGenerations: 0,
      totalCopyClicks: 0,
      totalGoogleRedirects: 0,
      totalWhatsappClicks: 0,
      totalInstagramClicks: 0,
    };

    for (const row of eventCounts) {
      switch (row._id) {
        case 'page_visit':
          totals.totalPageVisits = row.count;
          break;
        case 'qr_visit':
          totals.totalQrScans = row.count;
          break;
        case 'review_generation':
          totals.totalReviewGenerations = row.count;
          break;
        case 'copy_click':
          totals.totalCopyClicks = row.count;
          break;
        case 'google_redirect_click':
          totals.totalGoogleRedirects = row.count;
          break;
        case 'whatsapp_click':
          totals.totalWhatsappClicks = row.count;
          break;
        case 'instagram_click':
          totals.totalInstagramClicks = row.count;
          break;
        default:
          break;
      }
    }

    const recentActivity = recentEvents.map((ev) => ({
      id: ev._id,
      eventType: ev.eventType,
      businessId: ev.businessId,
      businessName: ev.businessObjectId?.businessName || 'Unknown Business',
      slug: ev.businessObjectId?.slug || '',
      category: ev.businessObjectId?.category || '',
      themeColor: ev.businessObjectId?.themeColor || '#C6A76A',
      metadata: ev.metadata || {},
      createdAt: ev.createdAt,
    }));

    const dailyMap = new Map();
    for (const row of dailyRows) {
      const date = row._id.date;
      if (!dailyMap.has(date)) {
        dailyMap.set(date, {
          date,
          qrScans: 0,
          pageVisits: 0,
          reviewGenerations: 0,
          googleRedirects: 0,
        });
      }
      const entry = dailyMap.get(date);
      if (row._id.eventType === 'qr_visit') entry.qrScans = row.count;
      if (row._id.eventType === 'page_visit') entry.pageVisits = row.count;
      if (row._id.eventType === 'review_generation') entry.reviewGenerations = row.count;
      if (row._id.eventType === 'google_redirect_click') entry.googleRedirects = row.count;
    }

    return res.json({
      success: true,
      overview: totals,
      recentActivity,
      topBusinesses: topBusinessRows,
      dailyTrend: Array.from(dailyMap.values()),
    });
  } catch (err) {
    return next(err);
  }
}

async function getBusinessAnalytics(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    const [eventCounts, uniqueSessions, recentEvents, recentGenerations] = await Promise.all([
      Analytics.aggregate([
        { $match: { businessObjectId: business._id } },
        { $group: { _id: '$eventType', count: { $sum: 1 } } },
      ]),
      Analytics.distinct('sessionId', {
        businessObjectId: business._id,
        sessionId: { $ne: '' },
      }),
      Analytics.find({ businessObjectId: business._id })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      ReviewGeneration.find({ businessObjectId: business._id })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
    ]);

    const summary = {
      pageVisits: 0,
      qrScans: 0,
      reviewGenerations: 0,
      copyClicks: 0,
      googleRedirects: 0,
      whatsappClicks: 0,
      instagramClicks: 0,
      uniqueSessions: uniqueSessions.length,
    };

    for (const row of eventCounts) {
      switch (row._id) {
        case 'page_visit':
          summary.pageVisits = row.count;
          break;
        case 'qr_visit':
          summary.qrScans = row.count;
          break;
        case 'review_generation':
          summary.reviewGenerations = row.count;
          break;
        case 'copy_click':
          summary.copyClicks = row.count;
          break;
        case 'google_redirect_click':
          summary.googleRedirects = row.count;
          break;
        case 'whatsapp_click':
          summary.whatsappClicks = row.count;
          break;
        case 'instagram_click':
          summary.instagramClicks = row.count;
          break;
        default:
          break;
      }
    }

    return res.json({
      success: true,
      business: {
        id: business._id,
        businessId: business.businessId,
        businessName: business.businessName,
        slug: business.slug,
        category: business.category,
        isActive: business.isActive,
      },
      summary,
      recentEvents,
      recentGenerations,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboardAnalytics,
  getBusinessAnalytics,
};
