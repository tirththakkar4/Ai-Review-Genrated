const jwt = require('jsonwebtoken');
const env = require('../config/env');
const Admin = require('../models/Admin');

const COOKIE_NAME = 'tt_admin_token';

async function requireAdmin(req, res, next) {
  try {
    let token = req.cookies?.[COOKIE_NAME];

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in.',
      });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const admin = await Admin.findById(decoded.id).select('_id username lastLoginAt createdAt');

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Session invalid or expired. Please log in again.',
      });
    }

    req.admin = admin;
    return next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Session invalid or expired. Please log in again.',
    });
  }
}

module.exports = {
  requireAdmin,
  COOKIE_NAME,
};
