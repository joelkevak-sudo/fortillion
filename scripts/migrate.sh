#!/usr/bin/env bash
# Applies the schema and schedules days. Usage: DATABASE_URL=... scripts/migrate.sh [launch-date]
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to your Neon connection string}"
LAUNCH="${1:-${LAUNCH_DATE:-2026-12-01}}"
cd "$(dirname "$0")/.."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f db/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v launch="$LAUNCH" -f db/seed_days.sql
echo "Schema applied; days scheduled from $LAUNCH."
