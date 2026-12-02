@echo off
setlocal
cd /d "%~dp0"

set "PORT=8123"
set "NODE_EXE="
if exist "E:\node.js\node.exe" set "NODE_EXE=E:\node.js\node.exe"
if not defined NODE_EXE (
  for %%I in (node.exe) do if not "%%~$PATH:I"=="" set "NODE_EXE=%%~$PATH:I"
)
if not defined NODE_EXE (
  echo Node.js was not found. Install Node.js, then run this file again.
  pause
  exit /b 1
)

powershell -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient('127.0.0.1',8123);$c.Close();exit 0}catch{exit 1}" >nul 2>nul
if errorlevel 1 (
  start "Bellkeeper server" /min "%NODE_EXE%" "%~dp0backend\server.mjs"
  timeout /t 1 /nobreak >nul
)

echo.
echo Local : http://127.0.0.1:8123/
echo LAN   : http://172.20.83.150:8123/
echo Other players on the same LAN open the LAN URL.
echo.
start "" "http://127.0.0.1:8123/"
endlocal