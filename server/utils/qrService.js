const QRCode = require('qrcode');
const env = require('../config/env');

function buildPublicReviewUrl(slug, { withQrSource = false } = {}) {
  const base = `${env.publicAppUrl}/review/${encodeURIComponent(slug)}`;
  return withQrSource ? `${base}?source=qr` : base;
}

async function generateQrDataUrl(slug, options = {}) {
  const targetUrl = buildPublicReviewUrl(slug, { withQrSource: true });
  const width = options.width || 512;

  return QRCode.toDataURL(targetUrl, {
    width,
    margin: 3,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#101114',
      light: '#FFFFFF',
    },
  });
}

async function generateQrPngBuffer(slug, options = {}) {
  const targetUrl = buildPublicReviewUrl(slug, { withQrSource: true });
  const width = options.width || 1024;

  return QRCode.toBuffer(targetUrl, {
    type: 'png',
    width,
    margin: 4,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#101114',
      light: '#FFFFFF',
    },
  });
}

module.exports = {
  buildPublicReviewUrl,
  generateQrDataUrl,
  generateQrPngBuffer,
};
