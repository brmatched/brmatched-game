@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo ================================================
echo IMPORTAR ARTES E SONS DO BRMATCHED ORIGINAL
echo ================================================
set /p "ORIGEM=Cole o caminho COMPLETO da pasta BRmatched_App: "
set "ORIGEM=%ORIGEM:"=%"
if not exist "%ORIGEM%\index.html" goto missing
for %%P in (BARALHOS HABILIDADES LAYOUT SONS MARCADORES AUDIO IMAGENS CARTAS) do (
  if exist "%ORIGEM%\%%P\" (
    echo Copiando %%P...
    robocopy "%ORIGEM%\%%P" "%~dp0%%P" /E /R:1 /W:1 >nul
    if errorlevel 8 goto failed
  )
)
echo.
echo Recursos importados. Executando verificacao...
node scripts\verificar_beta_offline_v98.js
pause
exit /b 0
:missing
echo [ERRO] Pasta nao encontrada ou sem index.html.
pause
exit /b 1
:failed
echo [ERRO] Falha ao copiar recursos.
pause
exit /b 1
