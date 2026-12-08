const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const stripTrailingSlash = (url) => (url ? url.replace(/\/+$/, '') : '');

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tt_ai_review_generator',
  publicAppUrl: stripTrailingSlash(process.env.PUBLIC_APP_URL || 'http://localhost:5173'),
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((u) => stripTrailingSlash(u.trim()))
    .filter(Boolean),
  jwtSecret: process.env.JWT_SECRET || 'tt-ai-dev-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  initialAdminUsername: (process.env.INITIAL_ADMIN_USERNAME || 'admin').trim().toLowerCase(),
  initialAdminPassword: process.env.INITIAL_ADMIN_PASSWORD || '9924413355',
  aiProvider: (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
  openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
};

module.exports = env;
