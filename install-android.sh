#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

pkg update -y
pkg install -y nodejs git

ROOT="$HOME/QueenYTB"
if [ ! -f "$ROOT/server.js" ]; then
  echo "Hay chep thu muc QueenYTB vao $ROOT roi chay lai script nay."
  exit 1
fi

cd "$ROOT"
npm install
echo "Ban Android dung hang ngay la file dist/QueenYTB.apk."
echo "Termux chi dung de thu. Cai APK roi mo QueenYTB."
