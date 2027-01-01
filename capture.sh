#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
: "${CAPTURE_URL:?Set CAPTURE_URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR}"
RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"
export RUNTIME_DIR
# Wait for the game's rendered canvas, not the nonexistent #world wrapper.
export CAPTURE_READY_SELECTOR="${CAPTURE_READY_SELECTOR:-#game}"
# Treat browser-side JavaScript and same-origin resource failures as defects.
export CAPTURE_STRICT=1

run_timed() {
  echo "[timing] $*" >&2
  /usr/bin/time -p "$@"
}

run_timed mkdir -p "$CAPTURE_DIR"
CAPTURE_PATH="$(run_timed realpath -m "$CAPTURE_DIR")"
case "$CAPTURE_PATH/" in
  "$PROJECT_DIR/"*) echo 'CAPTURE_DIR must be outside PROJECT_DIR.' >&2; exit 1 ;;
esac

if [[ ! -f "$RUNTIME_DIR/scripts/default-capture.mjs" ]]; then
  echo "Capture runtime not found: $RUNTIME_DIR/scripts/default-capture.mjs" >&2
  exit 1
fi

run_timed bash -c 'exec node "$1"' bash "$RUNTIME_DIR/scripts/default-capture.mjs"
