const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const {
  getAdminSettings,
  updateSettings,
  resetSettings,
} = require('../controllers/settingsController');

const router = express.Router();

// Admin-scoped settings (theme colors, site image)
router.get('/', requireAdmin, getAdminSettings);
router.put('/', requireAdmin, updateSettings);
router.post('/reset', requireAdmin, resetSettings);

module.exports = router;
