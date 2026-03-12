# PowerShell wrapper to run follow-ups with correct environment
# This ensures .env variables are loaded and working directory is correct

Set-Location "D:\work\finder"
& node src/run_send.js --followup --followup-days=2m --check-replies
