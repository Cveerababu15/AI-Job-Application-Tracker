# Guide: DeepSeek (OpenRouter) Resume Analysis Flow

This guide explains how **resume vs. job description** analysis works end-to-end in **JobTracker AI**, matching the actual codebase.

---

## 1) Backend: What happens when a user clicks “Compare resume to job”

### Route
- **Endpoint**: `POST /api/ai/analyze`
- **File**: `backend/routes/aiRoutes.js`
- **Middleware chain**:
  1. `requireDbReady` (`backend/server.js`) → ensures MongoDB is connected (awaits startup connect or returns `503`).
  2. `authMiddleware` (`backend/middleware/authMiddleware.js`) → verifies JWT Bearer token and validates `ObjectId`.
  3. `handleUpload` (`backend/routes/aiRoutes.js` + `backend/config/multer.js`) → parses `multipart/form-data` using `multer.memoryStorage()` (PDF only, max **8 MB**, zero disk files written).
  4. `aiController.analyzeResume` → extracts PDF text and runs the AI service.

### Controller (`backend/controllers/aiController.js`)
1. Trims and caps `jobDescription` (required, up to 20,000 chars input; 15,000 chars stored).
2. Extracts text from `req.file.buffer` via `pdf-parse` with `{ max: 15 }` (caps parsing at 15 pages to protect the Node event loop) or reads `req.body.resumeText`.
3. Calls `analyzeResume(resumeText, jobDescription)` from `backend/services/ai/index.js` (re-exported by `backend/services/aiService.js`).
4. Persists a `ResumeAnalysis` document scoped to `userId: req.user`.
5. Returns `{ success: true, message, analysis, data }`.

---

## 2) Backend: AI Service (OpenRouter + Single-Pass Heuristic Fallback)

**Files**: `backend/services/ai/index.js`, `backend/services/ai/openRouter.js`, `backend/services/ai/heuristic.js`, `backend/services/ai/config.js`

- **Single-pass baseline**: `analyzeResume` normalizes and slices inputs to `14,000` chars once, computes `heuristicCompare(resume, jd)` once, and passes that baseline to `callOpenRouter`.
- **Key resolution (`getApiKey`)**: Uses `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` if it starts with `sk-or-`.
- **When API key is present**:
  - **Endpoint**: `https://openrouter.ai/api/v1/chat/completions`
  - **Model**: `process.env.OPENROUTER_MODEL || "deepseek/deepseek-chat"`
  - **Timeout**: `35000` ms via `AbortController`
  - **Output cap**: `max_tokens: 1800` with `response_format: { type: "json_object" }`
  - Normalizes output against the `heuristic` baseline via `normalizeAnalysis`.
- **Fallback behavior**: If no API key is configured, the request times out, or OpenRouter returns an error/invalid JSON, the service returns the local `heuristicCompare` result (`analysisSource: "heuristic"` or `"heuristic-fallback"`) so the user still gets a complete report.

---

## 3) Frontend: How the UI calls the backend

- **Axios instance (`frontend/src/services/api.js`)**:
  - Attaches `Authorization: Bearer <token>` automatically.
  - Default timeout is `45000` ms; `ResumeUpload.jsx` overrides to `{ timeout: 65000 }` for `/ai/analyze` to allow PDF upload + LLM completion.
  - Redirects to `/login` on `401` while clearing `localStorage`.
- **Resume Upload page (`frontend/src/pages/ResumeUpload.jsx`)**:
  - Builds `FormData` with `resume` and `jobDescription`.
  - Renders animated ATS score ring, section bars, matched/missing keywords, strengths, key changes, and responsive copy buttons (accessible on both mobile and desktop).

---

## 4) Environment Variables

See `backend/.env.example` and `frontend/.env.example`:

```env
# Backend (backend/.env)
PORT=5000
NODE_ENV=development
MONGO_URL=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
BCRYPT_SALT_ROUNDS=10
CLIENT_URL=http://localhost:5173
OPENROUTER_API_KEY=your_openrouter_key
OPENROUTER_MODEL=deepseek/deepseek-chat
ENABLE_DEMO_LOGIN=true
DEMO_USER_EMAIL=demo@jobtracker.ai
```

```env
# Frontend (frontend/.env)
VITE_API_URL=http://localhost:5000/api
```

---

## 5) Quick Troubleshooting

- **401 Unauthorized**: Token missing or expired — log in again or click **One-Click Recruiter Demo**.
- **AI returns `Basic keyword report` banner**: `OPENROUTER_API_KEY` (or `sk-or-` `OPENAI_API_KEY`) is unset or the provider timed out after 35s; check your backend `.env` and restart.
- **PDF parsing error**: Ensure the PDF is text-selectable (not a scanned image) and under 8 MB / 15 pages.
- **First request feels slow on Render free tier**: The frontend automatically calls `GET /api/health` on landing/login/register to wake Render early and shows a cold-start message after 3.5 seconds.
