# TT AI Review Generator
**Smart Reviews. Better Connections.**

A production-ready multi-business SaaS platform enabling one Super Administrator to manage dozens or hundreds of businesses from a unified dark-luxury dashboard—generating unique public review URLs, print-ready QR codes, AI-powered review drafts in English, Hindi, and Gujarati, and real-time conversion analytics.

---

## Project Structure

```text
tt-ai-review-generator/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── admin/           # AdminLayout, BusinessFormModal, QrModal, BusinessAnalyticsModal
│   │   ├── components/      # AuthContext, ToastContext, ProtectedRoute, LogoAvatar, ConfirmModal
│   │   ├── pages/
│   │   │   ├── admin/       # LoginPage, DashboardPage, BusinessesPage, AnalyticsPage, SettingsPage
│   │   │   └── public/      # ReviewPage, NotFoundPage
│   │   ├── services/        # Axios API services
│   │   ├── styles/          # index.css, admin.css, public.css
│   │   └── utils/           # clipboard, url, formatters
└── server/                  # Node.js + Express + Mongoose backend
    ├── config/              # env.js, db.js
    ├── controllers/         # authController, businessController, analyticsController, publicController
    ├── middleware/          # auth, rateLimiter, sanitize, upload, errorHandler
    ├── models/              # Admin, Business, ReviewGeneration, Analytics
    ├── routes/              # authRoutes, businessRoutes, analyticsRoutes, publicRoutes
    ├── uploads/             # Uploaded business logos
    └── utils/               # aiService, qrService, seedAdmin, slugify, validators
```

---

## Prerequisites

- **Node.js** 18+ (tested on Node.js 24)
- **MongoDB** (local MongoDB Community Server or MongoDB Atlas URI)
- **AI API Key** (Google Gemini `GEMINI_API_KEY` or OpenAI `OPENAI_API_KEY`)

---

## Setup & Installation

### 1. Install Dependencies

From the project root:

```bash
npm --prefix server install
npm --prefix client install
```

*(On Windows PowerShell if `npm` script execution is restricted, use `npm.cmd`.)*

### 2. Configure Backend Environment (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure your values:

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/tt_ai_review_generator
PUBLIC_APP_URL=http://localhost:5173
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace-with-a-strong-64-char-random-secret-key
JWT_EXPIRES_IN=7d
INITIAL_ADMIN_USERNAME=admin
INITIAL_ADMIN_PASSWORD=9924413355

# AI Provider (gemini or openai)
AI_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key-here
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional OpenAI configuration (if AI_PROVIDER=openai)
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
```

> **Note on AI Review Generation:** Real AI generation requires either `GEMINI_API_KEY` (with `AI_PROVIDER=gemini`) or `OPENAI_API_KEY` (with `AI_PROVIDER=openai`) in `server/.env`. If no key is provided, the public review page gracefully notifies the user that the AI service is unconfigured rather than returning fake/hardcoded text.

### 3. Configure Frontend Environment (Optional)

In local development, Vite proxies `/api` and `/uploads` to `http://localhost:5000`.
For separate-domain production deployments, copy `client/.env.example` to `client/.env` and set `VITE_API_BASE_URL`.

---

## Running Locally

Start the backend API server (Terminal 1):

```bash
npm --prefix server run dev
```

Start the React frontend (Terminal 2):

```bash
npm --prefix client run dev
```

- **Admin Portal:** `http://localhost:5173/admin/login`
  - Initial Username: `admin` (configured via `INITIAL_ADMIN_USERNAME` in `server/.env`)
  - Initial Password: configured via `INITIAL_ADMIN_PASSWORD` in `server/.env` (seeded hashed in MongoDB on first boot; change anytime under **Security & Settings**).
- **Public Business Review Page:** `http://localhost:5173/review/<business-slug>`

---

## Production Build

Build the frontend bundle and run the Express server in production mode (`NODE_ENV=production`):

```bash
npm --prefix client run build
NODE_ENV=production npm --prefix server start
```

Express automatically serves `client/dist` when `NODE_ENV=production`.

### Deploying on Render

Create a Web Service with the repository root as the root directory. Use these commands:

```text
Build Command: npm install && npm run build
Start Command: npm start
```

The root `postinstall` script installs the server and client dependencies, and the root `build` script builds the client. Configure `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, and `PUBLIC_APP_URL` in the Render environment settings. `MONGODB_URI` must point to an externally hosted MongoDB instance, such as MongoDB Atlas; `localhost` is not available inside the Render service. Set the client and public URLs to the deployed service URL, and allow connections from Render in your database provider's network settings.
