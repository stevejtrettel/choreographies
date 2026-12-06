# Run a list of lattice starts with a chosen end time (the island rerun test, 2026-12-05).
#   MASSES=... julia -t <threads> --project=escape-engine escape-engine/experiments/rerun_names.jl <list file> <tmax> <output under runs/>
# The list: lines "<tag> L a b" (island_candidates.py ...-cores.txt); the tag is ignored here.
# FREE=1 in the environment: without derivatives, so no stretch limit (an untrusted body, for whether a region is bound).
using EscapeEngine
include("masses.jl")
list, tmax, out = ARGS[1], parse(Float64, ARGS[2]), ARGS[3]
names = unique([reduce_name(parse.(Int, split(l)[2:4])...) for l in eachline(list) if !isempty(strip(l))])
path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", out); mkpath(dirname(path))
t0 = time(); ran, had = run_many(names, path; masses = MASSES, rule = EscapeRule(tmax = tmax), derivatives = !haskey(ENV, "FREE"))
println(length(names), " starts to t = ", tmax, ": ran ", ran, " (", had, " already there) in ", round(time() - t0, digits = 1), " s")
