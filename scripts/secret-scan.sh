#!/usr/bin/env bash
# Fails if anything that looks like a live secret is in any tracked or untracked (not ignored) file.
# Supabase service-role keys are JWTs (eyJ…) or sb_secret_… keys; both are matched below.
# Fails on any match (by output, not grep's exit code), and fails hard if git itself fails.
set -euo pipefail
DIR="${SCAN_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
cd "$DIR"

PATTERN='(^|[^A-Za-z0-9_-])(sk_live_[0-9A-Za-z]{10,}|rk_live_[0-9A-Za-z]{10,}|whsec_[0-9A-Za-z+/=]{20,}|re_[0-9A-Za-z_]{20,}|sk-ant-[0-9A-Za-z_-]{20,}|sb_secret_[0-9A-Za-z_-]{20,}|eyJhbGciOi[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z._-]{40,})'

if ! git ls-files --cached --others --exclude-standard >/dev/null; then
  echo "secret scan: git failed; refusing to report clean" >&2
  exit 2
fi

matches="$(git ls-files -z --cached --others --exclude-standard \
  | grep -zv -E '^package-lock\.json$' \
  | xargs -0 -r grep -nIE --no-messages -e "$PATTERN" -- 2>/dev/null || true)"

if [ -n "$matches" ]; then
  echo "$matches" | sed -E 's/(sk_live_|rk_live_|whsec_|re_|sk-ant-|sb_secret_|eyJhbGciOi)[^ "'"'"']{4}[^ "'"'"']*/\1****[redacted]/g' >&2
  echo "secret scan: possible secret found. Remove it and rotate the key." >&2
  exit 1
fi
echo "secret scan: clean"
