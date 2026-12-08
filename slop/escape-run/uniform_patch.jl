# A uniform patch of one level, through the runner (a finer base for subdivision inside a window).
#   julia -t <threads> --project=compute/studies/escape slop/escape-run/uniform_patch.jl <level> a0 a1 b0 b1 <file under runs/>
# Every wedge point (a, b) of that level with a0 ≤ a ≤ a1, b0 ≤ b ≤ b1.
# With MASSES=1,1,2 in the environment (masses.jl): those masses and their domain.
# SAMPLE=n in the environment: only n of them, a fixed random sample (seed 20261207), to time a pilot.
using ThreeBody, Escape, Random
include("masses.jl")
L, a0, a1, b0, b1 = parse.(Int, ARGS[1:5])
path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", ARGS[6]); mkpath(dirname(path))
names = [reduce_name(L, a, b) for a in a0:a1 for b in b0:b1 if INSIDE(reduce_name(L, a, b))]
# POINTS=<file> in the environment: only the window's points listed there ("a b" at <level> per line; dbox_points.py)
if haskey(ENV, "POINTS")
    keep = Set(reduce_name(L, parse.(Int, split(l))...) for l in eachline(ENV["POINTS"]) if !isempty(strip(l)))
    names = [n for n in names if n in keep]
end
haskey(ENV, "SAMPLE") && (names = shuffle(MersenneTwister(20261207), names)[1:min(parse(Int, ENV["SAMPLE"]), length(names))])
t = time(); ran, had = run_many(names, path; masses = MASSES, extras = EXTRAS)
dt = time() - t
println(length(names), " points: ran ", ran, ", already there ", had, ", ", round(dt, digits = 1), " s, ", round(1000dt / max(ran, 1), digits = 2), " ms per start (", Threads.nthreads(), " threads)")
