# The frequency pass of the sweep, tile by tile: every start of tile k that was undecided at t = 1000 (the starts of
# tile-<k>-t1e4.txt) through frequencies.jl at 2,000 crossings (2026-12-06: drift at 500 crossings correlates only
# 0.55 with drift at 2,000, so tori need 2,000). -> tile-<k>-freq.txt: nuIn, nuTr, amplitudes, drift ("diffusion",
# log10 of the change of nu between the halves; torus: < -7), the section escape (a side past 20x the start's,
# which also marks long excursions that the runner calls undecided), and three Newton seeds.
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/sweep_freq.jl <first k> [last k]
# Resumes; stops between tiles at runs/sweep-STOP.
include("frequencies.jl")
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
dir = joinpath(runs, "masses-2-3-4", "sweep-15")
const INPUT = joinpath(@__DIR__, "sweep-input", "2-3-4-island-A")
# SWEEP_SHARE=i/n (environment): only the tiles k with k mod n == i (machine i of n; spreads island and sea tiles evenly)
const SHARE = parse.(Int, split(get(ENV, "SWEEP_SHARE", "0/1"), "/"))
mine(k) = k % SHARE[2] == SHARE[1]
plan = [parse.(Int, split(l)) for l in eachline(joinpath(INPUT, "plan.txt"))]
k0 = parse(Int, ARGS[1]); k1 = length(ARGS) >= 2 ? parse(Int, ARGS[2]) : k0
logio = open(joinpath(dir, "log.txt"), "a")
say(s) = (line = Libc.strftime("%Y-%m-%d %H:%M:%S", time()) * "  " * s; println(line); println(logio, line); flush(logio); flush(stdout))
for (k, _...) in plan
    (k0 <= k <= k1 && mine(k)) || continue
    isfile(joinpath(runs, "sweep-STOP")) && (say("STOP file found before frequency tile $k"); break)
    src = joinpath(dir, "tile-$k-t1e4.txt"); isfile(src) || continue
    jobs = Tuple{String,Any}[]
    for r in read_results(src)[2]
        push!(jobs, (join([r.name.L, r.name.a, r.name.b], " "), r.name))
    end
    n, dt = run_jobs(jobs, joinpath(dir, "tile-$k-freq.txt"), 2000)
    say(@sprintf("frequency tile %d: %d starts at 2000 crossings: ran %d in %.0f s, %.0f ms per start", k, length(jobs), n, dt, 1000dt / max(n, 1)))
end
close(logio)
