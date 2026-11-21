# Keep Windows from idle-sleeping while escape computations run (no settings changed).
# Holds ES_SYSTEM_REQUIRED while any julia or node computation is running; exits after
# 30 minutes with none. Stop it any time by ending this process.
#   powershell -File slop/keep-awake.ps1
Add-Type -Namespace W -Name P -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
$ES_CONTINUOUS = [uint32]"0x80000000"; $ES_SYSTEM_REQUIRED = [uint32]1
[W.P]::SetThreadExecutionState($ES_CONTINUOUS -bor $ES_SYSTEM_REQUIRED) | Out-Null
$idle = 0
while ($idle -lt 30) {
    Start-Sleep 60
    if (Get-Process julia -ErrorAction SilentlyContinue) { $idle = 0 } else { $idle++ }
}
[W.P]::SetThreadExecutionState($ES_CONTINUOUS) | Out-Null
