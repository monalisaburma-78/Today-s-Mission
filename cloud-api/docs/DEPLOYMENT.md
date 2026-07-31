# Deployment Guide

## Architecture

```
Vercel (frontend)  ──►  Railway / Render (API)  ──►  Supabase (PostgreSQL)
```

---

## 1. Database — Supabase

1. Create a project at [supabase.com](https://supabase.com)
2. Settings → Database → Connection String → **URI** mode
3. Copy the connection string — it looks like:
   ```
   postgres://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```
4. Migrations run automatically on first API startup — no manual steps required

> **Note:** Use the **direct connection** (port 5432) for migrations, not the pooler. Once running, you can switch to the pooler (port 6543) for better connection handling.

---

## 2. Cloud API — Railway

### Initial setup

```bash
npm install -g @railway/cli
railway login
cd cloud-api
railway init   # creates a new Railway project
railway up     # deploys from Dockerfile
```

### Environment variables (Railway dashboard → Variables)

Generate secrets first:
```bash
openssl rand -hex 32   # for API_KEY
openssl rand -hex 32   # for JWT_SECRET
openssl rand -hex 32   # for POSTGRES_PASSWORD (if self-hosting DB)
```

| Variable | Value |
|---|---|
| `DATABASE_URL` | From Supabase (see step 1) |
| `API_KEY` | Generated above |
| `JWT_SECRET` | Generated above |
| `APP_URL` | Your Vercel frontend URL (e.g. `https://your-app.vercel.app`) |
| `API_KEY_USER_ID` | `default` |
| `PORT` | `3948` |
| `RUST_LOG` | `info` |
| `GOOGLE_CLIENT_ID` | Optional — from Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Optional |
| `GITHUB_CLIENT_ID` | Optional — from GitHub OAuth Apps |
| `GITHUB_CLIENT_SECRET` | Optional |

### Verify

```bash
curl https://your-api.railway.app/health
# → {"ok":true,"service":"todays-mission-api"}
```

---

## 3. Cloud API — Render

Create a new **Web Service** in Render:

- **Runtime:** Docker
- **Dockerfile path:** `./Dockerfile`
- **Health check path:** `/health`
- **Port:** `3948`
- Set the same environment variables as Railway above

---

## 4. Frontend — Vercel

```bash
cd today-mission
npm install -g vercel
vercel login
vercel --prod
```

### Environment variables (Vercel project settings → Environment Variables)

| Variable | Value |
|---|---|
| `VITE_API_URL` | Your Railway / Render API URL |

> Do **not** set `VITE_API_KEY` in production — this bypasses login for everyone.

### Custom domain

In Vercel → Domains → Add your domain. Update DNS with your registrar.

Update `APP_URL` in the Railway environment variables to match your custom domain.

---

## 5. OAuth Configuration

### Google OAuth

1. [Google Cloud Console](https://console.cloud.google.com) → Create Project
2. APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID
3. Application type: **Web application**
4. Authorized JavaScript origins: `https://your-api.railway.app`
5. Authorized redirect URIs: `https://your-api.railway.app/auth/callback/google`
6. Copy Client ID and Client Secret → set in Railway env vars

### GitHub OAuth

1. GitHub → Settings → Developer Settings → OAuth Apps → New OAuth App
2. Homepage URL: `https://your-app.vercel.app`
3. Authorization callback URL: `https://your-api.railway.app/auth/callback/github`
4. Generate Client Secret → set in Railway env vars

---

## 6. Desktop App — Connecting to Cloud

To enable cloud sync for installed desktop users, set environment variables before building:

**Windows (PowerShell):**
```powershell
$env:TODAYSMISSION_API_URL = "https://your-api.railway.app"
$env:TODAYSMISSION_API_KEY = "your-api-key"
cd today-mission
npm run tauri:build
```

**macOS/Linux:**
```bash
TODAYSMISSION_API_URL="https://your-api.railway.app" \
TODAYSMISSION_API_KEY="your-api-key" \
npm run tauri:build
```

The installer at `src-tauri/target/release/bundle/msi/*.msi` will include the sync credentials.

Alternatively, set them as system environment variables on each user's machine after installation.

---

## 7. Docker Self-Hosting

```bash
cd cloud-api
cp .env.example .env
# Edit .env: set API_KEY, JWT_SECRET, POSTGRES_PASSWORD, APP_URL

docker compose up -d

# Check logs
docker compose logs -f api
```

The compose file starts both the API and a PostgreSQL database. For production, use an external managed database instead.

---

## 8. Database Migrations

Migrations are applied automatically at startup via `sqlx::query(include_str!(...))`.

Files:
- `migrations/001_init.sql` — tasks, subtasks, daily_stats, focus_sessions
- `migrations/002_auth.sql` — users, sessions, oauth_states

All `CREATE TABLE` statements use `IF NOT EXISTS`, making restarts idempotent.

To run migrations manually:
```bash
psql "$DATABASE_URL" < migrations/001_init.sql
psql "$DATABASE_URL" < migrations/002_auth.sql
```

---

## 9. Monitoring & Observability

The API uses `tracing` with structured logging. Set `RUST_LOG=debug` for verbose output.

Key log events:
- `INFO Listening on http://0.0.0.0:3948`
- `INFO Running migrations`
- `WARN JWT_SECRET not set` (dev only)
- `WARN Google OAuth error: ...` (OAuth failures)
- `DEBUG [sync] cycle complete` (desktop sync heartbeat)

For production: forward logs to Datadog, Grafana Loki, or your preferred log sink via Railway/Render log drains.

---

## 10. Production Checklist

- [ ] `JWT_SECRET` set to a strong random value (≥32 chars)
- [ ] `API_KEY` set to a strong random value
- [ ] `POSTGRES_PASSWORD` changed from default
- [ ] `APP_URL` matches exact frontend origin (for CORS)
- [ ] OAuth redirect URIs set in provider consoles
- [ ] Supabase Row Level Security reviewed (API handles auth at application layer)
- [ ] Custom domain configured on Vercel with HTTPS
- [ ] Health check endpoint responding: `GET /health`
- [ ] First user registration tested end-to-end
- [ ] Desktop sync tested with installed app
