#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [[ ! -f .venv/bin/activate ]]; then
  echo "Missing .venv/bin/activate. Create the Linux/WSL virtual environment and install requirements first." >&2
  exit 1
fi

source .venv/bin/activate

if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

required=(ORG_ID HERITAGE_API_KEY CAMERA_SPECIFIC_CAT)
missing=()
for name in "${required[@]}"; do
  if [[ -z "${!name:-}" ]]; then
    missing+=("$name")
  fi
done
if ((${#missing[@]})); then
  printf 'Missing required environment value(s): %s\n' "${missing[*]}" >&2
  echo "Set them in .env or in the environment used to launch restart.sh." >&2
  exit 1
fi

mkdir -p monitoring logs
api_base="${HERITAGE_API_BASE:-http://127.0.0.1:3000}"

echo "Starting VIS AI supervisor..."
echo "API: ${api_base}"
echo "ORG_ID: ${ORG_ID}"
echo "AGENT_ID: kch-sr-it-ai"
echo "REDIS_URL: ${REDIS_URL:-redis://localhost:7001/0}"

exec python -m control.supervisor_service \
  --api-base "${api_base}" \
  --agent-id kch-sr-it-ai \
  --replicas 1 \
  --max-cams-per-capture 7 \
  --poll-sec 20
