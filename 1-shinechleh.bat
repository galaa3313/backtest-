@echo off
rem Datag shineclene. Python baihgui bol zaavar ugnu
cd /d "%~dp0"
set PYTHONUTF8=1
chcp 65001 >nul
set PY=
py -3 --version >nul 2>&1 && set PY=py -3
if not defined PY python --version >nul 2>&1 && set PY=python
if not defined PY (
  echo Python alga. Ene tushaalaar suulgaad dahin ajilluulna uu:
  echo   winget install -e --id Python.Python.3.12
  if not "%~1"=="auto" pause
  exit /b 1
)
if "%~1"=="auto" (%PY% tools\update_mse.py --auto) else (%PY% tools\update_mse.py)
if errorlevel 1 goto end
%PY% tools\build_single.py
rem Git-eer tatsan havtas bol shine datag GitHub ruu ilgeene
if exist .git (
  git add data
  git diff --cached --quiet || git commit -m "MSE data"
  git pull --rebase -q && git push
)
rem Haalttai arhiv ruu ilgeene
if exist ..\makro-archive\.git (
  pushd ..\makro-archive
  git add mse
  git diff --cached --quiet || git commit -m "MSE prices"
  git pull --rebase -q && git push
  popd
)
:end
if not "%~1"=="auto" pause
