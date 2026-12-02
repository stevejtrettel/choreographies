# Is the machine being slowed? Every few seconds, one line to a CSV: how busy the processor is, the clock speed it is
# actually running at, the limit the firmware is imposing, and the one temperature Windows lets us read.
#   pwsh slop/escape-engine-experiments/machine_watch.ps1 <minutes> [<seconds between samples, default 5>] [<name>]
# Writes output/escape-engine/runs/machine-watch-<name>.csv (appends, so a restart continues the same file).
# Stops by itself after <minutes>. Costs about one percent of one core.
# Columns:  busy = % Processor Utility (work done, 100 = all cores at nominal speed)
#           perf = % Processor Performance (clock speed as % of nominal 3.6 GHz; turbo reads above 100;
#                  22-26 was the clamped reading under full load on the night of 2026-11-24)
#           limit = % Performance Limit (the cap from firmware/Windows; 100 = none)
#           mhz = Processor Frequency;  tz00_C = ACPI zone TZ00 (a board sensor, NOT the processor core temperature)
#           julia_cores = cores' worth of processor time used by all julia processes since the last sample
param([double]$Minutes = 15, [int]$Every = 5, [string]$Name = (Get-Date -Format 'yyyy-MM-dd'))
$dir = Join-Path $PSScriptRoot '..\..\output\escape-engine\runs'
New-Item -ItemType Directory -Force $dir | Out-Null
$file = Join-Path $dir "machine-watch-$Name.csv"
if (-not (Test-Path $file)) { 'time,busy,perf,limit,mhz,tz00_C,julia_cores' | Set-Content $file }
$paths = '\Processor Information(_Total)\% Processor Utility', '\Processor Information(_Total)\% Processor Performance',
         '\Processor Information(_Total)\% Performance Limit', '\Processor Information(_Total)\Processor Frequency',
         '\Thermal Zone Information(\_TZ.TZ00)\Temperature'
$end = (Get-Date).AddMinutes($Minutes); $lastCpu = $null; $lastT = Get-Date
while ((Get-Date) -lt $end) {
    $s = (Get-Counter $paths -ErrorAction SilentlyContinue).CounterSamples
    $v = @{}; foreach ($x in $s) { $v[($x.Path -split '\\')[-1]] = $x.CookedValue }
    $cpu = (Get-Process julia -ErrorAction SilentlyContinue | Measure-Object CPU -Sum).Sum; if ($null -eq $cpu) { $cpu = 0 }
    $now = Get-Date
    $jc = if ($null -ne $lastCpu -and $cpu -ge $lastCpu) { ($cpu - $lastCpu) / ($now - $lastT).TotalSeconds } else { 0 }
    $lastCpu = $cpu; $lastT = $now
    '{0},{1:F0},{2:F0},{3:F0},{4:F0},{5:F1},{6:F1}' -f $now.ToString('yyyy-MM-dd HH:mm:ss'), $v['% processor utility'],
        $v['% processor performance'], $v['% performance limit'], $v['processor frequency'],
        ($v['temperature'] - 273.15), $jc | Add-Content $file
    Start-Sleep -Seconds $Every
}
