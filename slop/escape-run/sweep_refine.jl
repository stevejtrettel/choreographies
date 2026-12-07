# Strand-following refinement of the sweep's escapes, level 15 -> 17, tile by tile (the thin escape stripes; the
# pilot of 2026-12-06 refined the STRIP tile this way in 51 s, 21% of its level-15 cost).
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/sweep_refine.jl <first k> [last k]
# Run after the sweep has covered tile k and its neighbours. For tile k: adaptive.jl's refinement with the base = the
# tile's first-pass file plus those of the tiles around it (so its border cells have all four corners), started only
# from the tile's own cells (a0 <= a <= a1, b0 <= b <= b1 in level-15 coordinates; the cells partition the window).
# -> runs/adaptive-2-3-4-sweep-tile-<k>/ (level-16.txt, level-17.txt, finished/split lists, summary.txt).
# Resumes (adaptive.jl continues an interrupted level); stops between tiles at runs/sweep-STOP.
include("adaptive.jl")
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
dir = joinpath(runs, "masses-2-3-4", "sweep-15"); mkpath(dir)
const INPUT = joinpath(@__DIR__, "sweep-input", "2-3-4-island-A")      # plan.txt, skip13.txt (plan_sweep.py; in git)
# SWEEP_SHARE=i/n (environment): only the tiles k with k mod n == i (machine i of n; spreads island and sea tiles evenly)
const SHARE = parse.(Int, split(get(ENV, "SWEEP_SHARE", "0/1"), "/"))
mine(k) = k % SHARE[2] == SHARE[1]
plan = [parse.(Int, split(l)) for l in eachline(joinpath(INPUT, "plan.txt"))]
k0 = parse(Int, ARGS[1]); k1 = length(ARGS) >= 2 ? parse(Int, ARGS[2]) : k0
for (k, a0, a1, b0, b1) in plan
    (k0 <= k <= k1 && mine(k)) || continue
    isfile(joinpath(runs, "sweep-STOP")) && (println("STOP file found before refining tile $k"); break)
    touching = [p[1] for p in plan if p[2] <= a1 + 1 && p[3] >= a0 - 1 && p[4] <= b1 + 1 && p[5] >= b0 - 1]
    files = ["masses-2-3-4/sweep-15/tile-$j.txt" for j in touching if isfile(joinpath(dir, "tile-$j.txt"))]
    ENV["ADAPTIVE_BASE"] = join(files, ",")
    empty!(ARGS); append!(ARGS, string.([15, 17]), ["2-3-4-sweep-tile-$k"], string.([a0, a1 + 1, b0, b1 + 1]))
    println("tile $k: base = $(length(files)) tile files"); flush(stdout)
    main()
end
