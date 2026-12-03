# How a run ends when its method fails (src/engine/run.jl, src/engine/integrators). A failed run ends with
# a status, :method_failed or :landing_failed, never an exception, and reports its last accepted step.
#
# Row 1 is a real failure: the plain equations (no charts) run into the collision of the straight fall
# (two unit masses from rest at separation 1; collision at tc = π/4). Rows 2 and 3 use stand-in methods
# written here, which wrap Vern9: one whose `flow` (used to land on the end time) always fails, and one
# whose steps fail after the n-th of a leg. Their last accepted state is compared, bit for bit, with a
# run stopped by an observer at that same step.
#
# Before 2026-12-03: the Taylor package threw at the collision in double; `flow` threw instead of
# reporting; and a failed run reported the state at the start of its leg (here t = 0).
#
# Bounds: row 1, the reported state against the cycloid at the reported time, as a time error (as in
# collision.jl): about 10× measured (2026-12-03), beside BOUND below. The runs stop at separations 2e-9
# (Vern9, double), 3e-16 (Vern9, double-double), 2e-7 (Taylor, both).

using Test, DoubleFloats
using ThreeBody
import ThreeBody: open_leg, advance!, elapsed, current, flow

"Vern9, but `flow` never gets there."
struct FailingFlow end
open_leg(::FailingFlow, f!, y0, tol) = open_leg(Vern9Method(), f!, y0, tol)
flow(::FailingFlow, f!, y0, Δ, tol) = nothing

"Vern9, but a leg's steps fail after the n-th."
struct FailAfter; n::Int; end
mutable struct CountedLeg{L}; leg::L; n::Int; k::Int; end
open_leg(m::FailAfter, f!, y0, tol) = CountedLeg(open_leg(Vern9Method(), f!, y0, tol), m.n, 0)
advance!(c::CountedLeg) = (c.k += 1; c.k <= c.n && advance!(c.leg))
elapsed(c::CountedLeg) = elapsed(c.leg)
current(c::CountedLeg) = current(c.leg)
flow(::FailAfter, f!, y0, Δ, tol) = flow(Vern9Method(), f!, y0, Δ, tol)

@testset "failures" begin
    setprecision(BigFloat, 256)
    two = (1, 1, 0); tc = radial_fall_time(1, 2)
    y0 = two_body_state(0.5, 1.0, 1, 1, pi, 0)                 # bodies at (±0.5, 0), at rest
    s(t) = radial_fall(1, 2, t)
    # the smallest δt (to 1%) for which the fall over [t − δt, t + δt] reaches within err of the truth at t
    function time_error(err, t)
        reach(δ) = max(abs(s(t + δ) - s(t)), abs(s(t - δ) - s(t))) / 2
        lo = big(1e-60); hi = big(1e-3)
        reach(hi) < err && return Inf
        reach(lo) >= err && return Float64(lo)
        while hi / lo > 1.01
            mid = sqrt(lo * hi); reach(mid) < err ? (lo = mid) : (hi = mid)
        end
        Float64(hi)
    end
    position_error(y, t) = maximum(abs.(big.(y[1:4]) .- (s(t) / 2, 0, -s(t) / 2, 0)))

    # row 1: the plain equations into the collision
    # measured 2026-12-03: 5.5e-14, 3.5e-24, 1.8e-13, 8.4e-26
    BOUND = Dict("Vern9 Float64" => 6e-13, "Vern9 Double64" => 4e-23, "Taylor Float64" => 2e-12, "Taylor Double64" => 9e-25)
    for (name, method, T, tol) in (("Vern9", Vern9Method(), Float64, 1e-12), ("Vern9", Vern9Method(), Double64, 1e-22),
                                   ("Taylor", TaylorSeriesMethod(28), Float64, 1e-12), ("Taylor", TaylorSeriesMethod(28), Double64, 1e-24))
        tag = "$name $T"
        r = try
            run_to(method, T.(y0), PlainEquations(T.(two)), T(1.2 * tc), tol; regularization = NoRegularization(), maxsteps = 200_000)
        catch ex
            (; status = Symbol("threw ", nameof(typeof(ex))), t = 0.0, y = T.(y0))
        end
        t = big(r.t)
        println(RESULTS[], "fail 1\t$tag: stopped at t/tc = ", Float64(t / tc), ", separation ", Float64(s(t)), ", after ", get(r, :steps, -1), " steps")
        @test record("fail 1", "$tag: plain equations into a collision: status :method_failed (got $(r.status))", r.status === :method_failed)
        # (its last step may fall just past tc: the run's own clock is off by about its error, as the next row shows)
        @test record("fail 1", "$tag: it reports its last step, at the collision: |t − tc| < 1e-6 and the bodies within 1e-6",
                     abs(t - tc) < 1e-6 && abs(r.y[1] - r.y[3]) < 1e-6)
        @test record("fail 1", "$tag: the state reported is the fall at that time (as a time error)", time_error(position_error(r.y, t), t), BOUND[tag])
    end

    # rows 2, 3: stand-in methods, in the plain chart (no charts) and in a chart (switching; the fall's
    # pair is in its chart from the start), to 0.5 tc
    tend = Float64(tc) / 2
    for (where, reg) in (("plain chart", NoRegularization()), ("chart", SwitchingLeviCivita()))
        plain = PlainEquations(Float64.(two)); y = Float64.(y0)
        stopped_at(n) = (k = Ref(0); run_to(Vern9Method(), y, plain, tend, 1e-12; regularization = reg, observe = (t, y) -> (k[] += 1; k[] == n)))

        r = run_to(FailingFlow(), y, plain, tend, 1e-12; regularization = reg)
        ref = stopped_at(r.steps - 1)
        @test record("fail 2", "$where: flow fails at the end: status :landing_failed", r.status === :landing_failed && r.legs == 1)
        @test record("fail 2", "$where: it reports the step before the end time, as a run stopped there does (bitwise)",
                     r.t < tend && r.t == ref.t && r.y == ref.y)

        r = run_to(FailAfter(5), y, plain, tend, 1e-12; regularization = reg)
        ref = stopped_at(5)
        @test record("fail 3", "$where: steps fail after the 5th: status :method_failed after 5 steps", r.status === :method_failed && r.steps == 5)
        @test record("fail 3", "$where: it reports the 5th step, as a run stopped there does (bitwise)", r.t == ref.t && r.y == ref.y && ref.status === :stopped)
    end
end
