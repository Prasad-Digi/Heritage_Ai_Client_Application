#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
source .venv/bin/activate

if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

if [[ -z "${ORG_ID:-}" ]]; then
  echo "Missing ORG_ID. Set it in .env before starting the local agent." >&2
  exit 1
fi

mkdir -p monitoring logs

# Keep all model event traffic on this machine. This script intentionally does
# not source .env or use the hosted API supervisor mode.
export WS_ENABLED=true
export WS_URL="ws://127.0.0.1:4000/"
export HERITAGE_BASE_URL="http://127.0.0.1:4000"
export PYTHONUNBUFFERED=1

echo "Starting VIS AI local supervisor..."
echo "Desired state: config/local_test_state.json"
echo "ORG_ID: ${ORG_ID}"
echo "WebSocket: ${WS_URL}"
echo "Redis: redis://127.0.0.1:6379/0"

exec python -m control.supervisor_service \
  --desired config/local_test_state.json \
  --replicas 1 \
  --max-cams-per-capture 7 \
  --poll-sec 10
