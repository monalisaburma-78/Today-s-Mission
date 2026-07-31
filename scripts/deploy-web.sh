#!/usr/bin/env bash
# Deploy frontend to Vercel
# Usage: ./scripts/deploy-web.sh [--prod]
set -euo pipefail

cd "$(dirname "$0")/../today-mission"

echo "→ Installing dependencies..."
npm ci --legacy-peer-deps

echo "→ Type checking..."
npx tsc --noEmit

echo "→ Building..."
npm run build:web

if [[ "${1:-}" == "--prod" ]]; then
  echo "→ Deploying to Vercel (production)..."
  npx vercel --prod
else
  echo "→ Deploying to Vercel (preview)..."
  npx vercel
fi

echo "✓ Frontend deployed"
