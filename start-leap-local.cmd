@echo off
setlocal
call "%~dp0leap-portal-bridge\start.cmd" --local %*
exit /b %errorlevel%
