# The equations are written once, in the restricted form (src/threebody/cartesian.jl). Taylor's fast path
# runs the code @taylorize writes from them; the general path runs the function as written. This checks
# that the two compute the same Taylor series of the solution at the same state, so a mistranslation by
# the macro cannot go unnoticed. (The series decides Taylor's step, and is the step: comparing it is
# more direct than comparing a step.)
#
# Measured when written (2026-12-02): without derivatives the two series are identical in every number
# type. With derivatives the values are identical and the derivative parts differ by rounding only (up to
# ~100 units in the last place at order 30); both are then equally close to a 213-bit series.

using Test, DoubleFloats
using ThreeBody
import ForwardDiff

@testset "taylor fast path" begin
    setprecision(BigFloat, 213)
    # the Taylor series (one vector per order) and the path taken, as the run loop's integrator has them
    function series(eq, y, order, parsed)
        i = ThreeBody.taylor_integrator(TaylorSeriesMethod(order, parsed), eq, y, 1.0, 1e-20)
        [[x[k] for x in i.cache.uT] for k in 0:order], i.cache.parse_eqs === Val(parsed)
    end
    parts(x::ForwardDiff.Dual) = (ForwardDiff.value(x), ForwardDiff.partials(x).values...)
    parts(x) = (x,)
    # for each order and each part (value, derivatives): largest difference over the components,
    # relative to the largest size of that part at that order; the worst over orders, per part
    function gaps(a, b)
        n = length(parts(a[1][1])); worst = zeros(n)
        for k in eachindex(a), p in 1:n
            s = maximum(abs(parts(x)[p]) for x in a[k]); iszero(s) && continue
            worst[p] = max(worst[p], Float64(maximum(abs(parts(a[k][m])[p] - parts(b[k][m])[p]) for m in eachindex(a[k])) / s))
        end
        worst
    end
    for (label, T, order, carry) in (("Float64", Float64, 20, identity), ("Double64", Double64, 30, identity),
                                      ("BigFloat", BigFloat, 40, identity),
                                      ("Double64 + 2 derivatives", Double64, 30, x -> ForwardDiff.Dual{Nothing}(x, x / 3, -x / 7)))
        g = Lcg2(20261202)
        paths = true; value_gap = 0.0; deriv_gap = 0.0; n = 0
        for masses in ((1, 1, 1), (1, 2, 3.5)), (s, pair) in enumerate(((1, 2), (1, 3), (2, 3), (1, 2), (1, 3), (2, 3)))
            y = random_state(g, masses, T)
            if s > 3          # the pair 1000 times closer than drawn: near a close encounter
                i, j = pair
                for d in 0:1
                    y[2j-1+d] = y[2i-1+d] + (y[2j-1+d] - y[2i-1+d]) / 1000
                end
            end
            y = carry.(y)
            c = LCPair(pair, masses, energy(y, masses))
            for (eq, u) in ((PlainEquations(T.(masses)), y), (ChartEquations(c), to_chart(y, zero(y[1]), c)))
                fast, ok1 = series(eq, u, order, true); general, ok2 = series(eq, u, order, false)
                paths &= ok1 & ok2
                d = gaps(fast, general)
                value_gap = max(value_gap, d[1]); deriv_gap = max(deriv_gap, maximum(d[2:end]; init = 0.0))
                n += 1
            end
        end
        u = Float64(eps(T))
        @test record("taylor 1", "$label: fast and general paths taken as asked, $n states", paths)
        @test record("taylor 1", "$label: values of the two series identical (order $order)", value_gap, 0.0)
        if carry !== identity
            @test record("taylor 1", "$label: derivative parts of the two series (relative, per order)", deriv_gap, 1000u)
        end
    end
end
