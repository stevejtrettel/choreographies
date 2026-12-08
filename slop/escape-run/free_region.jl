# The chaotic starts of a region, run on without the stretch limit to a long end time (as sweep_free.jl does for sweep
# tiles; for regions computed by uniform_patch.jl + rerun_long.jl, Steve 2026-12-07: the mini-island zoom).
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/free_region.jl <tmax> <output under runs/> <source under runs/> [<source> ...]
# A start's final verdict is its last line in the sources, read in order (the map, then its 1e4 rerun); every start
# whose final verdict is :uncertain (stopped at the stretch limit) is run again in double WITHOUT derivatives to tmax.
# Outcome escaped (body, time) or undecided (still bound at tmax). Per start not a verdict (past the stretch limit:
# not reproducible across CPUs); the fraction bound over a region is. Resumes from the output file.
using ThreeBody, Escape, Printf
include("masses.jl")
tmax = parse(Float64, ARGS[1]); runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
final = Dict{LatticeName,Symbol}()
for s in ARGS[3:end]
    for r in read_results(joinpath(runs, s))[2]; final[r.name] = r.outcome; end
end
names = sort([n for (n, o) in final if o === :uncertain], by = n -> (n.L, n.a, n.b))
t = time(); ran, had = run_many(names, joinpath(runs, ARGS[2]); masses = MASSES, derivatives = false, rule = EscapeRule(tmax = tmax))
dt = time() - t
@printf("%d chaotic starts run on to t = %g without the stretch limit: ran %d (%d already there) in %.0f s, %.1f ms per start\n",
        length(names), tmax, ran, had, dt, 1000dt / max(ran, 1))
