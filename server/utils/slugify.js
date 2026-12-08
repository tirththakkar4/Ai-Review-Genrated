const crypto = require('crypto');
const Business = require('../models/Business');

function toSlug(input) {
  const base = String(input || '')
    .toLowerCase()
    .trim()
    .replace(/['’"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'business';
}

async function generateUniqueSlug(businessName, excludeId = null) {
  const baseSlug = toSlug(businessName);
  let candidate = baseSlug;
  let counter = 2;

  while (true) {
    const query = { slug: candidate };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const exists = await Business.exists(query);
    if (!exists) {
      return candidate;
    }
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

async function generateUniqueBusinessId() {
  for (let i = 0; i < 10; i += 1) {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    const businessId = `BIZ-${code}`;
    const exists = await Business.exists({ businessId });
    if (!exists) {
      return businessId;
    }
  }
  return `BIZ-${Date.now().toString(36).toUpperCase()}`;
}

module.exports = {
  toSlug,
  generateUniqueSlug,
  generateUniqueBusinessId,
};
