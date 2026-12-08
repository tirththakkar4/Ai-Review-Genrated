const express = require('express');
const {
  getPublicBusiness,
  trackPublicEvent,
  generatePublicReview,
} = require('../controllers/publicController');
const { aiGenerationLimiter, aiBurstLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/businesses/:slug', getPublicBusiness);
router.post('/businesses/:slug/events', trackPublicEvent);
router.post(
  '/businesses/:slug/generate-review',
  aiBurstLimiter,
  aiGenerationLimiter,
  generatePublicReview
);

module.exports = router;
