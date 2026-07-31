#!/usr/bin/env bash
# Deploy cloud API to Railway or via Docker
# Usage: ./scripts/deploy-api.sh [--railway | --docker]
set -euo pipefail

cd "$(dirname "$0")/../cloud-api"

MODE="${1:---railway}"

if [[ "$MODE" == "--docker" ]]; then
  echo "→ Building Docker image..."
  docker build -t todays-mission-api:latest .
  echo "→ Image built. Push to your registry:"
  echo "   docker tag todays-mission-api:latest <registry>/todays-mission-api:latest"
  echo "   docker push <registry>/todays-mission-api:latest"
elif [[ "$MODE" == "--railway" ]]; then
  echo "→ Deploying to Railway..."
  railway up --detach
  echo "✓ API deployed to Railway"
else
  echo "Unknown mode: $MODE"
  echo "Usage: $0 [--railway | --docker]"
  exit 1
fi
