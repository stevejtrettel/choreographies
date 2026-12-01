# Start (or resume) the overnight escape-map run (docs/plans/escape-maps.md).
#
#   pwsh slop/escape-night.ps1            start both stages, detached
#   pwsh slop/escape-night.ps1 -Stop      stop them
#
# Both stages are resumable: running this again after a stop, crash or reboot
# continues where they left off. Status and maps at any time:
#   node --experimental-strip-types slop/escape-status.ts
#
# Stage 1 (JS, double): 10 workers. Double-double (Julia): 8 threads, working
# through the grey starts as stage 1 produces them. 2 of 20 threads stay free.
# Mass ratios: ";"-separated triples. A ratio left out keeps its data but is no
# longer refined by stage 1; list it in output/<out>/paused.txt to stop double-double on it too.
param([switch]$Stop, [string]$Out = "escape-maps", [int]$Workers = 10, [int]$Threads = 8,
      [string]$Masses = "1,1,1;1,1.1,1.21;1,1.25,1.5625;1,1.5,2.25;1,2,4;1,10,100")

$repo = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $repo "output\$Out"
New-Item -ItemType Directory -Force $dir | Out-Null
$pids = Join-Path $dir "pids.txt"

if ($Stop) {
    if (Test-Path $pids) {
        foreach ($p in Get-Content $pids) {
            # julia.exe from the Store is a launcher; the work runs in its child process.
            Get-CimInstance Win32_Process -Filter "ParentProcessId = $p" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; "stopped child $($_.ProcessId)" }
            try { Stop-Process -Id ([int]$p) -Force -ErrorAction Stop; "stopped $p" } catch { "not running: $p" }
        }
        Remove-Item $pids
    } else { "no pids file: nothing to stop" }
    return
}
if (Test-Path $pids) {
    $alive = Get-Content $pids | Where-Object { Get-Process -Id ([int]$_) -ErrorAction SilentlyContinue }
    if ($alive) { "already running (pids $($alive -join ', ')); use -Stop first"; return }
}

$julia = Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps\julia.exe"
$s1 = Start-Process -PassThru -WindowStyle Hidden -WorkingDirectory $repo -FilePath "node" `
    -ArgumentList "--experimental-strip-types", "--no-warnings", "slop/escape-sphere.ts", "--levels=64,128,256,512", "--out=$Out", "--workers=$Workers", "--masses=$Masses" `
    -RedirectStandardOutput (Join-Path $dir "stage1.out") -RedirectStandardError (Join-Path $dir "stage1.err")
$s3 = Start-Process -PassThru -WindowStyle Hidden -WorkingDirectory $repo -FilePath $julia `
    -ArgumentList "-t", "$Threads", "slop/julia/escape-dd.jl", $Out `
    -RedirectStandardOutput (Join-Path $dir "stage3.out") -RedirectStandardError (Join-Path $dir "stage3.err")
Set-Content $pids @($s1.Id, $s3.Id)
"started stage 1 (pid $($s1.Id)) and double-double (pid $($s3.Id)); logs in $dir"
