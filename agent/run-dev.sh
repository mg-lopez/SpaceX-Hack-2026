#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [[ ! -f .env.local ]]; then
  echo "Missing agent/.env.local"
  echo "Copy .env.example → .env.local and fill:"
  echo "  MAZED_API_KEY, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET"
  echo "LIVEKIT_URL must look like: wss://YOUR_PROJECT.livekit.cloud"
  exit 1
fi

# shellcheck disable=SC1091
source .venv/bin/activate 2>/dev/null || {
  echo "Creating venv…"
  uv venv
  # shellcheck disable=SC1091
  source .venv/bin/activate
  uv pip install -r requirements.txt
}

exec python agent.py dev
