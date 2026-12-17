#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  cp .env.example .env
  SECRET="$(openssl rand -hex 32)"
  sed -i "s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=${SECRET}|" .env
  echo "Created a Codespaces-only .env with a generated local JWT secret."
fi

echo "Installing API dependencies..."
npm --prefix services/api install

echo "Installing admin dependencies..."
npm --prefix apps/admin install

echo "Starting local PostgreSQL/PostGIS and Redis..."
docker compose up -d

echo
echo "Workspace dependencies are ready."
echo "Next: bash scripts/migrate-local.sh"
echo "Then start the API and admin console using the commands in docs/codespaces.md."
