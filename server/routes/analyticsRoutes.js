const express = require('express');
const {
  getDashboardAnalytics,
  getBusinessAnalytics,
} = require('../controllers/analyticsController');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireAdmin);

router.get('/dashboard', getDashboardAnalytics);
router.get('/business/:id', getBusinessAnalytics);

module.exports = router;
