# Does the engine's start map agree with the earlier escape-maps pipeline at unequal masses?
#   julia --project=escape-engine escape-engine/experiments/old_maps_startcheck.jl <folder under output/escape-maps> m1 m2 m3 [N]
# The earlier stage-1 files store the start state y0 of some pixels (i, j) of an N x N grid on [-√2, √2]².
# For each candidate pixel convention the three side lengths of the engine's start are compared with those of y0
# (side lengths do not depend on the frame). Prints the largest difference per convention.
using EscapeEngine
folder = ARGS[1]; M = Tuple(parse.(Float64, ARGS[2:4])); N = length(ARGS) >= 5 ? parse(Int, ARGS[5]) : 512
path = joinpath(@__DIR__, "..", "..", "output", "escape-maps", folder, "stage1", "N$N.jsonl")
recs = Tuple{Int,Int,Vector{Float64}}[]
for line in eachline(path)
    m = match(r"\"i\":(\d+),\"j\":(\d+).*\"y0\":\[([^\]]*)\]", line); m === nothing && continue
    push!(recs, (parse(Int, m[1]), parse(Int, m[2]), parse.(Float64, split(m[3], ","))))
    length(recs) >= 400 && break
end
sides(y) = [hypot(y[2i-1] - y[2j-1], y[2i] - y[2j]) for (i, j) in ((1, 2), (1, 3), (2, 3))]
r2 = sqrt(2.0)
conventions = Dict(
    "centre, v up"   => (i, j) -> (-r2 + (i + 0.5) * 2r2 / N, -r2 + (j + 0.5) * 2r2 / N),
    "centre, v down" => (i, j) -> (-r2 + (i + 0.5) * 2r2 / N, r2 - (j + 0.5) * 2r2 / N),
    "node, v up"     => (i, j) -> (-r2 + i * 2r2 / N, -r2 + j * 2r2 / N),
    "node, v down"   => (i, j) -> (-r2 + i * 2r2 / N, r2 - j * 2r2 / N),
    "centre, swapped, v up" => (i, j) -> (-r2 + (j + 0.5) * 2r2 / N, -r2 + (i + 0.5) * 2r2 / N),
    "centre, swapped, v down" => (i, j) -> (-r2 + (j + 0.5) * 2r2 / N, r2 - (i + 0.5) * 2r2 / N))
println(length(recs), " stored starts from ", path, ", masses ", M)
for (name, f) in sort(collect(conventions); by = first)
    worst = 0.0; bad = 0
    for (i, j, y0) in recs
        u, v = f(i, j)
        u^2 + v^2 < 2 || (bad += 1; continue)
        y = start_state(ExplicitName(u, v), M, Float64)
        worst = max(worst, maximum(abs.(sides(y) .- sides(y0))))
    end
    println(rpad(name, 26), " largest side difference ", worst, "   outside the disk: ", bad)
end
