const SiteSettings = require('../models/SiteSettings');
const { isValidHexColor, isValidHttpUrl, normalizeHttpUrl } = require('../utils/validators');

const DEFAULTS = {
  primaryColor: '#C6A76A',
  secondaryColor: '#E2CD9F',
  siteImage: '',
  siteImageEnabled: true,
};

async function getSettingsDocument() {
  let doc = await SiteSettings.findOne({ key: 'site' });
  if (!doc) {
    doc = await SiteSettings.create({ key: 'site', ...DEFAULTS });
  }
  return doc;
}

function toPublicSettings(doc) {
  return {
    primaryColor: doc.primaryColor || DEFAULTS.primaryColor,
    secondaryColor: doc.secondaryColor || DEFAULTS.secondaryColor,
    siteImage: doc.siteImage || '',
    siteImageEnabled: doc.siteImageEnabled !== false,
    updatedAt: doc.updatedAt,
  };
}

// Admin: GET current settings
async function getAdminSettings(_req, res, next) {
  try {
    const doc = await getSettingsDocument();
    res.json({ success: true, settings: toPublicSettings(doc) });
  } catch (err) {
    next(err);
  }
}

// Admin: PUT theme + site image (validate, persist, reset supported via defaults)
async function updateSettings(req, res, next) {
  try {
    const body = req.body || {};
    const doc = await getSettingsDocument();

    if (body.primaryColor !== undefined) {
      if (typeof body.primaryColor !== 'string' || !isValidHexColor(body.primaryColor)) {
        return res.status(400).json({
          success: false,
          message: 'primaryColor must be a valid HEX color (e.g. #C6A76A).',
        });
      }
      doc.primaryColor = body.primaryColor;
    }

    if (body.secondaryColor !== undefined) {
      if (typeof body.secondaryColor !== 'string' || !isValidHexColor(body.secondaryColor)) {
        return res.status(400).json({
          success: false,
          message: 'secondaryColor must be a valid HEX color (e.g. #E2CD9F).',
        });
      }
      doc.secondaryColor = body.secondaryColor;
    }

    if (body.siteImage !== undefined) {
      if (body.siteImage === '' || body.siteImage === null) {
        doc.siteImage = '';
      } else {
        const raw = String(body.siteImage).trim();
        // Accept either an HTTP/HTTPS URL (e.g. a Drive link) or a base64
        // data-URL uploaded from the admin UI (kept entirely on the server,
        // never written to the client bundle).
        const isDataUrl =
          /^data:image\/(png|jpe?g|webp|svg\+xml);base64,/i.test(raw);
        if (isDataUrl) {
          if (raw.length > 3_000_000) {
            return res.status(400).json({
              success: false,
              message: 'siteImage data URL is too large (max 2MB file).',
            });
          }
          doc.siteImage = raw;
        } else {
          const url = normalizeHttpUrl(raw);
          if (!isValidHttpUrl(url)) {
            return res.status(400).json({
              success: false,
              message: 'siteImage must be a valid HTTP/HTTPS URL or an uploaded image.',
            });
          }
          doc.siteImage = url;
        }
      }
    }

    if (body.siteImageEnabled !== undefined) {
      doc.siteImageEnabled = Boolean(body.siteImageEnabled);
    }

    doc.updatedAt = new Date();
    await doc.save();

    res.json({
      success: true,
      message: 'Settings updated successfully.',
      settings: toPublicSettings(doc),
    });
  } catch (err) {
    next(err);
  }
}

// Admin: POST reset to defaults
async function resetSettings(_req, res, next) {
  try {
    const doc = await getSettingsDocument();
    doc.primaryColor = DEFAULTS.primaryColor;
    doc.secondaryColor = DEFAULTS.secondaryColor;
    doc.siteImage = DEFAULTS.siteImage;
    doc.siteImageEnabled = DEFAULTS.siteImageEnabled;
    doc.updatedAt = new Date();
    await doc.save();

    res.json({
      success: true,
      message: 'Settings reset to defaults.',
      settings: toPublicSettings(doc),
    });
  } catch (err) {
    next(err);
  }
}

// Public: GET settings (theme colors + optional brand image) for public pages
async function getPublicSettings(_req, res, next) {
  try {
    const doc = await getSettingsDocument();
    res.json({ success: true, settings: toPublicSettings(doc) });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAdminSettings,
  updateSettings,
  resetSettings,
  getPublicSettings,
};
