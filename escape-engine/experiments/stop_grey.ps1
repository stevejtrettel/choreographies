# Stop the grey queue (queue_grey_all.sh) now: make the STOP file, end the queue's bash, end its julia (and children).
# Nothing is lost: each rerun resumes from its file. To go on: delete output/escape-engine/runs/grey-STOP, rerun the queue.
# julia here is juliaup's julialauncher.exe with julia.exe as its child (2026-12-06: ending only julia.exe left the
# launcher running and holding the log); both are ended, as trees.
$runs = Join-Path $PSScriptRoot "..\..\output\escape-engine\runs"
New-Item -ItemType File -Force (Join-Path $runs "grey-STOP") | Out-Null
Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'bash.exe' -and $_.CommandLine -match 'queue_grey_all' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'julia.exe', 'julialauncher.exe' -and $_.CommandLine -match 'rerun_long' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F | Out-Null }
Start-Sleep 2
$left = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'queue_grey_all|rerun_long' }
Add-Content (Join-Path $runs "grey-all.log") "stopped by stop_grey.ps1 $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
if ($left) { "still running:"; $left | Select-Object ProcessId, Name } else { "grey queue stopped; nothing left running" }
