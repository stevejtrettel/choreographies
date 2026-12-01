# The engine's subdivision against the Python replay (replay2.py), on the same uniform data: the number of
# points computed must be the same for the same rule.
#   julia --project=escape-engine escape-engine/experiments/refine_check.jl <coarse> <fine>
using EscapeEngine
import EscapeEngine: load_points, all_cells
C = parse(Int, ARGS[1]); F = parse(Int, ARGS[2])
path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "wedge-double.txt")
fine = load_points(path, F)
base = Dict{Tuple{Int,Int},PointInfo}((a >> (F - C), b >> (F - C)) => v for ((a, b), v) in fine if a % 2^(F - C) == 0 && b % 2^(F - C) == 0)
println("points at level ", F, ": ", length(fine), "; at level ", C, ": ", length(base))
for factor in (1.0, 4.0)
    computed = Ref(length(base)); coloured = Ref(0); wrong = Ref(0)
    lookup(level, coords) = (computed[] += length(coords); [fine[(a * 2^(F - level), b * 2^(F - level))] for (a, b) in coords])
    refine(copy(base), all_cells(base, C), C, F, lookup; rule = RefineRule(factor = factor))
    println("factor ", factor, ": points computed ", computed[])
end
