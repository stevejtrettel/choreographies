# How many base cells would the rule split in a window, for several targets? A dry count: nothing is run.
#   [MASSES=1,1,2] julia --project=escape-engine escape-engine/experiments/window_estimate.jl <base level> a0 a1 b0 b1 <target> [<target> ...]
# The first level of new points is about 3.3 per split cell (5 per cell, shared between neighbours); later levels
# are not known until their points exist.
using EscapeEngine, Printf
import EscapeEngine: load_points, all_cells
include("masses.jl")
base = parse(Int, ARGS[1]); w = parse.(Int, ARGS[2:5]); targets = parse.(Int, ARGS[6:end])
root = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
points = load_points(joinpath(root, HAS_MASSES ? joinpath("masses" * TAG, "base.txt") : "wedge-double.txt"), base)
cells = [(a, b) for a in w[1]:w[2]-1 for b in w[3]:w[4]-1 if any(haskey(points, c) for c in ((a, b), (a + 1, b), (a, b + 1), (a + 1, b + 1)))]
inwin = [points[(a, b)] for a in w[1]:w[2] for b in w[3]:w[4] if haskey(points, (a, b))]
h = sqrt(2.0) / 2.0^base
@printf("window: %d cells, %d base points; decided %.1f%%; decided with P < 0.1 (resolved by the stretch) %.1f%%\n", length(cells), length(inwin),
    100 * count(p -> p.class > 0, inwin) / length(inwin), 100 * count(p -> p.class > 0 && h * p.sideways < 0.1, inwin) / length(inwin))
rule = RefineRule()
for T in targets
    n = count(c -> (cs = [points[x] for x in ((c[1], c[2]), (c[1] + 1, c[2]), (c[1], c[2] + 1), (c[1] + 1, c[2] + 1)) if haskey(points, x)]; split_cell(cs, base, T, rule)), cells)
    @printf("target %d: %d of %d cells split outright (%.0f%%), before strand-following\n", T, n, length(cells), 100 * n / length(cells))
end
