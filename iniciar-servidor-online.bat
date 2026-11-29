@echo off
title BRMATCHED - Servidor Multiplayer Online (v3.0)
cd /d "%~dp0"
echo ========================================================
echo   BRMATCHED - Servidor Multiplayer Online (Beta 3.0)
echo ========================================================
echo.
echo Iniciando servidor na porta 8787...
echo Para testar no mesmo PC, abra o jogo e conecte em:
echo   http://localhost:8787
echo.
node multiplayer-server\server.js
pause
