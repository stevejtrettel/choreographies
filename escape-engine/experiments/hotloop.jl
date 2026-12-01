# Where does a step's time go? The equations function timed on its own, the number of times the integrator
# calls it per step, and the measured time per step, for Vern9 in double with and without derivatives.
#
#   julia --project=escape-engine escape-engine/experiments/hotloop.jl <label>
#   → output/escape-engine/experiments/hotloop-<label>.txt

using EscapeEngine, Printf
import ForwardDiff
import EscapeEngine: open_leg, advance!, current

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
const MASSES = (1, 1, 1)

"Nanoseconds per call of eq(dy, y): the smallest of 7 timings of a million calls."
function ns_per_call(eq, y)
    dy = similar(y); acc = zero(eltype(y))
    best = Inf
    for _ in 1:7
        t0 = time_ns()
        for _ in 1:1_000_000
            eq(dy, y); acc += dy[7]
        end
        best = min(best, (time_ns() - t0) / 1e6)
    end
    best, acc
end

struct Counting{E}
    eq::E
    n::Base.RefValue{Int}
end
(c::Counting)(dy, y) = (c.n[] += 1; c.eq(dy, y))

function per_step(eq, y0, steps)
    count = Counting(eq, Ref(0))
    leg = open_leg(Vern9Method(), count, y0, 1e-12); count.n[] = 0
    for _ in 1:steps; advance!(leg); end
    calls = count.n[] / steps
    best = Inf
    for _ in 1:7
        leg = open_leg(Vern9Method(), eq, y0, 1e-12)
        t0 = time_ns()
        for _ in 1:steps; advance!(leg); end
        best = min(best, (time_ns() - t0) / steps)
    end
    calls, best
end

function main()
    label = isempty(ARGS) ? "run" : ARGS[1]
    mkpath(OUT)
    io = open(joinpath(OUT, "hotloop-$label.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    name = ExplicitName(0.5184549847893343, -0.4495600438460656)
    say("numbers                 equations   ns per call   calls per step   ns per step   equations' share")
    for (what, y0) in (("double", start_state(name, MASSES, Float64)),
                       ("double + 2 derivatives", carried(start_state(name, MASSES, Float64; derivatives = true))))
        NT = eltype(y0)
        plain = PlainEquations(Float64.(MASSES))
        c = LCPair((2, 3), MASSES, energy(y0, MASSES))
        chart = ChartEquations(c); w0 = to_chart(y0, zero(NT), c)
        for (eqname, eq, state) in (("plain", plain, y0), ("chart", chart, w0))
            ns, _ = ns_per_call(eq, state)
            calls, step = per_step(eq, state, 300)
            say(@sprintf("%-23s %-9s %11.1f %16.2f %13.1f %17.0f%%", what, eqname, ns, calls, step, 100 * ns * calls / step))
        end
    end
    close(io)
end
main()
