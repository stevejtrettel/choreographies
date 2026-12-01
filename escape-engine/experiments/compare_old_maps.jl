# The engine against the earlier escape-maps pipeline at other masses.
#   julia -t <threads> --project=escape-engine escape-engine/experiments/compare_old_maps.jl <folder> m1 m2 m3 <sample size>
# The earlier stage-1 file output/escape-maps/<folder>/stage1/N512.jsonl has one record per pixel (i, j): code 0..2 =
# the escaping body (0-based), 3 and above = not decided by its cheap stage; stage3/N512.jsonl holds later rescues.
# Its pixel (i, j) is the lattice point (9, 2i - 511, 2j - 511); its masses are scaled to total 3 (see the brief).
# A hashed sample of its pixels is run through the runner and tallied against the old verdicts.
#   -> output/escape-engine/runs/oldmaps-<folder>.txt, output/escape-engine/experiments/compare_old_maps-<folder>.txt
using EscapeEngine, Printf
folder = ARGS[1]; raw = parse.(Float64, ARGS[2:4]); n = parse(Int, ARGS[5])
M = Tuple(raw .* (3 / sum(raw)))
root = joinpath(@__DIR__, "..", "..", "output")
old = Dict{Tuple{Int,Int},Tuple{Int,Float64}}()
for line in eachline(joinpath(root, "escape-maps", folder, "stage1", "N512.jsonl"))
    m = match(r"\"i\":(\d+),\"j\":(\d+),\"code\":(\d+),\"t\":([0-9.eE+-]+)", line); m === nothing && continue
    old[(2 * parse(Int, m[1]) - 511, 2 * parse(Int, m[2]) - 511)] = (parse(Int, m[3]), parse(Float64, m[4]))
end
rescued = Dict{Tuple{Int,Int},Int}()
p3 = joinpath(root, "escape-maps", folder, "stage3", "N512.jsonl")
if isfile(p3)
    for line in eachline(p3)
        m = match(r"\"i\":(\d+),\"j\":(\d+)", line); c = match(r"\"code\":(\d+)", line)
        (m === nothing || c === nothing) && continue
        parse(Int, c[1]) < 3 && (rescued[(2 * parse(Int, m[1]) - 511, 2 * parse(Int, m[2]) - 511)] = parse(Int, c[1]))
    end
end
keys_sorted = sort(collect(keys(old)); by = k -> hash(k, UInt(20261124)))
sample = keys_sorted[1:min(n, length(keys_sorted))]
path = joinpath(root, "escape-engine", "runs", "oldmaps-$folder.txt")
run_many([reduce_name(9, a, b) for (a, b) in sample], path; masses = M)
conf = zeros(Int, 4, 4); newonly = Dict{String,Int}(); tratio = Float64[]; resc = [0, 0, 0]
for line in eachline(path)
    startswith(line, '#') && continue
    c = split(line); length(c) >= 21 || continue
    L = parse(Int, c[1]); s = 2^(9 - L); key = (parse(Int, c[2]) * s, parse(Int, c[3]) * s)
    haskey(old, key) || continue
    oc, ot = old[key]; nb = c[4] == "escaped" ? parse(Int, c[5]) : 0
    conf[min(oc, 3)+1, nb+1] += 1
    oc < 3 && nb == oc + 1 && push!(tratio, parse(Float64, c[6]) / ot)
    if oc >= 3 && haskey(rescued, key) && nb > 0
        resc[nb == rescued[key] + 1 ? 1 : 2] += 1
    elseif oc >= 3 && nb > 0
        resc[3] += 1
    end
end
sort!(tratio)
open(joinpath(root, "escape-engine", "experiments", "compare_old_maps-$folder.txt"), "w") do io
    for out in (stdout, io)
        println(out, "masses ", raw, " scaled to ", M, "; ", length(old), " old pixels, sample ", length(sample))
        println(out, "old verdict down (body 0, 1, 2, not decided by the cheap stage); new across (not decided, body 1, 2, 3):")
        for r in 1:4; println(out, "   ", r <= 3 ? "old body $(r-1)   " : "old undecided", "  ", join(lpad.(conf[r, :], 7))); end
        agree = sum(conf[r, r+1] for r in 1:3); differ = sum(conf[1:3, 2:4]) - agree
        println(out, "both decide: same body ", agree, ", different body ", differ)
        println(out, "new decides, old cheap stage did not: old later stages agree ", resc[1], ", differ ", resc[2], ", never decided ", resc[3])
        isempty(tratio) || println(out, "escape time new / old where both agree: 1% ", round(tratio[max(1, end ÷ 100)], digits = 3), ", median ",
            round(tratio[end÷2], digits = 3), ", 99% ", round(tratio[end-end÷100], digits = 3), "   (the old t is its own stopping time, not the same event)")
    end
end
