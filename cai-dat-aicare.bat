@echo off
rem aicare - cai dat mot cu bam cho Windows.
rem Chi can Node.js >= 18.17. Khong can khoa API, khong can chay may chu.
chcp 65001 >nul
setlocal EnableExtensions
title aicare - cai dat

set "SCRIPT_DIR=%~dp0"
set "AICARE_CLI=%SCRIPT_DIR%bin\aicare.js"
set "NODE_EXE="

if not exist "%AICARE_CLI%" (
  echo aicare: khong thay file "%AICARE_CLI%".
  echo Hay giai nen toan bo goi phat hanh aicare roi bam lai file nay.
  pause
  exit /b 1
)

where node >nul 2>nul
if not errorlevel 1 set "NODE_EXE=node"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"

if not defined NODE_EXE (
  echo aicare: chua co Node.js tren may.
  echo Tai Node.js ban LTS tai https://nodejs.org roi cai dat, sau do bam lai file nay.
  start "" "https://nodejs.org"
  pause
  exit /b 1
)

"%NODE_EXE%" "%AICARE_CLI%" setup
if errorlevel 1 (
  echo.
  echo aicare: cai dat chua tron ven. Xem thong bao phia tren.
  pause
  exit /b 1
)

echo.
echo aicare: xong. Bam phim bat ky de dong.
pause >nul
endlocal
exit /b 0
