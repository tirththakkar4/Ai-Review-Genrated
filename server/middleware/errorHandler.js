const multer = require('multer');
const env = require('../config/env');

function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Logo file size must not exceed 2MB.',
      });
    }
    return res.status(400).json({
      success: false,
      message: err.message || 'File upload failed.',
    });
  }

  if (err?.name === 'ValidationError') {
    const firstMessage = Object.values(err.errors || {})[0]?.message || 'Validation failed.';
    return res.status(400).json({
      success: false,
      message: firstMessage,
    });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      success: false,
      message: `A record with this ${field} already exists.`,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier format.',
    });
  }

  const statusCode = err.statusCode || 500;
  const payload = {
    success: false,
    message: err.message || 'An unexpected server error occurred.',
  };

  if (err.code) {
    payload.code = err.code;
  }

  if (!env.isProd && statusCode >= 500 && err.code !== 'AI_NOT_CONFIGURED') {
    console.error(err);
  }

  return res.status(statusCode).json(payload);
}

module.exports = errorHandler;
