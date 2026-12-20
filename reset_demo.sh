#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV_PY="$ROOT_DIR/backend/.venv/bin/python"

if [ ! -x "$VENV_PY" ]; then
  echo "Xatolik: backend/.venv topilmadi."
  exit 1
fi

echo "Demo ma’lumotlar bazasi 97/100 holatiga qayta tiklanmoqda..."
"$VENV_PY" "$ROOT_DIR/backend/seed.py" --reset
echo "Tayyor! INV-098 QR fayli: $ROOT_DIR/data/demo_qr/INV-098.png"
