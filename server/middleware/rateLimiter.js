const rateLimit = require('express-rate-limit');

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again shortly.',
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please wait 15 minutes and try again.',
  },
});

// Stops rapid repeated clicking (for example 20 clicks in a few seconds).
// A normal customer never reaches this.
const aiBurstLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Your review is being prepared. Please wait a minute and try again.',
  },
});

// Longer window to protect the free AI quota.
// Several customers can share one wifi IP, so this is kept generous.
const aiGenerationLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'We are a little busy right now. Please wait a minute and try again.',
  },
});

module.exports = {
  apiLimiter,
  loginLimiter,
  aiBurstLimiter,
  aiGenerationLimiter,
};
