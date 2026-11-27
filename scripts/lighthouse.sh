#!/usr/bin/env bash
# Scores the template's pages with Lighthouse (phone and desktop) and fails if any category is
# below 95. Needs a production build (`npm run build`) and Google Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')"
CHROME="${CHROME_PATH:-$(command -v google-chrome || command -v chromium || node -e 'try{process.stdout.write(require("playwright-core").chromium.executablePath())}catch{}' || true)}"
[ -n "$CHROME" ] || { echo "lighthouse: Chrome not found (set CHROME_PATH)" >&2; exit 2; }
OUT="$(mktemp -d)"

ROOT_DOMAIN=getultra.com APPS_DOMAIN=ultraapps.com SUPABASE_URL=https://lh.supabase.co \
SUPABASE_ANON_KEY=anon-key-lighthouse-0123 SUPABASE_SERVICE_ROLE_KEY=service-key-lighthouse-0123 \
SEND_EMAIL_HOOK_SECRET="v1,whsec_$(head -c 32 /dev/zero | base64)" RESEND_API_KEY=re_lighthouse \
PREVIEW_SIGNING_SECRET=lighthouse-preview-secret-0123456789abcdef ALLOW_LOCALHOST_APPS=1 ULTRA_FIXTURES=1 \
npx next start -p "$PORT" >"$OUT/server.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$OUT"' EXIT
for _ in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PORT/" && break; sleep 0.5; done

fail=0
# The sample app's pages, plus the edge-case fixtures' home pages (longest copy, auto/grey theme, RTL).
for url in demo/ demo/members demo/members/welcome demo/join/yearly fx-long/ fx-auto/ fx-rtl/; do
  host="${url%%/*}"; path="/${url#*/}"
  for preset in mobile desktop; do
    flag=$([ "$preset" = desktop ] && echo "--preset=desktop" || true)
    CHROME_PATH="$CHROME" npx lighthouse "http://$host.localhost:$PORT$path" $flag --quiet \
      --chrome-flags="--headless=new --no-sandbox" \
      --only-categories=performance,accessibility,best-practices,seo \
      --output=json --output-path="$OUT/r.json" >/dev/null 2>&1
    line="$(python3 -c "
import json,sys;d=json.load(open('$OUT/r.json'));c={k:round(v['score']*100) for k,v in d['categories'].items()}
print(' '.join(f'{k}={v}' for k,v in c.items())); sys.exit(0 if min(c.values())>=95 else 1)")" || fail=1
    echo "lighthouse $preset $host$path: $line"
  done
done
[ "$fail" = 0 ] || { echo "lighthouse: a category scored below 95" >&2; exit 1; }
