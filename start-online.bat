@echo off
rem Same as start.bat, but friends outside your home can join too.
if not exist "%~dp0start.bat" goto notzip
call "%~dp0start.bat" --online
exit /b
:notzip
powershell -NoProfile -Command "Write-Host ([regex]::Unescape('\nZIP\u30d5\u30a1\u30a4\u30eb\u306e\u4e2d\u304b\u3089\u76f4\u63a5\u958b\u3044\u3066\u3044\u307e\u3059\u3002ZIP\u3092\u53f3\u30af\u30ea\u30c3\u30af\u3057\u3066\u300c\u3059\u3079\u3066\u5c55\u958b\u300d\u3092\u9078\u3073\u3001\u5c55\u958b\u3057\u305f\u30d5\u30a9\u30eb\u30c0\u306e start-online.bat \u3092\u958b\u3044\u3066\u304f\u3060\u3055\u3044\u3002\n'))"
if not defined YOAKE_NOPAUSE pause
