# JobTracker AI — Optimization & Architecture Changelog

This document records the complete 7-phase engineering optimization of **JobTracker AI**, preserving existing functionality and MongoDB data compatibility.

---

## Phase 1: Server Performance & Cold-Start Optimization
- **Startup Validation (`backend/config/env.js`)**: Validates `MONGO_URL`/`MONGODB_URI` and `JWT_SECRET` at boot (no hardcoded fallback secrets); parses `CLIENT_URL` allowlist.
- **MongoDB Pooling (`backend/config/db.js`)**: Configured `maxPoolSize: 10`, `minPoolSize: 1`, `serverSelectionTimeoutMS: 10000`, `connectTimeoutMS: 10000`, `socketTimeoutMS: 45000`, plus `getDbStatus()` and `closeDB()`.
- **Express Pipeline (`backend/server.js`)**:
  - Added `trust proxy`, `compression()` (gzip), `cors` with `maxAge: 86400` (24h preflight caching) and `CLIENT_URL` origin filtering, plus `1mb` JSON/urlencoded limits.
  - Added `GET /api/health` (liveness, `Cache-Control: no-store`, no DB hit) and `GET /api/ready` (readiness, runs `db.admin().ping()`).
  - Added `requireDbReady` guard on `/api/auth`, `/api/jobs`, `/api/ai`, `/api/stats` to await startup DB connection or fail fast with `503`.
  - Added JSON 404 handler, central Express 5 error handler, and `SIGTERM`/`SIGINT` graceful shutdown with `server.closeIdleConnections()`.

## Phase 2: MongoDB Performance & Query Optimization
- **Compound Indexes**:
  - `backend/models/JobApplication.js`: Added `{ userId: 1, createdAt: -1 }` and `{ userId: 1, status: 1 }`.
  - `backend/models/ResumeAnalysis.js`: Added `{ userId: 1, atsScore: -1, createdAt: -1 }`.
  - `backend/models/User.js`: Removed redundant `index: true` on `email` (`unique: true` already indexes `email`).
- **Query & Aggregation Efficiency**:
  - `jobController.getJobs`: Added `.select("-__v").sort({ createdAt: -1 }).lean()`, optional `?status=` filter, and opt-in `?page=&limit=` pagination (with `X-Total-Count` header) while preserving the default JSON array contract.
  - `jobController.getDashboardStats`: Replaced full-document `.find()` + JS filtering with MongoDB `$group` aggregation.
  - `statsController.getTimelineStats`: Added index-friendly `$match` date filter before `$addFields`.
  - `statsController.getMatchScoreStats` & `getSummaryStats`: Parallelized independent `JobApplication` and `ResumeAnalysis` aggregations via `Promise.all` and merged redundant `JobApplication` `$group` pipelines.

## Phase 3: Authentication & Backend Security
- `authController.register`: Added email format & minimum 6-char password validation, consistent email normalization, removed redundant `User.exists()` round-trip by handling Mongo `11000` duplicate key errors.
- `authController.login`: Used `.select("_id name email password isDemo").lean()` to avoid Mongoose document hydration and never expose password hashes.
- `authMiddleware`: Validated `decoded.userId` with `mongoose.Types.ObjectId.isValid` before setting `req.user`.
- `jobController`: Prevented **IDOR** by scoping `updateJob` and `deleteJob` with `{ _id: req.params.id, userId: req.user }`; added `ObjectId.isValid` checks, explicit field allowlists (blocking mass assignment), `runValidators: true`, `http:`/`https:` `jobLink` validation (preventing `javascript:` XSS URLs), and production-safe error responses (no internal `error.message` on `500`).

## Phase 4: AI & PDF Processing Optimization
- `backend/services/ai/index.js` & `openRouter.js`: Eliminated duplicate `heuristicCompare()` execution by computing the baseline once and passing it to `callOpenRouter`; reduced OpenRouter timeout from `55000` ms to `35000` ms; added `max_tokens: 1800`.
- `backend/controllers/aiController.js`: Added `{ max: 15 }` page cap to `pdfParse`, input length caps (`20,000` chars input / `15,000` stored), and production-safe `500` error handling.
- Removed unused `openai` dependency from `backend/package.json`.

