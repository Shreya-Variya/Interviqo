# Interviqo — Real-Time AI Interview & Recruitment Platform

**Interviqo** is a full-stack, multi-tenant SaaS hiring and live technical interview platform built with the MERN stack, **WebRTC**, **Socket.IO**, **Judge0**, and **Google Gemini AI**. It unifies the entire recruitment lifecycle—from company onboarding and job publishing to AI-powered resume screening, live video/coding interviews, and automated candidate scoring—into a single platform.

---

## Live Deployment

- **Frontend (Netlify):** https://interviqo.netlify.app
- **Backend API (Render):** https://interviqo.onrender.com

---

## Key Features & Hiring Workflow

### 1. Multi-Tenant Platform & Role-Based Access Control (RBAC)

Supports **5 distinct user roles** with strict company-level data isolation (`companyId` derived from authenticated database records):

- **Super Admin:** Platform-wide company onboarding, status control (`ACTIVE`, `SUSPENDED`, `PENDING`, `INACTIVE`), subscription management, and platform analytics.
- **Company Admin:** Invited via secure email setup links; manages recruiters, interviewers, company jobs, candidates, interviews, and subscription status.
- **Recruiter:** Creates and publishes jobs, reviews candidate applications, runs AI screening/scoring tools, schedules interviews, and manages hiring stages.
- **Interviewer:** Configures availability slots, conducts live online interviews, collaborates in the coding workspace, and submits structured evaluations.
- **Candidate:** Browses open jobs, uploads resumes (`PDF`/`DOC`/`DOCX`), tracks application status, joins online interview rooms, and interacts with the AI assistant.

### 2. Real-Time Online Interview Room

- **WebRTC Peer-to-Peer Video & Audio:** Direct browser-to-browser video, microphone, and screen sharing (`RTCPeerConnection` with STUN/TURN support).
- **Socket.IO Waiting Room & Live Chat:** Candidates enter a waiting queue until admitted by a host, with real-time participant status and persistent in-room chat.
- **Collaborative Coding Workspace:** Embedded **Monaco Editor** (`@monaco-editor/react`) with live code, language, and cursor synchronization across participants.
- **Sandboxed Code Execution:** Executes `JavaScript`, `Python`, `Java`, and `C++` submissions safely via the isolated **Judge0** sandbox with strict CPU time and memory limits—never on the application host.
- **Consent-Based Session Recording:** Explicit participant consent workflow (`GIVEN`, `DECLINED`, `REVOKED`), `MediaRecorder` capture, secure storage, and byte-range streaming playback restricted from candidates.

### 3. Google Gemini AI Integration (`@google/genai`)

Backed by a custom `ConcurrencyQueue`, exponential retry backoff, model fallback, and strict JSON parsing/normalization:

1. **AI Resume Analyzer:** Parses PDF/DOCX resumes (`pdf-parse`, `mammoth`) and extracts structured skills, work history, education, gaps, and interview focus areas.
2. **AI Resume Score & Skill Match:** Scores candidate-job fit out of 100 with matched/missing skill breakdowns.
3. **AI Interview Question Generator:** Generates tailored technical and behavioral questions with difficulty and category controls.
4. **AI Coding Evaluation:** Reviews submitted code quality, correctness, time/space complexity, and test execution results.
5. **AI Interview Summary:** Synthesizes interview notes, feedback, and coding evaluation into a concise hiring brief.
6. **AI Candidate Scoring:** Computes a composite candidate score and final hiring recommendation across resume, coding, and interview signals.
7. **Context-Aware AI Chatbot:** Answers role-specific user questions grounded in authorized, live database context.

### 4. Automation, Notifications & Analytics

- **24-Hour Reminder Scheduler:** Background job automatically sends email (`nodemailer`) and in-app notifications for upcoming `SCHEDULED` interviews.
- **Live Socket.IO Dashboards:** Real-time KPI cards, recruitment funnels, and activity feeds powered by MongoDB aggregation pipelines.

---

## Tech Stack

