@echo off
rem Puts a "Scam Shield AI" icon on your desktop. Run it once (double-click).
rem If you move the project folder, run it again.
cd /d "%~dp0"
powershell -NoProfile -Command ^
  "$dir = (Get-Location).Path;" ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop 'Scam Shield AI.lnk'));" ^
  "$s.TargetPath = (Join-Path $dir 'Start Scam Shield.bat');" ^
  "$s.WorkingDirectory = $dir;" ^
  "$s.IconLocation = (Join-Path $dir 'scam-shield.ico');" ^
  "$s.WindowStyle = 7;" ^
  "$s.Description = 'Scam Shield AI - check messages and links for scams';" ^
  "$s.Save()"
if errorlevel 1 (
  echo Could not create the shortcut.
) else (
  echo Done: "Scam Shield AI" is now on your desktop. Double-click it to start the app.
)
pause
