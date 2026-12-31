const fs = require('fs');
const path = require('path');
const Business = require('../models/Business');
const Analytics = require('../models/Analytics');
const ReviewGeneration = require('../models/ReviewGeneration');
const { generateUniqueSlug, generateUniqueBusinessId } = require('../utils/slugify');
const {
  isValidHttpUrl,
  normalizeHttpUrl,
  isValidHexColor,
  resolveWhatsAppUrl,
  resolveInstagramUrl,
  cleanText,
} = require('../utils/validators');
const {
  buildPublicReviewUrl,
  generateQrDataUrl,
  generateQrPngBuffer,
} = require('../utils/qrService');

function removeUploadedLogoIfLocal(logoPath) {
  if (!logoPath || !logoPath.startsWith('/uploads/logos/')) return;
  const filename = path.basename(logoPath);
  const fullPath = path.join(__dirname, '..', 'uploads', 'logos', filename);
  fs.promises.unlink(fullPath).catch(() => {});
}

function parseBool(value, fallback = true) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return fallback;
}

function serializeBusiness(doc, metrics = null) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  return {
    ...obj,
    publicUrl: buildPublicReviewUrl(obj.slug),
    qrTargetUrl: buildPublicReviewUrl(obj.slug, { withQrSource: true }),
    analytics: metrics || {
      pageVisits: 0,
      qrScans: 0,
      reviewGenerations: 0,
      copyClicks: 0,
      googleRedirects: 0,
      whatsappClicks: 0,
      instagramClicks: 0,
    },
  };
}

async function getMetricsMapForBusinesses(businessObjectIds) {
  if (!businessObjectIds.length) return new Map();

  const rows = await Analytics.aggregate([
    { $match: { businessObjectId: { $in: businessObjectIds } } },
    {
      $group: {
        _id: {
          businessObjectId: '$businessObjectId',
          eventType: '$eventType',
        },
        count: { $sum: 1 },
      },
    },
  ]);

  const map = new Map();
  for (const id of businessObjectIds) {
    map.set(id.toString(), {
      pageVisits: 0,
      qrScans: 0,
      reviewGenerations: 0,
      copyClicks: 0,
      googleRedirects: 0,
      whatsappClicks: 0,
      instagramClicks: 0,
    });
  }

  for (const row of rows) {
    const key = row._id.businessObjectId.toString();
    const bucket = map.get(key);
    if (!bucket) continue;
    switch (row._id.eventType) {
      case 'page_visit':
        bucket.pageVisits = row.count;
        break;
      case 'qr_visit':
        bucket.qrScans = row.count;
        break;
      case 'review_generation':
        bucket.reviewGenerations = row.count;
        break;
      case 'copy_click':
        bucket.copyClicks = row.count;
        break;
      case 'google_redirect_click':
        bucket.googleRedirects = row.count;
        break;
      case 'whatsapp_click':
        bucket.whatsappClicks = row.count;
        break;
      case 'instagram_click':
        bucket.instagramClicks = row.count;
        break;
      default:
        break;
    }
  }

  return map;
}

