#!/usr/bin/env bash
# Builds a throwaway local PostgreSQL from db/supabase-shim.sql + every migration in order,
# then runs the database tests against it. Nothing here touches a real Supabase project.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PORT="${DB_TEST_PORT:-54329}"
DATA="$(mktemp -d)"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  chown -R nobody "$DATA"
  RUN_AS=(runuser -u nobody --)
fi

cleanup() { "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PGBIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k $DATA -c listen_addresses=127.0.0.1" -l "$DATA/log" -w start >/dev/null

PSQL=(psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/db/supabase-shim.sql"
for f in $(ls "$ROOT"/supabase/migrations/*.sql | sort); do
  "${PSQL[@]}" -f "$f"
done

DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/postgres" npx vitest run --config "$ROOT/vitest.db.config.ts"
