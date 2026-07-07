#!/bin/bash
cd "$(dirname "$0")"

echo "========================================"
echo "  Тирзетта — запуск лендинга"
echo "========================================"

if ! command -v node >/dev/null 2>&1; then
  echo "Не найден Node.js. Установите Node.js 20 или новее с сайта nodejs.org."
  read -p "Нажмите Enter, чтобы закрыть окно..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Устанавливаю зависимости. Это нужно только при первом запуске..."
  npm install || exit 1
fi

(sleep 2; open http://localhost:3000) &
node server.js
