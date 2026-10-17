#!/usr/bin/env bash
# The real backend for the e2e suite: the API serving the built UI, plus a worker, on a
# scratch data directory (never the user's database). Playwright starts and stops it.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PY="${PYTHON:-}"
if [ -z "$PY" ]; then
  if [ -x "$REPO/.venv/bin/python" ]; then PY="$REPO/.venv/bin/python"; else PY=python; fi
fi
DATA="$(mktemp -d "${TMPDIR:-/tmp}/fieldbook-e2e.XXXXXX")"
export LEADSCRAPER_DATA_DIR="$DATA"
export LEADSCRAPER_WEB_DIR="$REPO/leadscraper/webui"
export LEADSCRAPER_KEEP_AWAKE=0
export LEADSCRAPER_NO_KEYRING=1
"$PY" -m leadscraper worker &
WORKER=$!
cleanup() { kill "$WORKER" 2>/dev/null || true; rm -rf "$DATA"; }
trap cleanup EXIT INT TERM
"$PY" -m leadscraper api --host 127.0.0.1 --port "${E2E_PORT:-8765}"