async function listBusinesses(req, res, next) {
  try {
    const { search = '', category = '', status = '', showArchived = '' } = req.query;
    const filter = {};

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { businessName: regex },
        { slug: regex },
        { businessId: regex },
        { category: regex },
        { address: regex },
      ];
    }

    if (category && category !== 'All') {
      filter.category = category;
    }

    if (status === 'active') {
      filter.isActive = true;
    } else if (status === 'inactive') {
      filter.isActive = false;
    }

    // Archived records are hidden from the default list but never deleted.
    // Records created before the flag existed have no `archived` field, so
    // treat a missing field as "not archived" to keep them visible.
    if (String(showArchived).toLowerCase() !== 'true') {
      const archivedFilter = {
        $or: [{ archived: false }, { archived: { $exists: false } }],
      };
      filter.$and = filter.$and || [];
      if (filter.$or) {
        filter.$and.push({ $or: filter.$or });
        delete filter.$or;
      }
      filter.$and.push(archivedFilter);
    }

    const businesses = await Business.find(filter).sort({ createdAt: -1 });
    const metricsMap = await getMetricsMapForBusinesses(businesses.map((b) => b._id));

    const data = businesses.map((biz) =>
      serializeBusiness(biz, metricsMap.get(biz._id.toString()))
    );

    return res.json({
      success: true,
      count: data.length,
      businesses: data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getBusinessById(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({
        success: false,
        message: 'Business not found.',
      });
    }

    const metricsMap = await getMetricsMapForBusinesses([business._id]);
    const qrCodeDataUrl = await generateQrDataUrl(business.slug);

    return res.json({
      success: true,
      business: {
        ...serializeBusiness(business, metricsMap.get(business._id.toString())),
        qrCodeDataUrl,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createBusiness(req, res, next) {
  try {
    const body = req.body || {};
    const businessName = cleanText(body.businessName, 120);
    const category = cleanText(body.category, 50);
    const googleReviewUrl = normalizeHttpUrl(body.googleReviewUrl);

    if (!businessName) {
      return res.status(400).json({ success: false, message: 'Business name is required.' });
    }
    if (!Business.CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: 'Please select a valid business category.' });
    }
    if (!googleReviewUrl || !isValidHttpUrl(googleReviewUrl)) {
      return res.status(400).json({
        success: false,
        message: 'A valid Google Review URL (starting with http:// or https://) is required.',
      });
    }

    let logo = '';
    if (req.file) {
      logo = `/uploads/logos/${req.file.filename}`;
    } else if (body.logoUrl) {
      const normalizedLogo = normalizeHttpUrl(body.logoUrl);
      if (!normalizedLogo) {
        return res.status(400).json({ success: false, message: 'Logo URL must be a valid HTTP/HTTPS URL.' });
      }
      logo = normalizedLogo;
    }

    const whatsappNumber = cleanText(body.whatsappNumber, 30);
    const whatsappUrl = resolveWhatsAppUrl(body.whatsappUrl, whatsappNumber);
    if (body.whatsappUrl && body.whatsappUrl.trim() && !whatsappUrl) {
      return res.status(400).json({ success: false, message: 'Invalid WhatsApp URL.' });
    }

    const instagramUsername = cleanText(body.instagramUsername, 60).replace(/^@+/, '');
    const instagramUrl = resolveInstagramUrl(body.instagramUrl, instagramUsername);
    if (body.instagramUrl && body.instagramUrl.trim() && !instagramUrl) {
      return res.status(400).json({ success: false, message: 'Invalid Instagram Profile URL.' });
    }

    const preferredLanguage = Business.LANGUAGES.includes(body.preferredLanguage)
      ? body.preferredLanguage
      : 'English';

    const themeColor = isValidHexColor(body.themeColor) ? body.themeColor.trim() : '#C6A76A';
    const welcomeMessage =
      cleanText(body.welcomeMessage, 250) ||
      'We value your feedback! Share your honest experience with us.';

    const businessId = await generateUniqueBusinessId();
    const slug = await generateUniqueSlug(body.customSlug || businessName);

    const created = await Business.create({
      businessId,
      businessName,
      slug,
      category,
      description: cleanText(body.description, 600),
      logo,
      address: cleanText(body.address, 250),
      googleReviewUrl,
      whatsappNumber,
      whatsappUrl,
      whatsappEnabled: parseBool(body.whatsappEnabled, true),
      instagramUsername,
      instagramUrl,
      instagramEnabled: parseBool(body.instagramEnabled, true),
      preferredLanguage,
      welcomeMessage,
      themeColor,
      isActive: parseBool(body.isActive, true),
      qrVersion: 1,
    });

    const qrCodeDataUrl = await generateQrDataUrl(created.slug);

    return res.status(201).json({
      success: true,
      message: 'Business created successfully.',
      business: {
        ...serializeBusiness(created),
        qrCodeDataUrl,
      },
    });
  } catch (err) {
    if (req.file) {
      removeUploadedLogoIfLocal(`/uploads/logos/${req.file.filename}`);
    }
    return next(err);
  }
}

async function updateBusiness(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      if (req.file) removeUploadedLogoIfLocal(`/uploads/logos/${req.file.filename}`);
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    const body = req.body || {};

    if (body.businessName !== undefined) {
      const name = cleanText(body.businessName, 120);
      if (!name) {
        return res.status(400).json({ success: false, message: 'Business name cannot be empty.' });
      }
      business.businessName = name;
    }

    if (body.category !== undefined) {
      if (!Business.CATEGORIES.includes(body.category)) {
        return res.status(400).json({ success: false, message: 'Invalid business category.' });
      }
      business.category = body.category;
    }

    if (body.customSlug !== undefined && body.customSlug.trim() && body.customSlug.trim() !== business.slug) {
      business.slug = await generateUniqueSlug(body.customSlug.trim(), business._id);
    }

    if (body.description !== undefined) business.description = cleanText(body.description, 600);
    if (body.address !== undefined) business.address = cleanText(body.address, 250);

    if (body.googleReviewUrl !== undefined) {
      const url = normalizeHttpUrl(body.googleReviewUrl);
      if (!url || !isValidHttpUrl(url)) {
        return res.status(400).json({ success: false, message: 'A valid Google Review URL is required.' });
      }
      business.googleReviewUrl = url;
    }

    if (req.file) {
      removeUploadedLogoIfLocal(business.logo);
      business.logo = `/uploads/logos/${req.file.filename}`;
    } else if (parseBool(body.removeLogo, false)) {
      removeUploadedLogoIfLocal(business.logo);
      business.logo = '';
    } else if (body.logoUrl !== undefined && body.logoUrl.trim()) {
      const normalizedLogo = normalizeHttpUrl(body.logoUrl);
      if (!normalizedLogo) {
        return res.status(400).json({ success: false, message: 'Logo URL must be a valid HTTP/HTTPS URL.' });
      }
      removeUploadedLogoIfLocal(business.logo);
      business.logo = normalizedLogo;
    }

    if (parseBool(body.removeWhatsapp, false)) {
      business.whatsappNumber = '';
      business.whatsappUrl = '';
      business.whatsappEnabled = false;
    } else {
      if (body.whatsappNumber !== undefined) {
        business.whatsappNumber = cleanText(body.whatsappNumber, 30);
      }
      if (body.whatsappUrl !== undefined || body.whatsappNumber !== undefined) {
        const rawUrl = body.whatsappUrl !== undefined ? body.whatsappUrl : business.whatsappUrl;
        if (rawUrl && rawUrl.trim()) {
          const normalized = normalizeHttpUrl(rawUrl);
          if (!normalized) {
            return res.status(400).json({ success: false, message: 'Invalid WhatsApp URL.' });
          }
          business.whatsappUrl = normalized;
        } else {
          business.whatsappUrl = resolveWhatsAppUrl('', business.whatsappNumber);
        }
      }
      if (body.whatsappEnabled !== undefined) {
        business.whatsappEnabled = parseBool(body.whatsappEnabled, business.whatsappEnabled);
      }
    }

    if (parseBool(body.removeInstagram, false)) {
      business.instagramUsername = '';
      business.instagramUrl = '';
      business.instagramEnabled = false;
    } else {
      if (body.instagramUsername !== undefined) {
        business.instagramUsername = cleanText(body.instagramUsername, 60).replace(/^@+/, '');
      }
      if (body.instagramUrl !== undefined || body.instagramUsername !== undefined) {
        const rawUrl = body.instagramUrl !== undefined ? body.instagramUrl : business.instagramUrl;
        if (rawUrl && rawUrl.trim()) {
          const normalized = normalizeHttpUrl(rawUrl);
          if (!normalized) {
            return res.status(400).json({ success: false, message: 'Invalid Instagram Profile URL.' });
          }
          business.instagramUrl = normalized;
        } else {
          business.instagramUrl = resolveInstagramUrl('', business.instagramUsername);
        }
      }
      if (body.instagramEnabled !== undefined) {
        business.instagramEnabled = parseBool(body.instagramEnabled, business.instagramEnabled);
      }
    }

    if (body.preferredLanguage !== undefined && Business.LANGUAGES.includes(body.preferredLanguage)) {
      business.preferredLanguage = body.preferredLanguage;
    }

    if (body.welcomeMessage !== undefined) {
      business.welcomeMessage =
        cleanText(body.welcomeMessage, 250) ||
        'We value your feedback! Share your honest experience with us.';
    }

    if (body.themeColor !== undefined && isValidHexColor(body.themeColor)) {
      business.themeColor = body.themeColor.trim();
    }

    if (body.isActive !== undefined) {
      business.isActive = parseBool(body.isActive, business.isActive);
    }

    await business.save();
    const metricsMap = await getMetricsMapForBusinesses([business._id]);
    const qrCodeDataUrl = await generateQrDataUrl(business.slug);

    return res.json({
      success: true,
      message: 'Business updated successfully.',
      business: {
        ...serializeBusiness(business, metricsMap.get(business._id.toString())),
        qrCodeDataUrl,
      },
    });
  } catch (err) {
    if (req.file) {
      removeUploadedLogoIfLocal(`/uploads/logos/${req.file.filename}`);
    }
    return next(err);
  }
}

async function toggleBusinessStatus(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    business.isActive =
      typeof req.body?.isActive === 'boolean' ? req.body.isActive : !business.isActive;
    await business.save();

    return res.json({
      success: true,
      message: `Business ${business.isActive ? 'activated' : 'deactivated'} successfully.`,
      business: serializeBusiness(business),
    });
  } catch (err) {
    return next(err);
  }
}

async function toggleBusinessArchived(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    // Non-destructive: archiving only hides the record from the default admin
    // list. The record, its ID, URL, QR and all counters are preserved.
    business.archived =
      typeof req.body?.archived === 'boolean' ? req.body.archived : !business.archived;
    await business.save();

    return res.json({
      success: true,
      message: `Business ${business.archived ? 'archived' : 'restored'}. It is ${
        business.archived ? 'hidden from' : 'visible in'
      } the default list — the record and all its data are preserved.`,
      business: serializeBusiness(business),
    });
  } catch (err) {
    return next(err);
  }
}

