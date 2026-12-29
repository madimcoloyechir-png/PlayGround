#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"

mkdir -p "$OPENCODE_WEB_DIR" dist

run_timed() {
  echo "[timing] $*" >&2
  /usr/bin/time -p "$@"
}

run_timed node build.mjs dist

PROJECT_DIR="$PROJECT_DIR" OPENCODE_WEB_DIR="$OPENCODE_WEB_DIR" node - <<'NODE'
const fs = require('fs')
const project = process.env.PROJECT_DIR
const directory = `${project}/dist`
fs.mkdirSync(process.env.OPENCODE_WEB_DIR, { recursive: true })
fs.writeFileSync(`${process.env.OPENCODE_WEB_DIR}/deployment-output.json`, JSON.stringify({ project, directory }))
NODE

run_timed python3 -m http.server "$PORT" --directory dist --bind 0.0.0.0
