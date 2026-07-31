# Today's Mission

A cross-platform productivity command centre — Kanban board, focus timer, streak tracking and analytics — running seamlessly on Desktop (Windows), Web, Phone (PWA), Chrome Extension and Floating Widget.

---

## Features

| Surface | Technology | Storage |
|---|---|---|
| Desktop app | Tauri 2 + React | SQLite (local, offline-first) |
| Web / PWA | React + Vite | Cloud API (PostgreSQL) |
| Phone (Android/iOS) | PWA (same codebase) | Cloud API + offline cache |
| Chrome Extension | New Tab override | Local API / chrome.storage |
| Floating Widget | Tauri undecorated window | Shared SQLite |

**Core features:**
- Kanban board with drag-and-drop (touch-friendly via @dnd-kit)
- Focus timer (Pomodoro-style with session tracking)
- Top priorities dashboard
- Analytics — 14-day history, streak, completion rate, focus minutes
- Task timeline, daily quotes, progress ring
- Cloud sync between desktop and web clients (every 30s, last-modified-wins)
- Google OAuth, GitHub OAuth, email/password auth (web mode only)
- Offline support via Workbox service worker
- System tray, auto-start, always-on-top widget
- Chrome Extension bridge via local HTTP (port 3947)

---

## Quick Start

### Desktop app (development)

```bash
cd today-mission
npm install --legacy-peer-deps
npm run tauri:dev
```

### Web app (local, no server)

```bash
cd today-mission
npm run dev
# http://localhost:1420  (uses localStorage for data)
```

### Web app + cloud API

```bash
# Terminal 1: start API + DB
cd cloud-api && cp .env.example .env
# Edit .env with your values, then:
docker compose up -d

# Terminal 2: start frontend
cd today-mission
VITE_API_URL=http://localhost:3948 npm run dev
```

### One-line local setup

```bash
chmod +x scripts/setup-local.sh && ./scripts/setup-local.sh
```

---

## Project Structure

```
.
├── today-mission/            # React + Tauri (frontend + desktop)
│   ├── src/
│   │   ├── components/       # UI components
│   │   ├── contexts/         # AuthContext
│   │   ├── hooks/            # useTasks, useTimer
│   │   ├── pages/            # Dashboard, LoginPage, OAuthCallbackPage
│   │   ├── services/         # database.ts, auth.ts, notifications.ts
│   │   ├── stores/           # Zustand stores (task, timer, settings)
│   │   ├── types/            # Shared TypeScript types
│   │   └── utils/            # cn, dateUtils, quotes
│   ├── src-tauri/            # Rust Tauri backend
│   │   └── src/
│   │       ├── main.rs       # Tray, window management, startup
│   │       ├── commands.rs   # Tauri IPC handlers
│   │       ├── database.rs   # SQLite CRUD (WAL mode)
│   │       ├── sync.rs       # Background cloud sync
│   │       └── api_server.rs # Local HTTP bridge for extension
│   ├── extension/            # Chrome Extension (new tab)
│   ├── public/               # Static assets + PWA icons
│   └── vercel.json           # Vercel deployment config
├── cloud-api/                # Rust Axum REST API
│   ├── src/
│   │   ├── main.rs           # Server entry + CORS
│   │   ├── config.rs         # Environment config with validation
│   │   ├── auth.rs           # JWT, Argon2, OAuth, sessions
│   │   ├── models.rs         # Shared data types
│   │   └── routes/           # tasks, subtasks, analytics, sync
│   ├── migrations/           # 001_init.sql, 002_auth.sql
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── railway.toml
└── scripts/                  # deploy-web.sh, deploy-api.sh, setup-local.sh
```

---

## Environment Variables

### Frontend (`today-mission/.env`)

| Variable | Description | Required |
|---|---|---|
| `VITE_API_URL` | Cloud API base URL. Enables web auth when set. | Web only |
| `VITE_API_KEY` | API key to bypass auth in dev (uses X-API-Key). | Optional |

### Desktop sync (system environment or `.env.local` in src-tauri)

| Variable | Description |
|---|---|
| `TODAYSMISSION_API_URL` | Cloud API URL for background sync |
| `TODAYSMISSION_API_KEY` | API key for desktop sync |

