# Today's Mission — Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        User Devices                          │
│                                                             │
│  ┌─────────────────┐  ┌─────────────────┐  ┌────────────┐ │
│  │  Desktop App    │  │  Web / PWA      │  │  Chrome    │ │
│  │  (Tauri + React)│  │  (React + Vite) │  │  Extension │ │
│  │                 │  │                 │  │            │ │
│  │  SQLite         │  │  localStorage   │  │  chrome.   │ │
│  │  (local)        │  │  (offline cache)│  │  storage   │ │
│  └────────┬────────┘  └────────┬────────┘  └─────┬──────┘ │
│           │                   │                   │        │
│           │ sync loop         │ fetch             │ fetch  │
│           │ (30s, X-API-Key)  │ (Bearer JWT)      │ no auth│
└───────────┼───────────────────┼───────────────────┼────────┘
            │                   │                   │
            │                   ▼                   │
            │         ┌─────────────────┐           │
            │         │   Cloud API     │           │
            └────────►│   (Axum/Rust)   │           │
                      │   Railway/Render│           │
                      └────────┬────────┘           │
                               │                    │
                               ▼                    │
                      ┌─────────────────┐           │
                      │   PostgreSQL    │           │
                      │   (Supabase)    │           │
                      └─────────────────┘           │
                                                    │
                      ┌─────────────────┐           │
                      │  Local API      │◄──────────┘
                      │  (Axum, :3947)  │
                      │  inside Tauri   │
                      └─────────────────┘
```

## Data Flow

### Desktop App (Primary / Offline-first)

1. All task operations hit Tauri IPC → Rust commands → SQLite
2. SQLite uses WAL mode for concurrent read/write from sync engine
3. Background sync thread runs every 30 seconds:
   - Pull: fetch tasks/subtasks from cloud with `?since=<last_sync_at>`
   - Merge: insert new, update if cloud timestamp is newer
   - Push: send local tasks/subtasks changed since `last_sync_at`
   - Update: write new `last_sync_at` to SQLite `settings` table
4. A local HTTP server on `127.0.0.1:3947` exposes the same API surface so the Chrome Extension can read and write tasks through the running Tauri process

### Web / PWA

1. User must authenticate (JWT session)
2. All task operations call `POST /api/<command>` on the cloud API
3. Workbox service worker caches API responses (NetworkFirst, 5s timeout)
4. When offline: serve cached responses; queue operations for retry on reconnect
5. On 401: silently refresh access token using refresh token, retry

### Chrome Extension

1. New tab page loads `newtab.js`
2. Sends `FETCH_TASKS` message to background service worker
3. Background tries `http://localhost:3947/api/get_tasks`
4. If Tauri is not running: falls back to `chrome.storage.local` cache
5. Task completions use `COMPLETE_TASK` → background → localhost:3947

## Auth Architecture

```
Browser                    Cloud API                   DB
  │                            │                        │
  │─── POST /auth/login ──────►│                        │
  │                            │──── query users ──────►│
  │                            │◄─── user row ──────────│
  │                            │──── verify Argon2      │
  │                            │──── create session ───►│
  │◄─── {accessToken, ─────────│                        │
  │      refreshToken}         │                        │
  │                            │                        │
  │─── GET /auth/me ───────────│                        │
  │    Authorization: Bearer   │                        │
  │                            │──── verify JWT         │
  │                            │──── query users ──────►│
  │◄─── user profile ──────────│                        │
```

### Token Storage

| Token | Location | Expiry | Notes |
|---|---|---|---|
| Access token | `localStorage` | 1 hour | HS256 JWT |
| Refresh token | `localStorage` | 30 days | Opaque, rotated on use |

### OAuth Flow

```
Browser           Cloud API          Google/GitHub
  │                   │                    │
  │─── GET /auth/google ─►│                │
  │                   │──── store state ──►DB
  │◄─── 302 ──────────│                    │
  │                                        │
  │─── GET google.com/oauth ──────────────►│
  │◄─── 302 with code ─────────────────────│
  │                                        │
  │─── GET /auth/callback/google?code=... ►│
  │                   │──── verify state   │
  │                   │──── exchange code ►│
  │                   │◄─── id_token ──────│
  │                   │──── decode payload │
  │                   │──── find/create user in DB
  │◄── 302 ?access_token=...&refresh_token=...
```

## Database Schema

### PostgreSQL (cloud)

