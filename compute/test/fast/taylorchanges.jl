# The three changes to the Taylor package (src/engine/integrators/taylor.jl, T1–T3), each with a case that
# fails without it. All runs go through run_to with the plain equations and no regularization, so they
# use the library's integrator as a run does. Truths: Kepler's equation in 256 bits (reference.jl).
#
# Measured when written (2026-12-02), with the change / without it (on a copy of the library with the
# change's line removed):
#   T1  e = 0.999 from pericentre, to t = 10⁻³: error 1.1e-17 / 4.2e4 (double), 4.9e-33 / 1.1e8 (double-double)
#   T2  double-double, landing at 8 end times: all land, error ≤ 1.3e-29 / every run stops with an error
#       ("no exact step found"), with derivatives too
#   T3  circular orbit, derivative w.r.t. the starting speed after one period, relative error:
#       2.6e-14 / 1.2e-10 (double, tol 1e-12), 1.3e-31 / 6.1e-29 (double-double, tol 1e-28)

using Test, DoubleFloats
using ThreeBody
import ForwardDiff

@testset "taylor changes" begin
    setprecision(BigFloat, 256)
    two(T) = PlainEquations(T.((1, 1, 0)))
    run(method, y0, T, tend, tol) = run_to(method, y0, two(T), tend, tol; regularization = NoRegularization())
    positions(q1, q2) = (real(q1), imag(q1), real(q2), imag(q2))
    poserr(y, q) = Float64(maximum(abs(big(value(y[k])) - q[k]) for k in 1:4))

    # T1: the first step of each leg (and of the landing) from the series. At the pericentre of an orbit of
    # eccentricity 0.999 the generic first guess is far too long, and Taylor never rejects a step.
    for (T, order, tol) in ((Float64, 20, 1e-15), (Double64, 30, 1e-28))
        y0 = T.(two_body_state(1, 0.999, 1, 1, 0, 0)); tend = T(1e-3)
        q = positions(two_body_truth(1, 0.999, 1, 1, 0, big(tend), 0)...)
        r = run(TaylorSeriesMethod(order), y0, T, tend, tol)
        @test record("taylor T1", "$T: e = 0.999 from pericentre to t = 1e-3, position error", poserr(r.y, q), 100 * tol)
    end

    # T2: landing exactly on the end time in double-double, without and with derivatives (with T3 the step
    # is a Double64 in both).
    for carry in (false, true)
        landed = true; worst = 0.0
        for tend in (Float64(2 * big(pi)), Float64(kepler_period(1, 2)), 0.7, 1.3, 2.9, 3.7, 5.1, 6.0)
            y0 = Double64.(two_body_state(1, 0.5, 1, 1, 0, 0))
            carry && (y0 = [ForwardDiff.Dual{Nothing}(x, k == 1 ? one(x) : zero(x)) for (k, x) in enumerate(y0)])
            q = positions(two_body_truth(1, 0.5, 1, 1, 0, big(Double64(tend)), 0)...)
            try
                r = run(TaylorSeriesMethod(30), y0, Double64, tend, 1e-28)
                landed &= r.status === :ok && r.t == Double64(tend)
                worst = max(worst, poserr(r.y, q))
            catch
                landed = false
            end
        end
        what = carry ? "with derivatives" : "without derivatives"
        @test record("taylor T2", "double-double $what: lands on 8 end times without error", landed)
        @test record("taylor T2", "double-double $what: position error at those times", worst, 1e-26)
    end

    # T3: with derivatives, the step rule sees the derivative parts. Two equal masses on a circular orbit;
    # the derivative with respect to the starting speed makes the orbit eccentric, and its series converges
    # more slowly than the solution's. Truth: central differences of Kepler's equation.
    μ = big(2.0)
    function relative(v::BigFloat, t::BigFloat)          # the orbit from (1, 0) with velocity (0, v)
        a = 1 / (2 - v^2 / μ); e = abs(1 / a - 1)
        v^2 > μ ? kepler_position(a, e, μ, 0, t, 0) : kepler_position(a, e, μ, big(pi), t, big(pi))
    end
    for (T, order, tol) in ((Float64, 25, 1e-12), (Double64, 30, 1e-28))
        tend = T(Float64(kepler_period(1, 2)))
        y0 = T.(two_body_state(1, 0.0, 1, 1, 0, 0))
        seeds = zeros(T, 12); seeds[8] = T(-0.5); seeds[10] = T(0.5)       # d(relative speed) = 1
        yd = [ForwardDiff.Dual{Nothing}(y0[k], seeds[k]) for k in 1:12]
        h = big(10.0)^-30; v = big(y0[10]) - big(y0[8])
        hi = relative(v + h, big(tend)) / 2; lo = relative(v - h, big(tend)) / 2       # body 2 is half the relative vector
        want = ((real(hi) - real(lo)) / (2h), (imag(hi) - imag(lo)) / (2h))
        r = run(TaylorSeriesMethod(order), yd, T, tend, tol)
        got = (ForwardDiff.partials(r.y[3])[1], ForwardDiff.partials(r.y[4])[1])
        e = Float64(max(abs(big(got[1]) - want[1]), abs(big(got[2]) - want[2])) / max(abs(want[1]), abs(want[2])))
        @test record("taylor T3", "$T: circular orbit, d(position)/d(speed) after one period (relative)", e, tol / 10)
    end
end