### Cloud API (`cloud-api/.env`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `API_KEY` | Yes | Desktop sync secret (X-API-Key) |
| `JWT_SECRET` | Yes | JWT signing secret (min 32 chars) |
| `APP_URL` | Yes | Frontend public URL (CORS + OAuth redirects) |
| `API_KEY_USER_ID` | No | User ID for API key auth (default: `default`) |
| `GOOGLE_CLIENT_ID` | OAuth | Google client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth | Google client secret |
| `GITHUB_CLIENT_ID` | OAuth | GitHub client ID |
| `GITHUB_CLIENT_SECRET` | OAuth | GitHub client secret |
| `PORT` | No | API port (default: `3948`) |

---

## Authentication

Auth is **only active in web mode** (`VITE_API_URL` set, not running in Tauri). The desktop app always uses local SQLite with no login required.

### Token lifecycle
- **Access token** — HS256 JWT, 1-hour expiry, stored in `localStorage`
- **Refresh token** — 64-char opaque, 30-day expiry, rotated on every use
- **Auto-refresh** — `database.ts` catches 401, silently refreshes, retries request

### Desktop sync
Set `TODAYSMISSION_API_URL` + `TODAYSMISSION_API_KEY`. The Rust sync engine runs every 30 seconds: pull cloud changes → merge into SQLite → push local changes → update `last_sync_at`. Conflict resolution: last RFC 3339 timestamp wins.

---

## Deployment

### Frontend → Vercel

```bash
cd today-mission
npx vercel --prod
```

Vercel project settings → Environment Variables:
- `VITE_API_URL` = your Railway / Render API URL

### Cloud API → Railway

```bash
cd cloud-api && railway login && railway link && railway up
```

Railway variables (required):
- `DATABASE_URL` (Supabase / Railway Postgres)
- `API_KEY` → `openssl rand -hex 32`
- `JWT_SECRET` → `openssl rand -hex 32`
- `APP_URL` → your Vercel frontend URL

### Cloud API → Docker Compose

```bash
cd cloud-api
cp .env.example .env  # fill in API_KEY, JWT_SECRET, POSTGRES_PASSWORD
docker compose up -d
```

### Database → Supabase

1. Create project at [supabase.com](https://supabase.com)
2. Settings → Database → Connection String (URI mode)
3. Set `DATABASE_URL` in your API env — migrations run automatically on startup

### Chrome Extension

1. `chrome://extensions` → Enable Developer mode
2. Load unpacked → select `today-mission/extension/`
3. Requires desktop app running (port 3947) for live data

---

## OAuth Setup

### Google OAuth

1. [Google Cloud Console](https://console.cloud.google.com) → Credentials → Create OAuth 2.0 Client
2. Redirect URI: `https://your-api.railway.app/auth/callback/google`
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`

### GitHub OAuth

1. GitHub → Settings → Developer Settings → OAuth Apps → New OAuth App
2. Callback URL: `https://your-api.railway.app/auth/callback/github`
3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`

---

## Building the Desktop Installer

```bash
cd today-mission
npm run tauri:build
# Output: src-tauri/target/release/bundle/msi/
```

To bake in cloud sync credentials:

```powershell
$env:TODAYSMISSION_API_URL = "https://your-api.railway.app"
$env:TODAYSMISSION_API_KEY = "your-api-key"
npm run tauri:build
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI framework | React 18 + TypeScript |
| Bundler | Vite 5 + vite-plugin-pwa |
| Styling | Tailwind CSS + Framer Motion |
| State | Zustand (persisted) |
| Drag-and-drop | @dnd-kit (PointerSensor + TouchSensor) |
| Charts | Recharts |
| Components | Radix UI (headless, accessible) |
| Desktop shell | Tauri 2 (Rust) |
| Desktop DB | SQLite via rusqlite (bundled, WAL mode) |
| Cloud API | Axum 0.7 (Rust) |
| Cloud DB | PostgreSQL 16 via sqlx |
| Auth | JWT HS256 + Argon2 + OAuth2 |
| PWA | Workbox (NetworkFirst for /api/) |
| CI/CD | Vercel (web) + Railway (API) |

---

## License

MIT
