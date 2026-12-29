#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
PROJECT_DIR="$PWD"
: "${CAPTURE_URL:?Set CAPTURE_URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR}"
RUNTIME_DIR="${RUNTIME_DIR:-/home/runner/work/_temp/omgithub-runtime}"
export RUNTIME_DIR
# The game renders to a full-screen canvas; body visibility can be reported
# incorrectly by the capture wrapper, so wait on the actual rendered surface.
export CAPTURE_READY_SELECTOR="${CAPTURE_READY_SELECTOR:-#world}"

run_timed() {
  echo "[timing] $*" >&2
  /usr/bin/time -p "$@"
}

run_timed mkdir -p "$CAPTURE_DIR"
CAPTURE_PATH="$(realpath -m "$CAPTURE_DIR")"
case "$CAPTURE_PATH/" in
  "$PROJECT_DIR/"*) echo 'CAPTURE_DIR must be outside PROJECT_DIR.' >&2; exit 1 ;;
esac

if [[ ! -f "$RUNTIME_DIR/scripts/default-capture.mjs" ]]; then
  echo "Capture runtime not found: $RUNTIME_DIR/scripts/default-capture.mjs" >&2
  exit 1
fi

run_timed bash -c 'exec node "$1"' bash "$RUNTIME_DIR/scripts/default-capture.mjs"
