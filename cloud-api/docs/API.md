# Today's Mission — Cloud API Reference

Base URL: `https://your-api.railway.app` (or `http://localhost:3948` locally)

All `/api/*` endpoints require authentication. All request/response bodies are JSON.

---

## Authentication

### Headers

| Header | Use case |
|---|---|
| `Authorization: Bearer <token>` | Web/PWA users (JWT access token) |
| `X-API-Key: <key>` | Desktop sync engine (static secret) |

---

## Auth Endpoints (public)

### `POST /auth/register`

Create a new account.

**Request**
```json
{
  "email": "user@example.com",
  "password": "mypassword123",
  "displayName": "Alice"
}
```

**Response `200`**
```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<opaque>",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "Alice",
    "avatarUrl": null
  }
}
```

**Errors:** `400` invalid input, `409` email already registered

---

### `POST /auth/login`

Sign in with email and password.

**Request**
```json
{ "email": "user@example.com", "password": "mypassword123" }
```

**Response `200`** — same shape as `/auth/register`

**Errors:** `401` invalid credentials

---

### `POST /auth/refresh`

Rotate a refresh token. Old token is immediately invalidated.

**Request**
```json
{ "refreshToken": "<opaque>" }
```

**Response `200`**
```json
{ "accessToken": "<new-jwt>", "refreshToken": "<new-opaque>" }
```

**Errors:** `401` invalid or expired refresh token

---

### `POST /auth/logout`

Revoke a refresh token (server-side session deletion).

**Request**
```json
{ "refreshToken": "<opaque>" }
```

**Response `200`** `{ "ok": true }`

---

### `GET /auth/google`

Redirects to Google OAuth consent screen. Returns `302`.

**Errors:** `501` Google OAuth not configured

---

### `GET /auth/github`

Redirects to GitHub OAuth consent screen. Returns `302`.

**Errors:** `501` GitHub OAuth not configured

---

### `GET /auth/callback/google`

OAuth callback — called by Google. Exchanges code for tokens, creates/links user, redirects to:

```
{APP_URL}/auth/callback?access_token=...&refresh_token=...
```

On error: `{APP_URL}/auth/callback?error=oauth_failed`

---

### `GET /auth/callback/github`

Same as Google callback but for GitHub.

---

## Auth Endpoints (protected)

### `GET /auth/me`

Get the current user's profile.

**Response `200`**
```json
{
  "id": "uuid",
  "email": "user@example.com",
  "displayName": "Alice",
  "avatarUrl": "https://..."
}
```

---

## Task Endpoints

All task endpoints are `POST` and scoped to the authenticated user.

### `POST /api/get_tasks`

Fetch today's tasks (and tasks with no due date).

**Request**
```json
{ "date": "2025-01-15" }
```

**Response `200`** — array of Task objects (see [Types](#types))

---

### `POST /api/create_task`

Create a new task.

**Request**
```json
{
  "input": {
    "title": "Finish report",
    "description": "Q4 summary",
    "notes": "",
    "priority": "high",
    "isTopPriority": true,
    "dueDate": "2025-01-15",
    "dueTime": "14:00",
    "estimatedDuration": 90,
    "tag": "work",
    "status": "todo"
  }
}
```

**Response `200`** — created Task object

---

### `POST /api/update_task`

Update one or more fields of a task. Only provided fields are changed.

**Request**
```json
{
  "id": "task-uuid",
  "input": {
    "title": "Updated title",
    "status": "in_progress",
    "completed": false
  }
}
```

Completing a task (`status: "completed"` or `completed: true`) automatically increments `daily_stats`.

**Response `200`** — updated Task object

---

### `POST /api/delete_task`

Soft-delete a task and all its subtasks.

**Request** `{ "id": "task-uuid" }`

**Response `200`** `{ "ok": true }`

---

## Subtask Endpoints

### `POST /api/create_subtask`

**Request** `{ "taskId": "task-uuid", "title": "Sub item", "sortOrder": 1 }`

**Response `200`** — Subtask object

---

### `POST /api/toggle_subtask`

**Request** `{ "id": "subtask-uuid", "completed": true }`

**Response `200`** — updated Subtask object

---

### `POST /api/delete_subtask`

**Request** `{ "id": "subtask-uuid" }`

**Response `200`** `{ "ok": true }`

---

## Analytics Endpoints

### `POST /api/get_streak`

Returns current consecutive-day streak (days with at least 1 completed task).

**Response `200`** — integer

---

### `POST /api/get_daily_stats`

**Request** `{ "days": 14 }`

**Response `200`**
```json
[
  { "date": "2025-01-01", "tasksCompleted": 5, "tasksTotal": 8, "focusMinutes": 90 },
  ...
]
```

---

### `POST /api/get_analytics`

Returns a full analytics summary.

**Response `200`**
```json
{
  "weeklyCompletionRate": 72,
  "dailyStreak": 5,
  "averageCompletedTasks": 4.3,
  "totalFocusMinutes": 340,
  "dailyStats": [...],
  "tasksByPriority": { "high": 3, "medium": 7, "low": 2 },
  "tasksByTag": { "work": 8, "health": 2 }
}
```

---

### `POST /api/start_focus_session`

**Request** `{ "taskId": "task-uuid" }`

**Response `200`** — FocusSession object

---

### `POST /api/end_focus_session`

**Request** `{ "sessionId": "session-uuid", "completed": true }`

**Response `200`** — FocusSession object with duration filled in

---

## Sync Endpoints

Used by the desktop app's background sync engine. Authenticated with `X-API-Key`.

### `GET /api/sync/tasks?since=<RFC3339>`

Pull all tasks updated after the given timestamp.

**Response `200`** — array of Task objects (includes `deletedAt` for soft-deletes)

---

### `POST /api/sync/push`

Push local task changes. Uses last-modified-wins conflict resolution.

**Request** `{ "tasks": [...Task] }`

**Response `200`** `{ "applied": 3 }`

---

### `GET /api/sync/subtasks?since=<RFC3339>`

Pull subtask changes since timestamp.

---

### `POST /api/sync/subtasks/push`

Push local subtask changes.

**Request** `{ "subtasks": [...Subtask] }`

**Response `200`** `{ "applied": 2 }`

---

## Health Check

### `GET /health`

**Response `200`** `{ "ok": true, "service": "todays-mission-api" }`

---

## Types

### Task

```typescript
{
  id: string;
  title: string;
  description: string;
  notes: string;
  completed: boolean;
  status: "todo" | "in_progress" | "completed";
  priority: "high" | "medium" | "low";
  isTopPriority: boolean;
  dueDate: string;       // "YYYY-MM-DD" or ""
  dueTime: string;       // "HH:MM" or ""
  estimatedDuration: number;  // minutes
  tag: string;
  subtasks: Subtask[];
  createdAt: string;     // RFC 3339
  updatedAt: string;     // RFC 3339
  completedAt: string | null;
  deletedAt: string | null;  // soft-delete
}
```

### Subtask

```typescript
{
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}
```

---

## Error Responses

All errors return a JSON body:

```json
{ "error": "Human-readable message" }
```

| Status | Meaning |
|---|---|
| `400` | Invalid request body or missing required field |
| `401` | Missing, invalid or expired authentication |
| `409` | Conflict (e.g. email already registered) |
| `500` | Internal server error |
| `501` | Feature not configured (e.g. OAuth credentials missing) |
