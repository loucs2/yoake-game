@echo off
setlocal
title Yoake Kikan
cd /d "%~dp0"
if not exist "package.json" goto notzip
if not exist "server\launcher.js" goto notzip
where node >nul 2>nul
if not errorlevel 1 goto havenode
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto nonode
:havenode
node -e "process.exit(Number(process.versions.node.split('.')[0])<20?1:0)"
if errorlevel 1 goto oldnode
if exist "node_modules\ws\package.json" goto build
call :say "\u306f\u3058\u3081\u3066\u306e\u6e96\u5099\u3092\u3057\u3066\u3044\u307e\u3059\u30021\u5206\u307b\u3069\u304b\u304b\u308a\u307e\u3059(\u30a4\u30f3\u30bf\u30fc\u30cd\u30c3\u30c8\u63a5\u7d9a\u304c\u5fc5\u8981\u3067\u3059)\u3002"
call npm install --omit=dev --no-audit --no-fund
if errorlevel 1 goto npmfail
:build
call npm run build --silent
if errorlevel 1 goto buildfail
node server\launcher.js %*
if errorlevel 1 goto runfail
goto end
:notzip
call :say "ZIP\u30d5\u30a1\u30a4\u30eb\u306e\u4e2d\u304b\u3089\u76f4\u63a5\u958b\u3044\u3066\u3044\u307e\u3059\u3002ZIP\u3092\u53f3\u30af\u30ea\u30c3\u30af\u3057\u3066\u300c\u3059\u3079\u3066\u5c55\u958b\u300d\u3092\u9078\u3073\u3001\u5c55\u958b\u3057\u305f\u30d5\u30a9\u30eb\u30c0\u306e start.bat \u3092\u958b\u3044\u3066\u304f\u3060\u3055\u3044\u3002"
goto end
:nonode
call :say "Node.js \u304c\u898b\u3064\u304b\u308a\u307e\u305b\u3093\u3002\u958b\u3044\u305f\u30da\u30fc\u30b8\u306e\u6848\u5185\u306b\u305d\u3063\u3066\u5165\u308c\u3066\u304b\u3089\u3001\u3082\u3046\u4e00\u5ea6 start.bat \u3092\u958b\u3044\u3066\u304f\u3060\u3055\u3044\u3002"
if exist "docs\nodejs.html" start "" "docs\nodejs.html"
goto end
:oldnode
call :say "Node.js \u304c\u53e4\u3059\u304e\u307e\u3059\u3002\u958b\u3044\u305f\u30da\u30fc\u30b8\u306e\u6848\u5185\u306b\u305d\u3063\u3066\u65b0\u3057\u3044\u7248(LTS)\u3092\u5165\u308c\u3066\u304f\u3060\u3055\u3044\u3002"
if exist "docs\nodejs.html" start "" "docs\nodejs.html"
goto end
:npmfail
call :say "\u6e96\u5099\u306b\u5931\u6557\u3057\u307e\u3057\u305f\u3002\u30a4\u30f3\u30bf\u30fc\u30cd\u30c3\u30c8\u306b\u3064\u306a\u304c\u3063\u3066\u3044\u308b\u304b\u78ba\u304b\u3081\u3066\u3001\u3082\u3046\u4e00\u5ea6 start.bat \u3092\u958b\u3044\u3066\u304f\u3060\u3055\u3044\u3002"
goto end
:buildfail
call :say "\u30d5\u30a1\u30a4\u30eb\u304c\u3053\u308f\u308c\u3066\u3044\u308b\u3088\u3046\u3067\u3059\u3002\u3082\u3046\u4e00\u5ea6\u30c0\u30a6\u30f3\u30ed\u30fc\u30c9\u3057\u76f4\u3057\u3066\u304f\u3060\u3055\u3044(\u904a\u3093\u3060\u8a18\u9332\u306f data \u30d5\u30a9\u30eb\u30c0\u306b\u3042\u308a\u307e\u3059)\u3002"
goto end
:runfail
call :say "\u30b2\u30fc\u30e0\u304c\u6b62\u307e\u308a\u307e\u3057\u305f\u3002\u4e0a\u306b\u51fa\u3066\u3044\u308b\u6587\u3092\u78ba\u304b\u3081\u3066\u3001\u3082\u3046\u4e00\u5ea6 start.bat \u3092\u958b\u3044\u3066\u304f\u3060\u3055\u3044\u3002"
:end
if not defined YOAKE_NOPAUSE pause
exit /b
:say
powershell -NoProfile -Command "Write-Host ([regex]::Unescape('\n%~1\n'))"
exit /b
