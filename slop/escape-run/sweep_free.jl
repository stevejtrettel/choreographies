# The chaotic starts of sweep tiles, run on without the stretch limit to a long end time, to tell chaotic-escape from
# chaotic-bound (Steve, 2026-12-06: colour "chaotic bounded" and "chaotic escape" apart).
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/sweep_free.jl <tmax> <first k> [last k]
# For each tile k: every start whose final verdict (tile-<k>.txt, then tile-<k>-t1e4.txt) is :uncertain (stopped at the
# stretch limit) is run again in double WITHOUT derivatives to tmax -> tile-<k>-free.txt (settings line:
# derivatives=false). Outcome escaped (with body and time) or undecided (still bound at tmax).
# NOT A VERDICT per start: past the stretch limit the single start is not reproducible (the render's kicked copies,
# 2026-12-06: ~10% of chaotic starts flip by 10,000 crossings); the escape time and the fraction bound over a region
# are what is meaningful. tmax 2e4 is about 2,000 crossings of the brake section (the render's "bound").
# Resumes from the files; stops between tiles at runs/sweep-STOP.
using ThreeBody, Escape, Printf
include("masses.jl")
tmax = parse(Float64, ARGS[1]); k0 = parse(Int, ARGS[2]); k1 = length(ARGS) >= 3 ? parse(Int, ARGS[3]) : k0
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
dir = joinpath(runs, "masses-2-3-4", "sweep-15"); mkpath(dir)
const INPUT = joinpath(@__DIR__, "sweep-input", "2-3-4-island-A")      # plan.txt, skip13.txt (plan_sweep.py; in git)
logio = open(joinpath(dir, "log.txt"), "a")
say(s) = (line = Libc.strftime("%Y-%m-%d %H:%M:%S", time()) * "  " * s; println(line); println(logio, line); flush(logio); flush(stdout))
# SWEEP_SHARE=i/n (environment): only the tiles k with k mod n == i (machine i of n; spreads island and sea tiles evenly)
const SHARE = parse.(Int, split(get(ENV, "SWEEP_SHARE", "0/1"), "/"))
mine(k) = k % SHARE[2] == SHARE[1]
plan = [parse.(Int, split(l)) for l in eachline(joinpath(INPUT, "plan.txt"))]
for (k, _...) in plan
    (k0 <= k <= k1 && mine(k)) || continue
    isfile(joinpath(runs, "sweep-STOP")) && (say("STOP file found before free tile $k"); break)
    final = Dict{LatticeName,Symbol}()
    for f in ("tile-$k.txt", "tile-$k-t1e4.txt")
        p = joinpath(dir, f); isfile(p) || continue
        for r in read_results(p)[2]; final[r.name] = r.outcome; end
    end
    isempty(final) && continue
    names = sort([n for (n, o) in final if o === :uncertain], by = n -> (n.L, n.a, n.b))
    t = time(); ran, had = run_many(names, joinpath(dir, "tile-$k-free.txt"); masses = MASSES, derivatives = false, rule = EscapeRule(tmax = tmax))
    dt = time() - t
    say(@sprintf("free tile %d: %d chaotic starts run on to t = %g without the stretch limit: ran %d (%d already there) in %.0f s, %.1f ms per start",
                 k, length(names), tmax, ran, had, dt, 1000dt / max(ran, 1)))
end
close(logio)
