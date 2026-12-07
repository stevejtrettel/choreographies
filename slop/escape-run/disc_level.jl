# The new starts of one level on a whole-disc map: every start of level L in the domain whose name does not reduce to a
# coarser level (those are already in the map's base file). Takes a uniform disc from level L-1 to level L.
#   MASSES=1,2,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/disc_level.jl <level> <file under runs/>
# SAMPLE=n (environment): only n of them, a fixed random sample (seed 20261206), for timing a pilot.
# Resumes from the output file. Prints the count, the time and ms per start.
using ThreeBody, Escape, Random, Printf
include("masses.jl")
L = parse(Int, ARGS[1])
path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", ARGS[2]); mkpath(dirname(path))
names = LatticeName[]
for a in -(2^L - 1):2^L-1, b in -(2^L - 1):2^L-1
    n = reduce_name(L, a, b)
    (n.L == L && INSIDE(n)) && push!(names, n)
end
total = length(names)
if haskey(ENV, "SAMPLE")
    names = shuffle(MersenneTwister(20261206), names)[1:min(parse(Int, ENV["SAMPLE"]), total)]
    sort!(names, by = n -> (n.a, n.b))
end
t = time(); ran, had = run_many(names, path; masses = MASSES, extras = EXTRAS)
dt = time() - t
@printf("level %d: %d new starts in the domain; this run %d: ran %d (%d already there) in %.0f s, %.2f ms per start (%d threads)\n",
        L, total, length(names), ran, had, dt, 1000dt / max(ran, 1), Threads.nthreads())
