# At what stretch does double stop giving the right verdict?
#
# Every level-6 wedge start (2,110), equal masses, regularized, run until the escape rule calls a body
# (pair bound, moving outward, ε ≤ 0.1, Λ ≥ 5; compared in escape_rule.txt) or t = 1000:
#   double         Vern9 at 1e-12 carrying the two derivatives; records the stretch σ₁ at the call (plain and
#                  sideways) and the largest σ₁ seen at any step end
#   double-double  Taylor order 28 at 1e-22, no derivatives
# The comparison of the two verdicts against double's stretch is made afterwards from the saved lines.
# Not established here: that double-double is itself right where the stretch is very large.
#
#   julia --project=escape-engine escape-engine/experiments/stretch_limit.jl
#   → output/escape-engine/experiments/stretch_limit.txt

using EscapeEngine, DoubleFloats, Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
include("masses.jl")      # MASSES, TAG, level_names (MASSES=1,1,2 in the environment for other masses)
const TMAX = 1000.0

function called(y)
    for k in 1:3
        p = escape_quantities(y, MASSES, k)
        p.bound && p.radial > 0 && p.ε <= 0.1 && p.Λ >= 5 && return k
    end
    0
end

mutable struct WatchDouble
    values::Vector{Float64}
    body::Int; σ::Float64; σside::Float64; σmax::Float64
end
function (w::WatchDouble)(t, y)
    for n in 1:12; w.values[n] = value(y[n]); end
    c1, c2 = position_derivatives(y); size = largest_side(y)
    σ = stretch(c1, c2, size)[1]
    w.σmax = max(w.σmax, σ)
    k = called(w.values)
    k == 0 && return false
    s1, s2 = sideways(c1, c2, ntuple(n -> w.values[6+n], 6))
    w.body = k; w.σ = σ; w.σside = stretch(s1, s2, size)[1]
    true
end
mutable struct WatchPlain
    body::Int
end
(w::WatchPlain)(t, y) = (k = called(y); k == 0 ? false : (w.body = k; true))

function main()
    mkpath(OUT)
    names = level_names(6)
    io = open(joinpath(OUT, "stretch_limit$TAG.txt"), "w")
    println(io, "# L a b | double: status body t steps stretch_at_call sideways_at_call largest_stretch seconds | double-double: status body t steps seconds")
    vern = Vern9Method(); taylor = TaylorSeriesMethod(28)
    for (n, name) in enumerate(names)
        wd = WatchDouble(zeros(12), 0, NaN, NaN, 0.0)
        t0 = time(); rd = run_to(vern, carried(start_state(name, MASSES, Float64; derivatives = true)), MASSES, TMAX, 1e-12; observe = wd); sd = time() - t0
        wp = WatchPlain(0)
        t0 = time(); rq = run_to(taylor, start_state(name, MASSES, Double64), MASSES, TMAX, 1e-22; observe = wp); sq = time() - t0
        println(io, name.L, " ", name.a, " ", name.b, " | ", rd.status, " ", wd.body, " ", rd.t, " ", rd.steps, " ", wd.σ, " ", wd.σside, " ", wd.σmax, " ", round(sd, digits = 4),
                " | ", rq.status, " ", wp.body, " ", Float64(rq.t), " ", rq.steps, " ", round(sq, digits = 3))
        flush(io)
        n % 200 == 0 && println(n, " of ", length(names))
    end
    close(io)
end
main()
