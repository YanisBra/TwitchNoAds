@echo off
rem Windows : double-cliquez sur ce fichier / double-click this file
rem Une seule ligne : ce fichier peut etre remplace pendant la mise a jour
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-extension.ps1" & pause & exit /b
