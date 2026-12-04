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
# Keys go to an in-memory keychain inside the API process (tests/e2e_keyring.py), never the
# machine's own: the Keys screen can store one for real.
export PYTHON_KEYRING_BACKEND=e2e_keyring.MemoryKeyring
# The demo lead type (fictional units, no network) and its offline guard: nothing this suite
# starts can reach the internet (tests/e2e_plugin.py).
export PYTHONPATH="$REPO/tests${PYTHONPATH:+:$PYTHONPATH}"
export LEADSCRAPER_PLUGINS=e2e_plugin
# No AI provider: the `claude` CLI is the zero-config one, so take it off PATH. Describe-a-search
# then drafts from the chosen offering, as it does for anyone without AI.
CLEAN_PATH=""
IFS=: read -ra DIRS <<< "$PATH"
for dir in "${DIRS[@]}"; do
  [ -x "$dir/claude" ] && continue
  CLEAN_PATH="${CLEAN_PATH:+$CLEAN_PATH:}$dir"
done
export PATH="$CLEAN_PATH"
# A ready-made search over the demo lead type (user presets live in <data dir>/presets).
mkdir -p "$DATA/presets"
cp "$HERE/fixtures/e2e-demo.yaml" "$DATA/presets/e2e-demo.yaml"
"$PY" -m leadscraper worker &
WORKER=$!
# UI-5: the same data in server mode, one port up, for the Keys screen's server-mode
# instructions (keys can't be entered there).
LEADSCRAPER_MODE=server "$PY" -m leadscraper api --host 127.0.0.1 --port "$(( ${E2E_PORT:-8765} + 1 ))" &
SERVER=$!
# UI-6: a clean installation two ports up, with its own empty data directory and worker, for
# the first-run setup (e2e/first-run.spec.ts). Nothing else touches it.
CLEAN="$(mktemp -d "${TMPDIR:-/tmp}/fieldbook-e2e-clean.XXXXXX")"
mkdir -p "$CLEAN/presets"
cp "$HERE/fixtures/e2e-demo.yaml" "$CLEAN/presets/e2e-demo.yaml"
LEADSCRAPER_DATA_DIR="$CLEAN" "$PY" -m leadscraper worker &
CLEAN_WORKER=$!
LEADSCRAPER_DATA_DIR="$CLEAN" "$PY" -m leadscraper api --host 127.0.0.1 --port "$(( ${E2E_PORT:-8765} + 2 ))" &
CLEAN_API=$!
cleanup() { kill "$WORKER" "$SERVER" "$CLEAN_WORKER" "$CLEAN_API" 2>/dev/null || true; rm -rf "$DATA" "$CLEAN"; }
trap cleanup EXIT INT TERM
"$PY" -m leadscraper api --host 127.0.0.1 --port "${E2E_PORT:-8765}"
