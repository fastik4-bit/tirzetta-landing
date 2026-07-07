@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo   Тирзетта — запуск лендинга
echo ========================================

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Не найден Node.js.
  echo Установите Node.js 20 или новее с сайта nodejs.org,
  echo затем снова запустите этот файл.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Устанавливаю зависимости. Это нужно только при первом запуске...
  call npm install
  if errorlevel 1 (
    echo Ошибка установки зависимостей.
    pause
    exit /b 1
  )
)

start "" http://localhost:3000
node server.js
pause
