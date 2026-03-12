@echo off
cd /d D:\work\finder
node src/run_send.js --followup --followup-days=2d --check-replies
exit /b %errorlevel%