| Layer                     | Technologies                                                                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**              | React 19, Vite 8, React Router v7, Axios, Bootstrap 5, Bootstrap Icons, Monaco Editor (`@monaco-editor/react`), Socket.IO Client                                                    |
| **Backend**               | Node.js, Express 5, Mongoose 9 (MongoDB), Socket.IO 4, Zod 4, Multer, Nodemailer                                                                                                    |
| **Security**              | JWT Access Tokens + `httpOnly` Refresh Token Rotation (SHA-256), `bcryptjs` (12 salt rounds), `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize`, Multi-Tenant Guards |
| **AI & Document Parsing** | `@google/genai` (Google Gemini), `pdf-parse`, `mammoth`                                                                                                                             |
| **Real-Time & Execution** | WebRTC (`RTCPeerConnection`), Socket.IO, Judge0 CE Sandbox                                                                                                                          |
| **Hosting**               | Render (Backend), Netlify (Frontend), MongoDB Atlas (Database)                                                                                                                      |

---

## Project Structure

```text
Project_2/
├── backend/
│   ├── scripts/                 # Category seeders, index sync, and module verification scripts
│   └── src/
│       ├── config/              # MongoDB connection and centralized env configuration
│       ├── controllers/         # Express route handlers
│       ├── middleware/          # JWT auth, RBAC authorize, requireCompany, Multer uploads, error handler
│       ├── models/              # Mongoose schemas (User, Company, Subscription, Job, Application, Interview, AI models, etc.)
│       ├── routes/              # Modular Express REST API routes
│       ├── services/            # Business logic, AI pipeline, Judge0 runner, analytics, scheduler, email
│       ├── socket/              # Socket.IO server, waiting room, WebRTC signaling, live coding sync
│       ├── utils/               # Token helpers, password hashing, tenant security utilities, question bank
│       ├── validators/          # Zod request validation schemas
│       └── server.js            # Application entry point
└── frontend/
    ├── public/                  # Static assets and SPA routing rules (_redirects)
    └── src/
        ├── assets/              # Branding assets
        ├── components/          # Role dashboards, AI modals, evaluation/recording UI, chatbot, layout
        ├── constants/           # Shared constants
        ├── context/             # AuthContext, ThemeContext, ToastContext
        ├── hooks/               # useAuth, useDashboardSocket, useTheme, useToast, usePageTitle
        ├── pages/               # Portal pages for Guest, Super Admin, Company Admin, Recruiter, Interviewer, Candidate
        ├── routes/              # AppRoutes, ProtectedRoute, RoleRoute
        ├── services/            # Axios client (with silent token refresh) and API service modules
        ├── styles/              # Global theme styles
        └── utils/               # Auth storage and notification URL helpers
```

---

## Local Setup & Installation

### Prerequisites

- **Node.js** (v18+ recommended)
- **MongoDB** (Local instance or MongoDB Atlas URI)
- **Google Gemini API Key** (for AI features)

### 1. Clone the Repository

```bash
git clone <your-repository-url>
cd Project_2
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create `backend/.env` based on `backend/.env.example`:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=your_mongodb_connection_string

JWT_ACCESS_SECRET=your_64_byte_hex_access_secret
JWT_REFRESH_SECRET=your_64_byte_hex_refresh_secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

CORS_ORIGIN=http://localhost:5173

# AI Configuration
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional SMTP Email Configuration
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=noreply@interviqo.com
```

Start the backend server:

```bash
npm run dev
```

The API and Socket.IO server will start on `http://localhost:5000`. Verify via `GET /api/health`.

### 3. Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
```

Create `frontend/.env` based on `frontend/.env.example`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

Start the frontend development server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Security Architecture Highlights

- **Cross-Tenant Isolation:** Every tenant-scoped database query enforces `companyId` from the verified database user, and unauthorized cross-company lookups return `404` to prevent resource enumeration.
- **Mass-Assignment Protection:** Zod `.strip()` and `stripProtectedFields()` remove sensitive keys (`role`, `companyId`, `status`, `subscriptionId`, `_id`) from update requests.
- **Token Security:** Short-lived JWT access tokens (`15m`) paired with rotating `httpOnly` refresh tokens stored as SHA-256 hashes in MongoDB.
- **NoSQL Injection & Abuse Protection:** In-place query/body sanitization via `express-mongo-sanitize`, HTTP header hardening via `helmet`, and tiered rate limiting (`authLimiter`, `apiLimiter`, `adminLimiter`).
