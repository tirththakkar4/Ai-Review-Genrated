function isValidHttpUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeHttpUrl(value) {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return isValidHttpUrl(trimmed) ? trimmed : '';
  }
  const withProto = `https://${trimmed}`;
  return isValidHttpUrl(withProto) ? withProto : '';
}

function isValidHexColor(value) {
  if (!value || typeof value !== 'string') return false;
  return /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(value.trim());
}

function sanitizePhoneDigits(phone) {
  if (!phone || typeof phone !== 'string') return '';
  return phone.replace(/[^\d]/g, '');
}

function resolveWhatsAppUrl(whatsappUrl, whatsappNumber) {
  const cleanedUrl = normalizeHttpUrl(whatsappUrl);
  if (cleanedUrl) return cleanedUrl;
  const digits = sanitizePhoneDigits(whatsappNumber);
  if (digits.length >= 7) {
    return `https://wa.me/${digits}`;
  }
  return '';
}

function resolveInstagramUrl(instagramUrl, instagramUsername) {
  const cleanedUrl = normalizeHttpUrl(instagramUrl);
  if (cleanedUrl) return cleanedUrl;
  if (!instagramUsername || typeof instagramUsername !== 'string') return '';
  const handle = instagramUsername.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
  if (!handle) return '';
  return `https://instagram.com/${handle}`;
}

function cleanText(value, maxLength = 500) {
  if (value === undefined || value === null) return '';
  return String(value).trim().slice(0, maxLength);
}

module.exports = {
  isValidHttpUrl,
  normalizeHttpUrl,
  isValidHexColor,
  sanitizePhoneDigits,
  resolveWhatsAppUrl,
  resolveInstagramUrl,
  cleanText,
};
