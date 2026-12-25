@echo off
node "%~dp0tools\deploy\deploy.mjs" %*
exit /b %errorlevel%
