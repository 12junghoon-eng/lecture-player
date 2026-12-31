@echo off
rem Upload only to github.com/12junghoon-eng with 12junghoon@gmail.com
cd /d "%~dp0"
where git >nul 2>nul || (echo Git is not installed. & pause & exit /b 1)

if not exist .git git init
git config user.name "12junghoon-eng"
git config user.email "12junghoon@gmail.com"
git config credential.https://github.com.username 12junghoon-eng
git remote remove origin >nul 2>nul
git remote add origin https://12junghoon-eng@github.com/12junghoon-eng/lecture-player.git
git add index.html README.md .gitignore tools/build_adm.py upload.bat
git commit -m "add study room web page"
git branch -M main
git push -u origin main || (echo. & echo lecture-player upload FAILED. & pause & exit /b 1)
echo lecture-player uploaded.

if not exist "..\lecture-data\courses\ADM.json" goto done
echo.
set /p ANS=Also upload ADM.json to private lecture-data? (y/n): 
if /i not "%ANS%"=="y" goto done
cd /d "%~dp0..\lecture-data"
git remote get-url origin | findstr /i "github.com/12junghoon-eng/lecture-data" >nul || (echo Unexpected remote. Stopped. & pause & exit /b 1)
git config user.name "12junghoon-eng"
git config user.email "12junghoon@gmail.com"
git config credential.https://github.com.username 12junghoon-eng
git add courses/ADM.json
git commit -m "add ADM course" -- courses/ADM.json
git push origin HEAD || (echo. & echo lecture-data upload FAILED. & pause & exit /b 1)
echo ADM.json uploaded.

:done
pause
