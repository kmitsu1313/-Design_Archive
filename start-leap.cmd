@echo off
setlocal
call "%~dp0leap-portal-bridge\start.cmd" %*
exit /b %errorlevel%
