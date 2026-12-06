# The mirror symmetry as a test. With m1 = m2, the start (u, -v) is the start (u, v) with bodies 1 and 2 swapped:
# same escape time, escaping body swapped. Runs the mirror images (L, a, -b) of every wedge point up to a level
# and compares with the wedge results already in wedge-double.txt (equal masses).
#   julia -t <threads> --project=escape-engine escape-engine/experiments/mirror_check.jl <level>
#   -> output/escape-engine/runs/mirror-<level>.txt, output/escape-engine/experiments/mirror_check-<level>.txt
using EscapeEngine, Printf
level = parse(Int, ARGS[1])
root = joinpath(@__DIR__, "..", "..", "output", "escape-engine")
orig = Dict{Tuple{Int,Int,Int},Tuple{String,Int,Float64,Float64}}()
for line in eachline(joinpath(root, "runs", "wedge-double.txt"))
    startswith(line, '#') && continue
    c = split(line); length(c) >= 21 || continue
    L = parse(Int, c[1]); L <= level || continue
    orig[(L, parse(Int, c[2]), parse(Int, c[3]))] = (String(c[4]), parse(Int, c[5]), parse(Float64, c[6]), parse(Float64, c[15]))
end
names = [reduce_name(L, a, -b) for (L, a, b) in sort(collect(keys(orig)))]
path = joinpath(root, "runs", "mirror-$level.txt")
run_many(names, path)
swap = (0, 2, 1, 3)                                   # body 0 (none) stays; 1 <-> 2; 3 stays
tally = Dict{String,Int}(); worst_t = 0.0; lines = String[]
for line in eachline(path)
    startswith(line, '#') && continue
    c = split(line); length(c) >= 21 || continue
    o = orig[(parse(Int, c[1]), parse(Int, c[2]), -parse(Int, c[3]))]
    out = String(c[4]); body = parse(Int, c[5]); t = parse(Float64, c[6])
    kind = if o[1] == "escaped" && out == "escaped"
        body == swap[o[2]+1] ? (global worst_t = max(worst_t, abs(t - o[3])); "both escaped, bodies swapped as required") : "both escaped, WRONG BODY"
    elseif o[1] == out
        "both " * out
    else
        "outcomes differ: " * o[1] * " / " * out
    end
    tally[kind] = get(tally, kind, 0) + 1
    occursin("WRONG", kind) && length(lines) < 20 && push!(lines, @sprintf("   %s: original body %d t %.3f largest stretch %.3g; mirror body %d t %.3f", c[1] * " " * c[2] * " " * c[3], o[2], o[3], o[4], body, t))
end
open(joinpath(root, "experiments", "mirror_check-$level.txt"), "w") do io
    for out in (stdout, io)
        println(out, "mirror check, equal masses, wedge points up to level ", level, ": ", length(names), " pairs")
        for (k, v) in sort(collect(tally); by = last, rev = true); println(out, "   ", rpad(k, 48), v); end
        println(out, "   largest difference in escape time where the bodies match: ", worst_t)
        foreach(l -> println(out, l), lines)
    end
end
