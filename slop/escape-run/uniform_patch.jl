# A uniform patch of one level, through the runner (a finer base for subdivision inside a window).
#   julia -t <threads> --project=compute/studies/escape slop/escape-run/uniform_patch.jl <level> a0 a1 b0 b1 <file under runs/>
# Every wedge point (a, b) of that level with a0 ≤ a ≤ a1, b0 ≤ b ≤ b1.
# With MASSES=1,1,2 in the environment (masses.jl): those masses and their domain.
using ThreeBody, Escape
include("masses.jl")
L, a0, a1, b0, b1 = parse.(Int, ARGS[1:5])
path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", ARGS[6]); mkpath(dirname(path))
names = [reduce_name(L, a, b) for a in a0:a1 for b in b0:b1 if INSIDE(reduce_name(L, a, b))]
t = time(); ran, had = run_many(names, path; masses = MASSES, extras = EXTRAS)
println(length(names), " points: ran ", ran, ", already there ", had, ", ", round(time() - t, digits = 1), " s")
