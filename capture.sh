#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

: "${CAPTURE_URL:?Set CAPTURE_URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR}"

mkdir -p "$CAPTURE_DIR"

run_timed() {
  echo "[timing] $*" >&2
  /usr/bin/time -p "$@"
}

run_timed bash -c 'exec node "$1"' bash "${RUNTIME_DIR:?}/scripts/default-capture.mjs"
