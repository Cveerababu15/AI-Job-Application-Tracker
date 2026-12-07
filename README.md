# AI-Powered Job Application Tracker (JobTracker AI)

![JobTracker AI Dashboard](frontend/src/Job%20Application.png)

## 📌 Project Overview
JobTracker AI is a production-hardened, full-stack MERN application designed to help job seekers organize their job search, visualize pipeline analytics, and run AI-powered ATS resume vs. job description analyses. Built with React 19, Express 5, MongoDB Atlas, and OpenRouter (with deterministic heuristic fallback), it includes one-click recruiter demo access, cold-start pre-warming, and automated backend testing.

## 🚀 Key Features
- **One-Click Recruiter Demo Login:** Instant access to a pre-seeded isolated demo account (`demo@jobtracker.ai`) with realistic applications and ATS scores via `POST /api/auth/demo`.
- **Job Pipeline Management:** Add, filter, search, update, and delete job applications across stages (`Applied`, `Interviewing`, `Offered`, `Rejected`) with ownership enforcement and optional pagination.
- **Dashboard & Pipeline Analytics:** Recharts visualizations for status distribution, 12-week application timeline, top ATS match scores, and summary KPIs powered by MongoDB aggregation pipelines.
- **AI-Driven Resume Analysis:** Upload a PDF resume (parsed in memory via `pdf-parse` up to 15 pages / 8 MB) and compare it against a job description using OpenRouter (`deepseek/deepseek-chat`) with automatic local heuristic fallback.
- **Production Reliability & Performance:** Liveness (`/api/health`) and readiness (`/api/ready`) probes, gzip `compression`, 24h CORS preflight caching, MongoDB compound indexes, `.lean()` queries, graceful `SIGTERM` shutdown, and frontend cold-start feedback.
- **Dark/Light Mode UI:** Responsive glassmorphic Tailwind CSS v4 interface with persistent theme switching.

## 🛠️ Tech Stack
- **Frontend:** React 19, Vite 8, Tailwind CSS v4, React Router DOM 7, Axios, Recharts, React Toastify
- **Backend:** Node.js, Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcrypt`, `compression`, `cors`
- **Database:** MongoDB / MongoDB Atlas
- **AI & PDF:** `multer` (memory storage), `pdf-parse`, OpenRouter API + local heuristic engine

## ⚙️ Installation & Setup

### Prerequisites
- Node.js (v18+, tested on v22)
- MongoDB (Local or MongoDB Atlas)

### 1. Clone the repository
```bash
git clone https://github.com/Cveerababu15/AI-Job-Application-Tracker.git
cd AI-Job-Application-Tracker
```

### 2. Backend Setup
```bash
cd backend
npm install
```
Copy `backend/.env.example` to `backend/.env` and configure your values:
```env
PORT=5000
NODE_ENV=development
MONGO_URL=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
BCRYPT_SALT_ROUNDS=10
CLIENT_URL=http://localhost:5173
OPENROUTER_API_KEY=
OPENROUTER_MODEL=deepseek/deepseek-chat
ENABLE_DEMO_LOGIN=true
DEMO_USER_EMAIL=demo@jobtracker.ai
```
Start the backend server:
```bash
npm run dev
```

### 3. Frontend Setup
```bash
cd ../frontend
npm install
```
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_URL=http://localhost:5000/api
```
Start the frontend dev server:
```bash
npm run dev
```

## 🧪 Testing & Verification
```bash
# Backend automated test suite (node:test)
cd backend
npm test

# Frontend lint & production build
cd ../frontend
npm run lint
npm run build
```

## 📚 Additional Documentation
- [docs/OPTIMIZATION_LOG.md](docs/OPTIMIZATION_LOG.md) — Phase-by-phase optimization changelog, API & Postman verification guide
- [docs/GUIDE.md](docs/GUIDE.md) — Resume AI & OpenRouter analysis flow
- [docs/ARCHITECTURE_COMPLETE.md](docs/ARCHITECTURE_COMPLETE.md) — Complete MERN architecture & API reference
- [docs/INTERVIEW_DEFENSE_PLAN.md](docs/INTERVIEW_DEFENSE_PLAN.md) — Architecture walkthrough & interview Q&A

## 📝 License
This project is open-source and available under the [MIT License](LICENSE).