```
users
  id TEXT PK
  email TEXT UNIQUE
  display_name TEXT
  password_hash TEXT        -- Argon2id hash
  google_id TEXT UNIQUE
  github_id TEXT UNIQUE
  avatar_url TEXT
  created_at, updated_at TEXT  -- RFC 3339

sessions
  id TEXT PK
  user_id TEXT → users.id CASCADE DELETE
  refresh_token TEXT UNIQUE
  expires_at TEXT
  created_at TEXT

oauth_states                 -- CSRF protection for OAuth
  state TEXT PK
  provider TEXT
  created_at TEXT            -- deleted after 10 min

tasks
  id TEXT PK
  user_id TEXT               -- scopes all queries
  title, description, notes, status, priority TEXT
  completed BOOLEAN
  is_top_priority BOOLEAN
  due_date, due_time TEXT
  estimated_duration INTEGER
  tag TEXT
  created_at, updated_at, completed_at, deleted_at TEXT

subtasks
  id TEXT PK
  task_id TEXT
  user_id TEXT
  title TEXT
  completed BOOLEAN
  sort_order INTEGER
  created_at, updated_at, deleted_at TEXT

daily_stats
  date TEXT, user_id TEXT (PK composite)
  tasks_completed INTEGER
  tasks_total INTEGER
  focus_minutes INTEGER

focus_sessions
  id TEXT PK
  task_id, user_id TEXT
  started_at, ended_at TEXT
  duration INTEGER           -- seconds
  completed BOOLEAN
```

### SQLite (desktop)

Same schema without `user_id` columns (single-user). Migration applied via silent `ALTER TABLE` on startup.

## State Management (Frontend)

```
Zustand stores (persisted to localStorage)
├── taskStore
│   ├── tasks[]         ← loaded from DB on mount
│   ├── streak          ← computed from daily_stats
│   ├── activeFocusTaskId
│   └── actions: loadTasks, addTask, updateTask, deleteTask,
│                toggleComplete, setTopPriority, updateTaskStatus,
│                addSubtask, toggleSubtask, deleteSubtask
│
├── timerStore
│   ├── mode: focus|break|idle
│   ├── isRunning, startedAt, pausedElapsed, target
│   ├── sessionId, tasksId, sessionsCompleted
│   └── actions: startTimer, pauseTimer, resumeTimer, stopTimer, completeSession
│
└── settingsStore (persisted: "todays-mission-settings")
    ├── theme, accentColor, fontSize
    ├── notificationFrequency, productivityGoal
    ├── autoStart, alwaysOnTop, widgetOpacity
    └── workingHoursStart, workingHoursEnd
```

## Sync Conflict Resolution

Sync uses **last-modified-wins** based on RFC 3339 `updated_at` timestamps.

```
Desktop change → cloud push
  if cloud.updated_at > desktop.updated_at → skip (cloud wins)
  if desktop.updated_at > cloud.updated_at → overwrite cloud

Cloud change → desktop pull  
  if desktop.updated_at > cloud.updated_at → skip (desktop wins)
  if cloud.updated_at > desktop.updated_at → overwrite desktop
```

Soft deletes propagate via `deleted_at` field — desktop filters `deleted_at IS NULL` in queries.

## Performance Notes

- **SQLite WAL mode** — concurrent reads from the main app and sync engine without blocking
- **Connection pool (PostgreSQL)** — max 10 connections, sufficient for typical single-instance deployments
- **Subtask N+1** — `get_tasks` loads subtasks per task in separate queries; acceptable for typical task counts (<100/day)
- **Workbox NetworkFirst** — API calls served from cache if network response >5s
- **Framer Motion** — all animations use GPU-composited properties (`transform`, `opacity`)
- **Zustand subscriptions** — components subscribe to slices, re-render only on relevant changes

## Security Notes

- **Argon2id** for password hashing (work factor: Argon2 defaults, ~200ms on modern hardware)
- **JWT HS256** — 1-hour access tokens prevent long-lived credential exposure
- **Refresh token rotation** — old token immediately invalidated, prevents replay attacks
- **OAuth CSRF** — state parameter verified against DB record (10-min TTL)
- **CORS** — restricted to configured `APP_URL` origin; localhost variants added for dev
- **JWT_SECRET** — server refuses to start in production without a strong secret
- **Soft deletes** — tasks are never hard-deleted, preserving audit trail and enabling sync propagation
- **User scoping** — all SQL queries include `WHERE user_id=?` preventing cross-user data access
