#!/usr/bin/env bash
# Builds a throwaway local PostgreSQL from db/supabase-shim.sql + every migration in order,
# then runs the database tests against it. Nothing here touches a real Supabase project.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)}"
if [ -z "$PGBIN" ] || [ ! -x "$PGBIN/initdb" ]; then
  echo "db-test: PostgreSQL server binaries not found. Install postgresql (16+) or set PGBIN." >&2
  exit 2
fi
PORT="${DB_TEST_PORT:-$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')}"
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
while IFS= read -r -d '' f; do
  "${PSQL[@]}" -f "$f"
done < <(find "$ROOT/supabase/migrations" -maxdepth 1 -name '*.sql' -print0 | sort -z)

DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/postgres" npx vitest run --config "$ROOT/vitest.db.config.ts"
