#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Can cai Node.js 18 tro len."
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Can cai FFmpeg de phat video."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Dang cai dat thu vien..."
  npm install
fi

echo "Mo http://127.0.0.1:3210"
node server.js
