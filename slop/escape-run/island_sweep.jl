# The level-15 sweep of the 2:3:4 island-A window, tile by tile, from the island outward (2026-12-06; the choices
# and their data are in the brief, "choices for the big island-A run"). Reads plan_sweep.py's files from
# slop/escape-run/sweep-input/2-3-4-island-A/ (plan.txt, skip13.txt; in git); writes to
# output/escape-engine/runs/masses-2-3-4/sweep-15/.
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/island_sweep.jl [first k] [last k]
# For each tile k of plan.txt (in its order):
#   tile-<k>.txt       every level-15 start of the tile in the domain, except those in a skipped level-13 cell (closed
#                      cell), run to t = 1000 (the map's settings)
#   tile-<k>-t1e4.txt  all its starts undecided at t = 1000, rerun to t = 1e4 (rerun_long.jl's settings). (First
#                      version: only those within 5 level-13 steps of the island, band13.txt; the pilot showed sticky
#                      whiskers out to ~30 steps and stable points far out in the sea, and the rerun of all costs
#                      +33 s on a sea tile of 144 s: changed 2026-12-06.)
#   tile-<k>-skipped.txt  the skipped starts, "a b" at level 15 (reason code 9)
# Resumes: run_many skips starts already in a file. Between steps it looks for runs/sweep-STOP and stops there.
# Log: sweep-15/log.txt, one line per step (times, counts, ms per start).
using ThreeBody, Escape, Printf
include("masses.jl")
const L = 15
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
dir = joinpath(runs, "masses-2-3-4", "sweep-15"); mkpath(dir)
const INPUT = joinpath(@__DIR__, "sweep-input", "2-3-4-island-A")      # plan.txt, skip13.txt (plan_sweep.py; in git)
stopfile = joinpath(runs, "sweep-STOP")
readpairs(f) = Set((parse(Int, x[1]), parse(Int, x[2])) for x in (split(l) for l in eachline(joinpath(INPUT, f))))
skip13 = readpairs("skip13.txt")
# SWEEP_SHARE=i/n (environment): only the tiles k with k mod n == i (machine i of n; spreads island and sea tiles evenly)
const SHARE = parse.(Int, split(get(ENV, "SWEEP_SHARE", "0/1"), "/"))
mine(k) = k % SHARE[2] == SHARE[1]
plan = [parse.(Int, split(l)) for l in eachline(joinpath(INPUT, "plan.txt"))]
logio = open(joinpath(dir, "log.txt"), "a")
say(s) = (line = Libc.strftime("%Y-%m-%d %H:%M:%S", time()) * "  " * s; println(line); println(logio, line); flush(logio); flush(stdout))

"Is the level-15 point (a, b) in a skipped level-13 cell (closed cells: a point on a cell's edge belongs to both)?"
function skipped(a, b)
    As = a % 4 == 0 ? (fld(a, 4) - 1, fld(a, 4)) : (fld(a, 4),)
    Bs = b % 4 == 0 ? (fld(b, 4) - 1, fld(b, 4)) : (fld(b, 4),)
    any((A, B) in skip13 for A in As for B in Bs)
end

first_k = length(ARGS) >= 1 ? parse(Int, ARGS[1]) : 0
last_k = length(ARGS) >= 2 ? parse(Int, ARGS[2]) : length(plan) - 1
say("sweep started: tiles $first_k..$last_k of $(length(plan)), share $(SHARE[1])/$(SHARE[2]), $(Threads.nthreads()) threads")
for (k, a0, a1, b0, b1) in plan
    (first_k <= k <= last_k && mine(k)) || continue
    isfile(stopfile) && (say("STOP file found before tile $k"); break)
    names = LatticeName[]; skips = Tuple{Int,Int}[]
    for a in a0:a1, b in b0:b1
        n = reduce_name(L, a, b); INSIDE(n) || continue
        skipped(a, b) ? push!(skips, (a, b)) : push!(names, n)
    end
    open(joinpath(dir, "tile-$k-skipped.txt"), "w") do io
        for (a, b) in skips; println(io, a, " ", b); end
    end
    t = time(); ran, had = run_many(names, joinpath(dir, "tile-$k.txt"); masses = MASSES)
    dt = time() - t
    say(@sprintf("tile %d: %d starts (%d skipped): ran %d (%d already there) in %.0f s, %.2f ms per start", k, length(names), length(skips), ran, had, dt, 1000dt / max(ran, 1)))
    isfile(stopfile) && (say("STOP file found after tile $k's first pass"); break)
    _, rows = read_results(joinpath(dir, "tile-$k.txt"))
    rerun = LatticeName[]; undecided = 0
    for r in rows
        r.outcome === :undecided || continue
        undecided += 1; push!(rerun, r.name)
    end
    t = time(); ran, had = run_many(rerun, joinpath(dir, "tile-$k-t1e4.txt"); masses = MASSES, rule = EscapeRule(tmax = 10000.0))
    dt = time() - t
    say(@sprintf("tile %d: %d undecided at 1000, %d rerun to 1e4: ran %d (%d already there) in %.0f s, %.0f ms per start", k, undecided, length(rerun), ran, had, dt, 1000dt / max(ran, 1)))
end
say("sweep ended")
close(logio)
