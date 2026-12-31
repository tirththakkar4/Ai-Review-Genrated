const mongoose = require('mongoose');

// Additive, single-document "settings" collection.
// Holds site-wide theming (Primary + Secondary colors) and optional brand image.
// A new collection — no existing data is read, written, or reshaped by this model.
const siteSettingsSchema = new mongoose.Schema(
  {
    // Key that identifies the single settings document.
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'site',
      index: true,
    },
    // Theme colors. Defaults mirror the long-standing hard-coded gold so a fresh
    // install keeps looking identical to the current production app.
    primaryColor: {
      type: String,
      default: '#C6A76A',
      validate: [
        (v) =>
          typeof v === 'string' && /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(v),
        'primaryColor must be a valid hex color (e.g. #C6A76A).',
      ],
    },
    secondaryColor: {
      type: String,
      default: '#E2CD9F',
      validate: [
        (v) =>
          typeof v === 'string' && /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(v),
        'secondaryColor must be a valid hex color (e.g. #E2CD9F).',
      ],
    },
    // Optional site-wide brand image (data-URL or external URL).
    // Stored as a base64 data URL for locally uploaded images (up to 2 MB,
    // ~2.7 MB in base64). When empty, the app falls back to per-business logos.
    siteImage: {
      type: String,
      trim: true,
      default: '',
      maxlength: 3_500_000,
    },
    // Flag to disable the site image (keeps the stored value for history).
    siteImageEnabled: {
      type: Boolean,
      default: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'SiteSettings',
    timestamps: true,
  }
);

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
