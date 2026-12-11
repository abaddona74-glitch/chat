@echo off
setlocal EnableExtensions

set "ROOT=%~dp0"
set "NEW_VER=%~1"
set "NOTES=%~2"
set "SERVER=maxava"
set "DESKTOP_DIR=%ROOT%apps\wails-desktop"
set "FRONTEND_DIR=%DESKTOP_DIR%\frontend"

echo ========================================================
echo   CHAT - AVTOMATIK BUILD VA DEPLOY (Desktop + Android)
echo ========================================================

if not defined NEW_VER (
    for /f "usebackq delims=" %%v in (`powershell -NoProfile -Command "try { $j = Get-Content -Raw '%DESKTOP_DIR%\version.json' | ConvertFrom-Json; $parts = $j.version.Split('.'); $parts[-1] = [int]$parts[-1] + 1; $parts -join '.' } catch { '2.3.32' }"`) do set NEW_VER=%%v
)
if not defined NOTES set "NOTES=Update and fixes"

echo [+] Yangi versiya: %NEW_VER% (%NOTES%)

:: 1. Pre-verification
echo [1/6] Frontend tekshirilmoqda (tsc)...
cd /d "%FRONTEND_DIR%"
call npx tsc --noEmit
if errorlevel 1 (
    echo [XATO] TypeScript tekshiruvida xatolik bor! Deploy to'xtatildi.
    exit /b 1
)

:: 2. Version bump
echo [2/6] Versiyalar yangilanmoqda: %NEW_VER%
cd /d "%DESKTOP_DIR%"
call node update_version.js "%NEW_VER%" "%NOTES%"
if errorlevel 1 (
    echo [XATO] update_version.js bajarilmadi!
    exit /b 1
)

:: 3. Monitor service binary (embedded into ChatDesktop.exe)
echo [3/6] chat-monitor.exe build qilinmoqda...
cd /d "%DESKTOP_DIR%"
if not exist "embedded" mkdir "embedded"
call go build -trimpath -ldflags "-s -w" -o "embedded\chat-monitor.exe" .\cmd\chat-monitor
if errorlevel 1 (
    echo [XATO] chat-monitor.exe build xatolik berdi!
    exit /b 1
)

:: 4. Desktop Build
echo [4/6] Desktop (Wails) build qilinmoqda...
cd /d "%DESKTOP_DIR%"
call wails build -devtools -clean
if errorlevel 1 (
    echo [XATO] Wails build xatolik berdi!
    exit /b 1
)

:: 5. Android Build
echo [5/6] Android APK build qilinmoqda...
cd /d "%FRONTEND_DIR%"
call run_android_apk.cmd
if errorlevel 1 (
    echo [XATO] Android build xatolik berdi!
    exit /b 1
)

:: 6. Server Deploy
echo [6/6] Serverga yuklanmoqda (%SERVER%)...
set "EXE=%DESKTOP_DIR%\build\bin\ChatDesktop.exe"
set "APK=%FRONTEND_DIR%\android\app\build\outputs\apk\debug\app-debug.apk"
set "VER_JSON=%DESKTOP_DIR%\version.json"
set "AND_JSON=%FRONTEND_DIR%\android\version.json"

if not exist "%EXE%" (
    echo [XATO] ChatDesktop.exe topilmadi: %EXE%
    exit /b 1
)
if not exist "%APK%" (
    echo [XATO] app-debug.apk topilmadi: %APK%
    exit /b 1
)

:: History va updates papkasi
ssh %SERVER% "mkdir -p /opt/chat/apps/server/updates/history/%NEW_VER% && mkdir -p /opt/chat/apps/server/updates/android"
scp -O "%EXE%" %SERVER%:/opt/chat/apps/server/updates/ChatDesktop.exe
scp -O "%EXE%" %SERVER%:/opt/chat/apps/server/updates/history/%NEW_VER%/ChatDesktop.exe
scp -O "%VER_JSON%" %SERVER%:/opt/chat/apps/server/updates/version.json
scp -O "%VER_JSON%" %SERVER%:/opt/chat/apps/server/updates/history/%NEW_VER%/version.json

scp -O "%APK%" %SERVER%:/opt/chat/apps/server/updates/android/ChatMobile.apk
scp -O "%APK%" %SERVER%:/opt/chat/apps/server/updates/android/chat-android.apk
scp -O "%AND_JSON%" %SERVER%:/opt/chat/apps/server/updates/android/version.json

:: Health check
echo.
echo [*] Server tekshiruvi:
ssh %SERVER% "curl -s http://localhost:4000/update/check && echo '' && curl -s http://localhost:4000/update/android/check && echo ''"

echo.
echo ========================================================
echo   MUVAFFAQIYATLI DEPLOY QILINDI: v%NEW_VER%
echo ========================================================
exit /b 0
