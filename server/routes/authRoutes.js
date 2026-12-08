const express = require('express');
const { login, logout, getMe, changePassword } = require('../controllers/authController');
const { requireAdmin } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.post('/login', loginLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAdmin, getMe);
router.post('/change-password', requireAdmin, changePassword);

module.exports = router;
