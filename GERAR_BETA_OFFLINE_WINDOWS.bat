@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title BRMATCHED V98 Beta Offline - Gerador de Instalador
where node >nul 2>nul || goto missing_node
where npm >nul 2>nul || goto missing_node
for /f "delims=" %%V in ('node -p "require('./package.json').version"') do set "VERSION=%%V"
echo ================================================
echo BRMATCHED %VERSION% - BETA OFFLINE
 echo SOLO VS BOT + 2 JOGADORES NO MESMO PC
 echo ================================================
echo [1/4] Conferindo cartas, artes, mapas e 23 MP3...
call node scripts\verificar_beta_offline_v98.js || goto missing_assets
echo [2/4] Testando codigo do jogo...
call node scripts\testar_beta_offline_v98.js || goto failed
echo [3/4] Preparando Electron e electron-builder...
if not exist "node_modules\electron-builder\package.json" (
  call npm install --no-audit --no-fund || goto failed
)
echo [4/4] Gerando instalador Windows x64...
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
call npm run gerar-instalador || goto failed
set "TARGET=dist\BRMATCHED-Beta-Offline-%VERSION%-Setup-Windows-x64.exe"
if not exist "%TARGET%" goto missing_output
for %%F in ("%TARGET%") do echo [OK] INSTALADOR CRIADO: %%~fF
explorer "%cd%\dist"
pause
exit /b 0
:missing_assets
echo.
echo [ERRO] Copie os arquivos originais BARALHOS, HABILIDADES, LAYOUT e SONS.
echo Consulte LEIA_PRIMEIRO_BETA_V98.txt.
goto failed
:missing_node
echo [ERRO] Instale Node.js LTS para COMPILAR. O jogador nao precisa de Node.js.
goto failed
:missing_output
echo [ERRO] A compilacao terminou sem encontrar o instalador na pasta dist.
:failed
echo [ERRO] O instalador nao foi criado. Confira as mensagens acima.
pause
exit /b 1