// Data-preservation rule: businesses are never permanently deleted. This
// endpoint now archives the record instead — the document, its MongoDB ID,
// its public URL, QR data and all analytics/review counters are kept intact.
async function deleteBusiness(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    business.archived = true;
    await business.save();

    return res.json({
      success: true,
      message:
        'This business has been archived, not deleted. Its record, URL, QR code and all counters are preserved. You can restore it anytime from the archived view.',
      business: serializeBusiness(business),
    });
  } catch (err) {
    return next(err);
  }
}

async function getBusinessQr(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    const qrCodeDataUrl = await generateQrDataUrl(business.slug);
    return res.json({
      success: true,
      businessId: business.businessId,
      businessName: business.businessName,
      slug: business.slug,
      qrVersion: business.qrVersion,
      publicUrl: buildPublicReviewUrl(business.slug),
      qrTargetUrl: buildPublicReviewUrl(business.slug, { withQrSource: true }),
      qrCodeDataUrl,
    });
  } catch (err) {
    return next(err);
  }
}

async function regenerateBusinessQr(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    business.qrVersion = (business.qrVersion || 1) + 1;
    await business.save();

    const qrCodeDataUrl = await generateQrDataUrl(business.slug);
    return res.json({
      success: true,
      message: 'QR code regenerated successfully.',
      qrVersion: business.qrVersion,
      publicUrl: buildPublicReviewUrl(business.slug),
      qrTargetUrl: buildPublicReviewUrl(business.slug, { withQrSource: true }),
      qrCodeDataUrl,
    });
  } catch (err) {
    return next(err);
  }
}

async function downloadBusinessQrPng(req, res, next) {
  try {
    const business = await Business.findById(req.params.id);
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found.' });
    }

    const pngBuffer = await generateQrPngBuffer(business.slug, { width: 1024 });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${business.slug}-qr.png"`);
    return res.send(pngBuffer);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listBusinesses,
  getBusinessById,
  createBusiness,
  updateBusiness,
  toggleBusinessStatus,
  toggleBusinessArchived,
  deleteBusiness,
  getBusinessQr,
  regenerateBusinessQr,
  downloadBusinessQrPng,
};
