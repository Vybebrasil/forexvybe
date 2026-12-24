@echo off
title ForexVybe
REM Inicia o ForexVybe. Se ele ja estiver ligado, so abre a pagina.
REM Tudo roda neste PC; o MacBook (ou celular) so abre o link no navegador.
REM FOREXLIN_SEM_PAGINA=1 liga sem abrir o navegador.
cd /d "%~dp0"
if not defined FOREXLIN_SEM_PAGINA start "" /min powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\abrir_pagina.ps1"
netstat -ano -p TCP | findstr /R /C:":8710 .*0\.0\.0\.0:0 " >nul && exit /b 0
".venv\Scripts\python.exe" -X utf8 -m scripts.links
".venv\Scripts\python.exe" -X utf8 -m uvicorn backend.app:app --host 0.0.0.0 --port 8710
