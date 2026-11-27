#!/usr/bin/env bash
# Fails if anything that looks like a live secret is in tracked or staged files.
set -euo pipefail
cd "$(dirname "$0")/.."
PATTERN='(sk_live_[0-9A-Za-z]{10,}|rk_live_[0-9A-Za-z]{10,}|whsec_[0-9A-Za-z+/=]{20,}|re_[0-9A-Za-z]{20,}|sk-ant-[0-9A-Za-z_-]{20,}|eyJhbGciOiJIUzI1Ni[0-9A-Za-z._-]{60,}|service_role[\"'"'"']?\s*[:=]\s*[\"'"'"'][^\"'"'"']{20,})'
FILES=$(git ls-files --cached --others --exclude-standard | grep -v -E '^(package-lock\.json|tests/unit/.*\.test\.ts)$' || true)
if [ -n "$FILES" ] && echo "$FILES" | xargs grep -n -I -E "$PATTERN" 2>/dev/null; then
  echo "Possible secret found. Remove it and rotate the key." >&2
  exit 1
fi
echo "secret scan: clean"
