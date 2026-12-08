const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const env = require('../config/env');
const { COOKIE_NAME } = require('../middleware/auth');
const { getAiConfigurationStatus } = require('../utils/aiService');

function signToken(adminId) {
  return jwt.sign({ id: adminId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

async function login(req, res, next) {
  try {
    const { username, password } = req.body || {};

    if (!password || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Password is required.',
      });
    }

    const targetUsername = (username || env.initialAdminUsername).trim().toLowerCase();
    const admin = await Admin.findOne({ username: targetUsername });

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin credentials.',
      });
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin credentials.',
      });
    }

    admin.lastLoginAt = new Date();
    await admin.save();

    const token = signToken(admin._id.toString());
    res.cookie(COOKIE_NAME, token, getCookieOptions());

    return res.json({
      success: true,
      message: 'Logged in successfully.',
      admin: {
        id: admin._id,
        username: admin.username,
        lastLoginAt: admin.lastLoginAt,
      },
      aiStatus: getAiConfigurationStatus(),
    });
  } catch (err) {
    return next(err);
  }
}

function logout(_req, res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
  });
  return res.json({
    success: true,
    message: 'Logged out successfully.',
  });
}

function getMe(req, res) {
  return res.json({
    success: true,
    admin: {
      id: req.admin._id,
      username: req.admin.username,
      lastLoginAt: req.admin.lastLoginAt,
      createdAt: req.admin.createdAt,
    },
    aiStatus: getAiConfigurationStatus(),
  });
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required.',
      });
    }

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long.',
      });
    }

    const admin = await Admin.findById(req.admin._id);
    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Admin account not found.',
      });
    }

    const isValid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    const salt = await bcrypt.genSalt(12);
    admin.passwordHash = await bcrypt.hash(newPassword, salt);
    await admin.save();

    return res.json({
      success: true,
      message: 'Admin password updated successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  logout,
  getMe,
  changePassword,
};
