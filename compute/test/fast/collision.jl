# Runs through an exact collision. Two unit masses fall straight at each other from rest at separation 1
# (the third body massless, far away), collide at tc = π/4 and bounce back: in the Levi-Civita chart the
# collision is a regular point. Truth: the cycloid, radial_fall (test/fast/reference.jl, checked in
# test/fast/truths.jl). Each run lands at one of 13 times from tc − 0.01 to tc + 0.01, the double nearest
# tc among them, or after five collisions (10.5 tc).
#
# Near the collision the separation changes fast (as Δt^(2/3)), so a tiny error in a run's time is a
# large error in its positions. Row 2 therefore measures each run's error as a time: the smallest δt
# such that the run's positions lie within the truth's motion over [t − δt, t + δt]. A run is accurate
# if that time error is small, however fast the bodies move.
#
# Bounds (measured 2026-12-03, with the landing fixed): row 2, about 10× the measured time error; row 3,
# |H + 1| against (16ε + tol) U, with U = 1/r the force function: K and U are each about U, and the state
# carries rounding ε and integration error about tol. Measured 0.14, 0.15 (Vern9), 6.7e-4, 5.2e-8 (Taylor,
# which in double-double is far more accurate than its tol 1e-24).

using Test, DoubleFloats
using ThreeBody

@testset "collision" begin
    setprecision(BigFloat, 256)
    CASES = (("Vern9", Vern9Method(), Float64, 1e-12), ("Vern9", Vern9Method(), Double64, 1e-22),
             ("Taylor", TaylorSeriesMethod(28), Float64, 1e-12), ("Taylor", TaylorSeriesMethod(28), Double64, 1e-24))
    # row 2, about 10× the measured worst time error (2026-12-03): 5.7e-13, 7.2e-23, 6.2e-15, 3.1e-31
    TIME_BOUND = Dict("Vern9 Float64" => 6e-12, "Vern9 Double64" => 7e-22, "Taylor Float64" => 6e-14, "Taylor Double64" => 3e-30)
    two = (1, 1, 0); tc = radial_fall_time(1, 2)
    y0 = two_body_state(0.5, 1.0, 1, 1, pi, 0)                # bodies at (±0.5, 0), at rest

    # the smallest δt (to 1%) for which the motion over [t − δt, t + δt] reaches within err of the truth at t
    function time_error(err, t)
        s = radial_fall(1, 2, t)
        reach(δ) = max(abs(radial_fall(1, 2, t + δ) - s), abs(radial_fall(1, 2, t - δ) - s)) / 2
        lo = big(1e-60); hi = big(1e-3)
        reach(hi) < err && return Inf
        reach(lo) >= err && return Float64(lo)
        while hi / lo > 1.01
            mid = sqrt(lo * hi); reach(mid) < err ? (lo = mid) : (hi = mid)
        end
        Float64(hi)
    end

    for (name, method, T, tol) in CASES
        tag = "$name $T"
        failed = String[]; worst_time = 0.0; worst_energy = 0.0
        for tend in [[T(tc + d) for d in (-1e-2, -1e-3, -1e-4, -1e-6, -1e-8, -1e-10, 0, 1e-10, 1e-8, 1e-6, 1e-4, 1e-3, 1e-2)]; T(10.5 * tc)]
            r = try
                run_to(method, T.(y0), PlainEquations(T.(two)), tend, tol; regularization = SwitchingLeviCivita())
            catch ex
                (; status = Symbol("threw ", nameof(typeof(ex))))
            end
            label = "tc + $(round(Float64(big(tend) - tc), sigdigits = 2))"
            r.status === :ok || (push!(failed, "$label: $(r.status)"); continue)
            t = big(tend); s = radial_fall(1, 2, t)
            err = maximum(abs.(big.(r.y[1:4]) .- (s / 2, 0, -s / 2, 0)))
            worst_time = max(worst_time, time_error(err, t))
            worst_energy = max(worst_energy, Float64(abs(big(energy(r.y, two)) + 1) * s / (16 * big(eps(T)) + big(tol))))
        end
        @test record("collision 1", "$tag: all 14 runs end with status ok$(isempty(failed) ? "" : " (not: " * join(failed, "; ") * ")")", isempty(failed))
        @test record("collision 2", "$tag: worst time error of the positions, 14 runs", worst_time, TIME_BOUND[tag])
        @test record("collision 3", "$tag: worst |H + 1| / ((16ε + tol) U), 14 runs", worst_energy, 1.0)
    end
end