## Phase 5: Frontend Performance & UX
- `frontend/src/services/api.js`: Added `timeout: 45000`, `warmUpServer()` (`GET /health` pre-warm ping), and `getApiErrorMessage()` for timeout/cold-start messages.
- `Home.jsx`, `Login.jsx`, `Register.jsx`: Trigger `warmUpServer()` on mount and show a cold-start notice after `3.5s` of loading.
- `Dashboard.jsx` & `DashboardCharts.jsx`: Eliminated duplicate summary fetch (`/api/jobs/dashboard` + `/api/stats/summary`) by loading the 4 `/api/stats/*` endpoints once in `Dashboard.jsx` and passing state to `DashboardCharts` (preserving standalone fallback props).
- `Jobs.jsx`: Validated `http(s)://` links via `isSafeHttpUrl`, rendered job `notes`, and suppressed duplicate `401` toasts during redirect.
- `ResumeUpload.jsx`: Set `{ timeout: 65000 }` on `/ai/analyze` and made bullet Copy buttons accessible on touch/mobile (`opacity-100 sm:opacity-0 sm:group-hover:opacity-100`).
- `Navbar.jsx`: Memoized `user` `JSON.parse` keyed on `token`/`rawUser` and added a `Demo` badge when `user.isDemo` is true.
- Removed unused `frontend/src/App.css` boilerplate and added `frontend/.env.example`.

## Phase 6: Recruiter Demo Experience
- `backend/utils/seedDemoData.js`: Implemented idempotent `ensureDemoUserAndData()` with concurrency promise lock, creating/using `demo@jobtracker.ai` (`isDemo: true`, hashed random/env password) and seeding 10 realistic job applications across all 4 statuses (staggered across 10 weeks) + 3 `ResumeAnalysis` records only when the demo user's counts are `0`.
- `backend/controllers/authController.js` & `routes/authRoutes.js`: Added `POST /api/auth/demo` (`ENABLE_DEMO_LOGIN` toggleable).
- `frontend/src/services/auth.js`, `Login.jsx`, `Home.jsx`: Added `demoLogin()` and one-click **Try Live Demo** / **One-Click Recruiter Demo** buttons.

## Phase 7: Automated Testing & Postman Verification

### Automated Verification Commands
```bash
# Backend tests (11/11 passing)
cd backend
npm test

# Frontend lint & build
cd ../frontend
npm run lint
npm run build
```

### Postman Manual Verification Guide
1. **Liveness**: `GET http://localhost:5000/api/health` → `200 { status: "ok", ... }` (`Cache-Control: no-store`).
2. **Readiness**: `GET http://localhost:5000/api/ready` → `200 { status: "ready", db: "connected" }` (`503` if DB is down).
3. **Demo Login**: `POST http://localhost:5000/api/auth/demo` (no body needed) → `200 { message, token, user: { id, name, email, isDemo: true } }`.
4. **Register**: `POST http://localhost:5000/api/auth/register` JSON `{ "name": "Test User", "email": "test@example.com", "password": "password123" }` → `201 { token, user }`.
5. **Login**: `POST http://localhost:5000/api/auth/login` JSON `{ "email": "test@example.com", "password": "password123" }` → `200 { token, user }`.
6. **Jobs CRUD + Ownership**:
   - `GET http://localhost:5000/api/jobs/all?page=1&limit=5` with Header `Authorization: Bearer <token>` → `200` array + `X-Total-Count` header.
   - `POST http://localhost:5000/api/jobs/add` with `Authorization: Bearer <token>` and JSON `{ "companyName": "Acme", "role": "SWE", "jobLink": "https://acme.com" }` → `201` (using `javascript:alert(1)` returns `400`).
   - `PUT http://localhost:5000/api/jobs/update/<id>` with another user's token → `404` (IDOR blocked).
7. **Stats & Dashboard**: `GET /api/jobs/dashboard`, `GET /api/stats/summary`, `GET /api/stats/status`, `GET /api/stats/timeline?range=12w`, `GET /api/stats/match-scores` with `Authorization: Bearer <token>` → `200`.
8. **AI Resume Analysis**: `POST http://localhost:5000/api/ai/analyze` (`form-data`: `resume` PDF file + `jobDescription` text) with `Authorization: Bearer <token>` → `200 { success: true, analysis, data }`.
