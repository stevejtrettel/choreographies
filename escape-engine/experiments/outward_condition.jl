# Does the "moving outward" condition of the escape rule ever change anything?
# Every level-6 wedge start, double, Vern9 at 1e-12, run until the rule calls a body or t = 1000. Counted: the
# step ends, before the call, at which some body meets the other three conditions (pair bound, ε ≤ 0.1,
# Λ ≥ 5) while moving inward; and the starts on which that happens.
#   julia --project=escape-engine escape-engine/experiments/outward_condition.jl
#   → output/escape-engine/experiments/outward_condition.txt
using EscapeEngine, Printf
const M = (1, 1, 1)
mutable struct Count; steps::Int; inward::Int; first::Float64; end
function (c::Count)(t, y)
    c.steps += 1
    for k in 1:3
        p = escape_quantities(y, M, k)
        if p.bound && p.ε <= 0.1 && p.Λ >= 5
            p.radial > 0 && return true
            c.inward += 1; isnan(c.first) && (c.first = t)
        end
    end
    false
end
function main()
    names = [reduce_name(6, a, b) for a in 1:63 for b in -63:-1 if in_wedge(reduce_name(6, a, b))]
    io = open(joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments", "outward_condition.txt"), "w")
    say(args...) = (println(args...); println(io, args...))
    total = 0; hits = 0; affected = 0
    for n in names
        c = Count(0, 0, NaN)
        run_to(Vern9Method(), start_state(n, M, Float64), M, 1000.0, 1e-12; observe = c)
        total += c.steps; hits += c.inward
        if c.inward > 0
            affected += 1
            affected <= 10 && say(@sprintf("  (%d, %d, %d): %d inward step ends, the first at t = %.3f", n.L, n.a, n.b, c.inward, c.first))
        end
    end
    say(@sprintf("%d starts, %d step ends watched. Step ends where a body met the other three conditions while moving inward: %d, on %d starts.", length(names), total, hits, affected))
    close(io)
end
main()
