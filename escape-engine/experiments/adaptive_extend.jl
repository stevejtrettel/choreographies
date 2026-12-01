# Continue an adaptive run to a deeper target.
#   julia -t <threads> --project=escape-engine escape-engine/experiments/adaptive_extend.jl <base> <old target> <new target> <name> [a0 a1 b0 b1]
# The run output/escape-engine/runs/adaptive-<name>/ was made from <base> to <old target> (adaptive.jl, same
# window if any). Its decisions are replayed from its files (no runs), which gives the cells and points of the
# old target level; subdivision then continues from there to the new target, with the rule's "levels left"
# counted to the new target. New levels are written into adaptive-<name>. With the environment variable
# ADAPTIVE_STAGES="13,14": the source run was made in stages with these targets; each is replayed with its own target.
# ADAPTIVE_FROM=<other name>, the levels up to the old target are read from adaptive-<other name> instead (a
# window continued from a whole-wedge run).
using EscapeEngine, Printf
import EscapeEngine: load_points, all_cells

function main()
    base = parse(Int, ARGS[1]); old = parse(Int, ARGS[2]); target = parse(Int, ARGS[3]); name = ARGS[4]
    window = length(ARGS) >= 8 ? Tuple(parse.(Int, ARGS[5:8])) : nothing
    root = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
    dir = joinpath(root, "adaptive-$name"); mkpath(dir)
    source = joinpath(root, "adaptive-" * get(ENV, "ADAPTIVE_FROM", name))      # the run whose levels up to the old target are replayed
    rule = RefineRule(); t0 = time()
    points = load_points(joinpath(root, "wedge-double.txt"), base)
    cells = all_cells(points, base)
    window === nothing || (cells = [(a, b) for (a, b) in cells if window[1] <= a < window[2] && window[3] <= b < window[4]])
    summary = open(joinpath(dir, "summary.txt"), "a")
    say(args...) = (println(args...); println(summary, args...); flush(summary); flush(stdout))
    say(@sprintf("# extending from target %d to target %d (base %d)", old, target, base))
    replayed(level, coords) = (got = load_points(joinpath(source, "level-$level.txt"), level); [got[c] for c in coords])
    # the source run may itself have been made in stages (e.g. 11 to 13, then 13 to 14): ADAPTIVE_STAGES="13,14"
    # replays each stage with the target it had, so the same cells are split as when it was run
    stages = parse.(Int, split(get(ENV, "ADAPTIVE_STAGES", string(old)), ","))
    last(stages) == old || error("the last stage must be the old target")
    from = base
    for stage in stages
        cells, points = refine(points, cells, from, stage, replayed; rule)
        from = stage
    end
    say(@sprintf("replayed to level %d: %d cells, %d points known there; %.0f s", old, length(cells), length(points), time() - t0))
    function compute(level, coords)
        path = joinpath(dir, "level-$level.txt")
        names = [reduce_name(level, a, b) for (a, b) in coords]
        say(@sprintf("level %d: %d new points planned", level, length(names)))
        t1 = time(); ran, had = run_many(names, path); dt = time() - t1
        say(@sprintf("level %d: ran %d (%d already in the file) in %.0f s, %.2f ms per start", level, ran, had, dt, 1000 * dt / max(1, ran)))
        got = load_points(path, level)
        [got[c] for c in coords]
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
        say(@sprintf("level %d: %d cells split, %d finished (%d coloured), %d new points for level %d; elapsed %.0f s", level, length(splits),
            length(finished), coloured, length(new_points), level + 1, time() - t0))
    end
    refine(points, cells, old, target, compute; rule, report)
    say(@sprintf("# extension done in %.0f s", time() - t0))
    close(summary)
end
main()
