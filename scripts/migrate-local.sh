#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

docker compose up -d postgres
until docker compose exec -T postgres pg_isready -U dating_app -d dating_dev >/dev/null 2>&1; do
  sleep 2
done

docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U dating_app -d dating_dev \
  -c "CREATE TABLE IF NOT EXISTS public.schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());"

shopt -s nullglob
for migration in database/migrations/*.sql; do
  filename="$(basename "$migration")"
  applied="$(docker compose exec -T postgres psql -At -U dating_app -d dating_dev \
    -c "SELECT EXISTS (SELECT 1 FROM public.schema_migrations WHERE filename = '$filename');" | tr -d '\r')"
  if [[ "$applied" == "t" ]]; then
    echo "Skipping already-applied migration: $filename"
    continue
  fi

  echo "Applying $filename..."
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U dating_app -d dating_dev < "$migration"
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U dating_app -d dating_dev \
    -c "INSERT INTO public.schema_migrations (filename) VALUES ('$filename');"
done

echo "Database migrations complete."
