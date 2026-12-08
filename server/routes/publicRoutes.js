const express = require('express');
const {
  getPublicBusiness,
  trackPublicEvent,
  generatePublicReview,
} = require('../controllers/publicController');
const { aiGenerationLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/businesses/:slug', getPublicBusiness);
router.post('/businesses/:slug/events', trackPublicEvent);
router.post('/businesses/:slug/generate-review', aiGenerationLimiter, generatePublicReview);

module.exports = router;
