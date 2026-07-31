#!/usr/bin/env bash
# Local development setup — installs deps, sets up .env files, starts services
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== Today's Mission — Local Setup ==="

# ── Frontend ──────────────────────────────────────────────────────────────────
echo ""
echo "→ Installing frontend dependencies..."
cd "$ROOT/today-mission"
npm install --legacy-peer-deps

# ── Cloud API .env ─────────────────────────────────────────────────────────────
cd "$ROOT/cloud-api"
if [[ ! -f .env ]]; then
  echo ""
  echo "→ Creating cloud-api/.env from example..."
  cp .env.example .env
  # Generate random secrets
  JWT=$(openssl rand -hex 32 2>/dev/null || python3 -c "import secrets; print(secrets.token_hex(32))")
  KEY=$(openssl rand -hex 32 2>/dev/null || python3 -c "import secrets; print(secrets.token_hex(32))")
  sed -i.bak "s|change-me-to-a-random-jwt-secret|$JWT|g" .env
  sed -i.bak "s|change-me-to-a-random-secret-key|$KEY|g" .env
  rm -f .env.bak
  echo "  ✓ Generated JWT_SECRET and API_KEY in cloud-api/.env"
fi

# ── Start services ─────────────────────────────────────────────────────────────
echo ""
echo "→ Starting PostgreSQL + API via Docker Compose..."
cd "$ROOT/cloud-api"
docker compose up -d

echo ""
echo "✓ Setup complete!"
echo ""
echo "Next steps:"
echo "  1. Start desktop app:  cd today-mission && npm run tauri:dev"
echo "  2. Or start web dev:   cd today-mission && npm run dev"
echo "  3. Cloud API running at: http://localhost:3948"
echo "  4. Docs: http://localhost:3948/health"
