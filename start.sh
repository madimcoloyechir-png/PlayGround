#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"

run_timed() {
  echo "[timing] $*" >&2
  /usr/bin/time -p "$@"
}

run_timed mkdir -p "$OPENCODE_WEB_DIR" "$PROJECT_DIR/dist"

# This static project has no package manifest today. If one is added, install
# its declared dependencies before building without writing outside PROJECT_DIR.
if [[ -f package.json ]]; then
  if [[ -f package-lock.json ]]; then
    run_timed npm ci --no-audit --no-fund
  else
    run_timed npm install --no-audit --no-fund
  fi
else
  echo '[timing] dependency install: skipped (no package.json; static build has no dependencies)' >&2
fi

run_timed node build.mjs dist

PROJECT_DIR="$PROJECT_DIR" OPENCODE_WEB_DIR="$OPENCODE_WEB_DIR" run_timed node - <<'NODE'
const fs = require('fs')
const project = process.env.PROJECT_DIR
const directory = `${project}/dist`
fs.mkdirSync(process.env.OPENCODE_WEB_DIR, { recursive: true })
fs.writeFileSync(`${process.env.OPENCODE_WEB_DIR}/deployment-output.json`, JSON.stringify({ project, directory }))
NODE

run_timed python3 -m http.server "$PORT" --directory "$PROJECT_DIR/dist" --bind 0.0.0.0
