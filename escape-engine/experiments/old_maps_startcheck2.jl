# Diagnosis: find the disk point (u, v) whose engine start has the same side lengths as a stored y0, for each
# relabelling of the bodies, and print it beside the pixel's (i, j) so the convention can be read off.
using EscapeEngine, Statistics
folder = ARGS[1]; M = Tuple(parse.(Float64, ARGS[2:4])); N = 512
path = joinpath(@__DIR__, "..", "..", "output", "escape-maps", folder, "stage1", "N$N.jsonl")
recs = Tuple{Int,Int,Vector{Float64}}[]
for line in eachline(path)
    m = match(r"\"i\":(\d+),\"j\":(\d+).*\"y0\":\[([^\]]*)\]", line); m === nothing && continue
    push!(recs, (parse(Int, m[1]), parse(Int, m[2]), parse.(Float64, split(m[3], ","))))
    length(recs) >= 12 && break
end
side(y, i, j) = hypot(y[2i-1] - y[2j-1], y[2i] - y[2j])
area(y) = ((y[3] - y[1]) * (y[6] - y[2]) - (y[5] - y[1]) * (y[4] - y[2])) / 2
for perm in ((1, 2, 3), (2, 1, 3), (1, 3, 2), (3, 2, 1), (2, 3, 1), (3, 1, 2))
    println("old bodies ", perm, " = engine bodies 1, 2, 3")
    for (i, j, y0) in recs[1:6]
        target = [side(y0, perm[1], perm[2]), side(y0, perm[1], perm[3]), side(y0, perm[2], perm[3])]
        best = (Inf, 0.0, 0.0)
        for u in -1.41:0.005:1.41, v in -1.41:0.005:1.41
            u^2 + v^2 < 1.99 || continue
            y = start_state(ExplicitName(u, v), M, Float64)
            d = maximum(abs.([side(y, 1, 2), side(y, 1, 3), side(y, 2, 3)] .- target))
            d < best[1] && (best = (d, u, v))
        end
        r2 = sqrt(2.0)
        println("   pixel (", i, ", ", j, ") = centre (", round(-r2 + (i + 0.5) * 2r2 / N, digits = 3), ", ", round(-r2 + (j + 0.5) * 2r2 / N, digits = 3),
            ")   best engine (u, v) = (", round(best[2], digits = 3), ", ", round(best[3], digits = 3), ")  miss ", round(best[1], sigdigits = 2), "  old area sign ", sign(area(y0)))
    end
end
