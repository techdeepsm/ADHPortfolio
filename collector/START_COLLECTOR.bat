@echo off
cd /d "%~dp0"
title ADH Portfolio Hub collector
:loop
python adh_collector.py
echo Collector stopped, restarting in 10 seconds...
timeout /t 10 >nul
goto loop
