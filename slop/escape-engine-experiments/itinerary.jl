# EXPERIMENT (not part of the engine): labels from the run loop's step-by-step hook.
# A syzygy is a change of sign of the triangle's signed area between two step ends; its "middle" is the body
# between the other two. A run of at least 4 syzygies whose middles alternate between the same two bodies is that
# pair turning while the third is away: a pair token, with its count. The label is the sequence of pair tokens
# (adjacent repeats merged), then ">k" for the escaping body. This follows docs/plans/escape-strips.md, with
# syzygies seen only at step ends (two inside one step are missed).
#   julia -t <n> --project=escape-engine escape-engine/experiments/itinerary.jl <level> <a0> <a1> <b0> <b1> <name>
#   window in that level's lattice coordinates → output/escape-engine/experiments/itinerary-<name>.txt
#   one line per start: L a b outcome body t largest_stretch nsyzygies label   (label like 13x11,23x25,13x9,>2)
using EscapeEngine, Printf
import EscapeEngine: escaping_body, position_derivatives, largest_side, stretch
const M = (1, 1, 1)

mutable struct Itinerary
    rule::EscapeRule
    values::Vector{Float64}
    area::Float64
    middles::Vector{Int8}
    body::Int; largest::Float64; over::Bool
end
area(y) = (y[3] - y[1]) * (y[6] - y[2]) - (y[4] - y[2]) * (y[5] - y[1])
function middle(y)
    for m in 1:3
        a, b = m == 1 ? (2, 3) : m == 2 ? (1, 3) : (1, 2)
        dot = (y[2a-1] - y[2m-1]) * (y[2b-1] - y[2m-1]) + (y[2a] - y[2m]) * (y[2b] - y[2m])
        dot < 0 && return m
    end
    0
end
function (w::Itinerary)(t, y)
    for n in 1:12; w.values[n] = value(y[n]); end
    A = area(w.values)
    (A > 0) != (w.area > 0) && push!(w.middles, Int8(middle(w.values)))
    w.area = A
    c1, c2 = position_derivatives(y)
    w.largest = max(w.largest, stretch(c1, c2, largest_side(y))[1])
    if !(w.largest <= w.rule.stretch_limit); w.over = true; return true; end
    w.body = escaping_body(w.values, M, w.rule)
    w.body > 0
end

"Pair tokens from the sequence of middles: maximal runs of ≥ 4 alternating between two bodies."
function tokens(m::Vector{Int8})
    out = Tuple{Int,Int,Int}[]            # (i, j, count)
    n = length(m); k = 1
    while k < n
        i, j = m[k], m[k+1]
        if i == j || i == 0 || j == 0; k += 1; continue; end
        e = k + 1
        while e < n && m[e+1] == m[e-1]; e += 1; end
        len = e - k + 1
        if len >= 4
            p = minmax(Int(i), Int(j))
            if !isempty(out) && out[end][1:2] == p
                out[end] = (p[1], p[2], out[end][3] + len)
            else
                push!(out, (p[1], p[2], len))
            end
            k = e
        else
            k += 1
        end
    end
    out
end

function main()
    L = parse(Int, ARGS[1]); a0, a1, b0, b1 = parse.(Int, ARGS[2:5]); name = ARGS[6]
    names = [reduce_name(L, a, b) for a in a0:a1 for b in b0:b1 if in_wedge(reduce_name(L, a, b))]
    path = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments", "itinerary-$name.txt")
    lines = Vector{String}(undef, length(names))
    Threads.@threads :dynamic for n in eachindex(names)
        nm = names[n]
        w = Itinerary(EscapeRule(), zeros(12), 0.0, Int8[], 0, 0.0, false)
        y0 = carried(start_state(nm, M, Float64; derivatives = true))
        w.area = area([value(x) for x in y0])
        r = run_to(Vern9Method(), y0, M, w.rule.tmax, 1e-12; observe = w)
        outcome = r.status === :stopped ? (w.over ? "uncertain" : "escaped") : r.status === :ok ? "undecided" : "failed"
        tk = tokens(w.middles)
        label = join(["$(i)$(j)x$(c)" for (i, j, c) in tk], ",") * (outcome == "escaped" ? ",>$(w.body)" : "")
        lines[n] = @sprintf("%d %d %d %s %d %.4f %.4g %d %s", L, nm.a * 2^(L - nm.L), nm.b * 2^(L - nm.L), outcome, outcome == "escaped" ? w.body : 0, r.t, w.largest, length(w.middles), isempty(label) ? "-" : label)
    end
    write(path, join(lines, "\n") * "\n")
    println(length(names), " starts → ", path)
end
main()
