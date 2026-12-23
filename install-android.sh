#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

pkg update -y
pkg install -y nodejs ffmpeg git

ROOT="$HOME/QueenYTB"
if [ ! -d "$ROOT/.git" ] && [ ! -f "$ROOT/server.js" ]; then
  echo "Hay chep thu muc QueenYTB vao $ROOT roi chay lai script nay."
  exit 1
fi

cd "$ROOT"
npm install
echo "Chay: bash start.sh"
echo "Sau do mo Chrome tai http://127.0.0.1:3210"
