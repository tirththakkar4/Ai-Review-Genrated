const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const logoUploadDir = path.join(__dirname, '..', 'uploads', 'logos');
fs.mkdirSync(logoUploadDir, { recursive: true });

const ALLOWED_MIME_TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, logoUploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TYPES[file.mimetype] || '.png';
    const randomName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, randomName);
  },
});

const fileFilter = (_req, file, cb) => {
  if (!ALLOWED_MIME_TYPES[file.mimetype]) {
    const error = new Error('Only PNG, JPG, and WEBP logo images are allowed.');
    error.statusCode = 400;
    return cb(error, false);
  }
  return cb(null, true);
};

const uploadLogo = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB
  },
});

module.exports = {
  uploadLogo,
  logoUploadDir,
};
