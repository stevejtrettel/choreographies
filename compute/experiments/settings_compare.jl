# The tolerance and the end time, compared (they were NOT COMPARED until now).
# The 2,110 level-6 wedge starts in double with derivatives, at tolerances 1e-10 … 1e-14 (end time 1000) and
# at end times 250 … 4000 (tolerance 1e-12). Cost is counted in integration steps (the machine is shared).
#   julia -t 1 --project=escape-engine escape-engine/experiments/settings_compare.jl
#   → output/escape-engine/runs/settings/*.txt (runner files); scored by settings_compare.py
using EscapeEngine
include("masses.jl")      # MASSES, TAG, level_names
names = level_names(6)
dir = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "settings" * TAG)
for tol in (1e-10, 1e-11, 1e-12, 1e-13, 1e-14)
    run_many(names, joinpath(dir, "tol-$(tol).txt"); tol, masses = MASSES)
    println("tolerance ", tol, " done")
end
for tmax in (250.0, 500.0, 2000.0, 4000.0)
    run_many(names, joinpath(dir, "tmax-$(Int(tmax)).txt"); rule = EscapeRule(tmax = tmax), masses = MASSES)
    println("end time ", tmax, " done")
end
