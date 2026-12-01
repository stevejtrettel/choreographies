# Are the cells the subdivision rule colours really that colour inside?
# From output/escape-engine/runs/adaptive-<name>/finished-<L>.txt (cells finished with a colour), a hashed sample of
# cells per level; for each, its centre (a point of level L+1 that was never computed) is run and compared.
#   julia -t 1 --project=escape-engine escape-engine/experiments/cell_check.jl <name> <cells per level> <levels...>
#   → output/escape-engine/experiments/cell_check-<name>.txt
using EscapeEngine, Printf
include("masses.jl")      # MASSES=1,1,2 in the environment for other masses
const M = MASSES
name = ARGS[1]; per = parse(Int, ARGS[2]); levels = parse.(Int, ARGS[3:end])
dir = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "adaptive-$name")
out = String[]
for L in levels
    cells = [Tuple(parse.(Int, split(l))) for l in eachline(joinpath(dir, "finished-$L.txt"))]
    sort!(cells; by = c -> hash(c, UInt(L)))
    sample = cells[1:min(per, length(cells))]
    same = 0; other = 0; undecided = 0; outside = 0; lines = String[]
    for (a, b, colour) in sample
        n = reduce_name(L + 1, 2a + 1, 2b + 1)
        if !INSIDE(n)                       # a cell on the wedge's edge: its centre is not a start
            outside += 1; continue
        end
        r = decide(Vern9Method(), carried(start_state(n, M, Float64; derivatives = true)), M, 1e-12)
        if r.outcome === :escaped && r.body == colour
            same += 1
        elseif r.outcome === :escaped
            other += 1; push!(lines, @sprintf("   level %d cell (%d, %d) coloured %d: centre escaped with body %d", L, a, b, colour, r.body))
        else
            undecided += 1; push!(lines, @sprintf("   level %d cell (%d, %d) coloured %d: centre %s (largest stretch %.3g)", L, a, b, colour, r.outcome, r.largest_stretch))
        end
    end
    push!(out, @sprintf("level %d: %d coloured cells, %d sampled: centre has the same body %d, another body %d, not decided %d, outside the wedge %d", L, length(cells), length(sample), same, other, undecided, outside))
    append!(out, lines[1:min(8, length(lines))])
    println(out[end - min(8, length(lines))])
end
write(joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments", "cell_check-$name.txt"), join(out, "\n") * "\n")
foreach(println, out)
