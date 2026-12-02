# The level-6 wedge through the runner, in double with derivatives.
#   julia -t <threads> --project=escape-engine escape-engine/experiments/wedge_level6.jl <label>
#   → output/escape-engine/runs/level6-double-<label>.txt   (and the time printed)
using EscapeEngine
names = [reduce_name(6, a, b) for a in 1:63 for b in -63:-1 if in_wedge(reduce_name(6, a, b))]
path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "level6-double-$(ARGS[1]).txt")
run_many(names[1:20], joinpath(mktempdir(), "warm.txt"))           # compile before timing
t0 = time(); ran, had = run_many(names, path); dt = time() - t0
println(Threads.nthreads(), " threads: ran ", ran, " (", had, " already in the file) in ", round(dt, digits = 2), " s")
