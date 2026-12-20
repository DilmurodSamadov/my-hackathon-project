#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
VENV_PY="$BACKEND_DIR/.venv/bin/python"

if [ ! -x "$VENV_PY" ]; then
  echo "Xatolik: backend/.venv topilmadi. Avval README bo‘yicha Python 3.12 muhitini o‘rnating."
  exit 1
fi

# Demo baza faqat bo'sh bo'lsa bir marta to'ldiriladi (mavjud ma'lumotlar o'chirilmaydi)
"$VENV_PY" "$BACKEND_DIR/seed.py"

if [ ! -f "$FRONTEND_DIR/dist/index.html" ]; then
  echo "Frontend build topilmadi — qurilmoqda..."
  if command -v npm >/dev/null 2>&1; then
    npm --prefix "$FRONTEND_DIR" run build
  elif [ -x "$HOME/.nvm/versions/node/v26.15.0/bin/npm" ]; then
    PATH="$HOME/.nvm/versions/node/v26.15.0/bin:$PATH" npm --prefix "$FRONTEND_DIR" run build
  else
    echo "Ogohlantirish: npm topilmadi, faqat backend API ishga tushadi."
  fi
fi

HOST="${APP_HOST:-127.0.0.1}"
PORT="${APP_PORT:-8000}"

echo "AssetGuard AI ishga tushirilmoqda: http://$HOST:$PORT"
echo "To‘xtatish uchun Ctrl+C bosing."
exec "$VENV_PY" -m uvicorn app.main:app --app-dir "$BACKEND_DIR" --host "$HOST" --port "$PORT"
