# Adaptive subdivision above a uniform base level, with the stretch-guided rule of src/refine.jl.
#   julia -t <threads> --project=compute/studies/escape slop/escape-run/adaptive.jl <base> <target> <name> [a0 a1 b0 b1]
# Base data: output/escape-engine/runs/wedge-double.txt (every wedge point up to the base level).
# Optional window: only base cells (a, b) with a0 ≤ a < a1 and b0 ≤ b < b1 (base-level coordinates) are started from.
# → output/escape-engine/runs/adaptive-<name>/
#     level-<L>.txt       the runner's file of the new points of level L
#     finished-<L>.txt    cells of level L that were not split and have a colour: "a b body"
#     split-<L>.txt       cells of level L that were split: "a b"
#     summary.txt         one line per level
# A level's points are planned, the plan is printed, then they are run; rerunning continues an interrupted level.
using ThreeBody, Escape, Printf
import Escape: load_points, PointInfo
include("masses.jl")      # MASSES, TAG, INSIDE: with MASSES=1,1,2 the base is runs/masses-1-1-2/base.txt and the domain the lower half

function main()
    base = parse(Int, ARGS[1]); target = parse(Int, ARGS[2]); name = ARGS[3]
    window = length(ARGS) >= 7 ? Tuple(parse.(Int, ARGS[4:7])) : nothing
    root = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
    dir = joinpath(root, "adaptive-$name"); mkpath(dir)
    rule = haskey(ENV, "ADAPTIVE_FACTOR") ? RefineRule(factor = parse(Float64, ENV["ADAPTIVE_FACTOR"])) : RefineRule()      # ADAPTIVE_FACTOR: the rule's upper limit, for comparisons
    t0 = time()
    # ADAPTIVE_BASE=<runner file under runs/>: a different uniform base (e.g. a finer base laid over one window)
    # ADAPTIVE_BASE may list several files, comma-separated (2026-12-06: a sweep tile with its neighbours, so the cells
    # on the tile's border have all four corners).
    points = Dict{Tuple{Int,Int},PointInfo}()
    for f in split(get(ENV, "ADAPTIVE_BASE", HAS_MASSES ? joinpath("masses" * TAG, "base.txt") : "wedge-double.txt"), ",")
        load_points(joinpath(root, f), base; into = points)
    end
    # The cells with a corner among the points, as Escape.all_cells gives them (same set, same order: a, then b), but
    # found from the points instead of a scan of the whole lattice (70 s at level 15). Checked 2026-12-06: identical
    # split files on the port test window.
    N = 2^base
    cellset = Set{Tuple{Int,Int}}()
    for (a, b) in keys(points), da in (-1, 0), db in (-1, 0)
        A, B = a + da, b + db
        (-N <= A <= N - 1 && -N <= B <= N - 1) && push!(cellset, (A, B))
    end
    cells = sort!(collect(cellset))
    window === nothing || (cells = [(a, b) for (a, b) in cells if window[1] <= a < window[2] && window[3] <= b < window[4]])
    summary = open(joinpath(dir, "summary.txt"), "a")
    say(args...) = (println(args...); println(summary, args...); flush(summary); flush(stdout))
    say(@sprintf("# base %d, target %d, rule resolved %.3g factor %.3g, %d base points, %d base cells%s; loaded in %.0f s", base, target, rule.resolved,
        rule.factor, length(points), length(cells), window === nothing ? "" : " (window $(window))", time() - t0))
    # A level's first call (the cells the rule splits outright) goes through the runner into level-<L>.txt. The
    # later calls of strand-following are small and many: the level's points are kept in memory, only points not
    # yet known are run, into the small file level-<L>-follow.txt, which is appended to level-<L>.txt when the
    # level is finished (so a tiny round does not re-read a file of millions of lines).
    known = Dict{Int,Dict{Tuple{Int,Int},PointInfo}}(); rounds = Dict{Int,Int}(); followed = Dict{Int,Int}()
    main_file(level) = joinpath(dir, "level-$level.txt"); follow_file(level) = joinpath(dir, "level-$level-follow.txt")
    function merge_follow(level)
        f = follow_file(level); isfile(f) || return
        open(main_file(level), "a") do io
            for line in eachline(f); startswith(line, '#') || println(io, line); end
        end
        rm(f)
    end
    function compute(level, coords)
        if !haskey(known, level)
            delete!(known, level - 1)
            names = [reduce_name(level, a, b) for (a, b) in coords]
            say(@sprintf("level %d: %d new points planned", level, length(names)))
            t1 = time(); ran, had = run_many(names, main_file(level); masses = MASSES, extras = EXTRAS); dt = time() - t1
            say(@sprintf("level %d: ran %d (%d already in the file) in %.0f s, %.2f ms per start", level, ran, had, dt, 1000 * dt / max(1, ran)))
            known[level] = load_points(main_file(level), level)
            isfile(follow_file(level)) && load_points(follow_file(level), level; into = known[level])
            rounds[level] = 0; followed[level] = 0
        else
            missing_points = [c for c in coords if !haskey(known[level], c)]
            rounds[level] += 1; followed[level] += length(coords)
            if !isempty(missing_points)
                run_many([reduce_name(level, a, b) for (a, b) in missing_points], follow_file(level); masses = MASSES, extras = EXTRAS)
                load_points(follow_file(level), level; into = known[level])
            end
        end
        [known[level][c] for c in coords]
    end
    function report(level, splits, new_points, finished)
        open(joinpath(dir, "split-$level.txt"), "w") do io
            for (a, b) in splits; println(io, a, " ", b); end
        end
        coloured = 0
        open(joinpath(dir, "finished-$level.txt"), "w") do io
            for (a, b, colour) in finished
                colour > 0 || continue
                coloured += 1; println(io, a, " ", b, " ", colour)
            end
        end
        merge_follow(level + 1)
        say(@sprintf("level %d: %d cells split, %d finished (%d coloured), %d new points for level %d (%d of them from %d rounds of following); elapsed %.0f s",
            level, length(splits), length(finished), coloured, length(new_points), level + 1, get(followed, level + 1, 0), get(rounds, level + 1, 0), time() - t0))
    end
    refine(points, cells, base, target, compute; rule, report, inside = INSIDE, follow = !haskey(ENV, "ADAPTIVE_NOFOLLOW"))      # strands are followed across cell edges (decided 2026-11-24); ADAPTIVE_NOFOLLOW=1 turns it off
    say(@sprintf("# done in %.0f s", time() - t0))
    close(summary)
end
abspath(PROGRAM_FILE) == (@__FILE__) && main()      # (sweep_refine.jl includes this file and calls main per tile)
