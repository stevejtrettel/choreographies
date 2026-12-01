# The wedge at lattice level L (all points of levels ≤ L), in double with derivatives, through the runner.
# One file for all levels: points already in it are not run again.
#   julia -t <threads> --project=escape-engine escape-engine/experiments/wedge_levels.jl <L>
#   → output/escape-engine/runs/wedge-double.txt
# With MASSES=1,1,2 in the environment (see masses.jl): those masses scaled to total 3, on their own domain,
#   → output/escape-engine/runs/masses-1-1-2/base.txt
using EscapeEngine
include("masses.jl")
L = parse(Int, ARGS[1])
names = level_names(L)
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
path = HAS_MASSES ? joinpath(runs, "masses" * TAG, "base.txt") : joinpath(runs, "wedge-double.txt")
mkpath(dirname(path))
t0 = time(); ran, had = run_many(names, path; masses = MASSES); dt = time() - t0
println("level ", L, ": ", length(names), " points; ran ", ran, " (", had, " already in the file) in ", round(dt, digits = 1), " s on ", Threads.nthreads(), " threads")
