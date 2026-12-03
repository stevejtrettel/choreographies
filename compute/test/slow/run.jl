# The run loop with the two chosen integrators, in both number types.
# Truths: Kepler's equation in 256-bit (two bodies and a massless third), and, for three bodies, central
# differences of double-double runs on the plain equations (no charts), which share nothing with the chart
# machinery being tested.

using Test, DoubleFloats
using ThreeBody
import ForwardDiff

"The final separation q₂ − q₁ of the two-body orbit that starts at apocentre distance ρ with speed v."
function separation_truth(ρ::BigFloat, v::BigFloat, t::BigFloat)
    μ = big(2.0)
    a = 1 / (2 / ρ - v^2 / μ); e = ρ / a - 1
    z = kepler_position(a, e, μ, big(pi), t, 0)
    (real(z), imag(z))
end

@testset "run loop" begin
    setprecision(BigFloat, 256)
    CASES = (("Vern9", Vern9Method(), Float64, 1e-12), ("Vern9", Vern9Method(), Double64, 1e-22),
             ("Taylor", TaylorSeriesMethod(28), Float64, 1e-12), ("Taylor", TaylorSeriesMethod(28), Double64, 1e-24))
    two = (1, 1, 0); a = 1; e = 0.5
    period = Float64(kepler_period(a, 2))

    # the three-body derivative truth: d(positions)/d(u, v) at t = 6.5 for the start at the double coordinates
    # three_body_start(0, 0) (reference.jl), from plain-equation double-double runs displaced by ±h
    three = (1, 1, 1); u = 0.0; v = 0.0; t3 = 6.5
    # (order 20: at order 28 the package grinds to a halt at this start's close approach on the plain equations)
    function plain_run(uu, vv)
        r = run_to(TaylorSeriesMethod(20), three_body_start(uu, vv, Double64), PlainEquations(Double64.(three)), t3, 1e-26;
                   regularization = NoRegularization(), maxsteps = 50_000)
        r.status === :ok || error("the truth run did not finish: $(r.status)")
        r.y
    end
    function differences(h)
        J = zeros(Double64, 6, 2)
        p = plain_run(u + h, v); q = plain_run(u - h, v); r = plain_run(u, v + h); s = plain_run(u, v - h)
        for k in 1:6
            J[k, 1] = (p[k] - q[k]) / (2 * Double64(h)); J[k, 2] = (r[k] - s[k]) / (2 * Double64(h))
        end
        J
    end
    gap(A, B) = Float64(maximum(abs.(A .- B)) / maximum(abs.(B)))
    truth3 = differences(2.0^-24)
    @test record("run 4", "three-body derivative truth: step 2⁻²⁴ against 2⁻²³ (relative)", gap(differences(2.0^-23), truth3), 1e-10)

    for (name, method, T, tol) in CASES
        tag = "$name $T"

        # rows 1, 2: two bodies against the closed form; pair inside its chart, and switched in and out
        for (case, distance, tend, legs) in (("inside the chart, 3 periods", 50.0, 3 * period, 1), ("in and out of the chart, 1 period", 6.0, period, 3))
            y0 = T.(two_body_state(a, e, 1, 1, pi, 0)); y0[5] = T(distance)
            q1, q2 = two_body_truth(a, e, 1, 1, big(pi), big(T(tend)), 0)
            truth = (real(q1), imag(q1), real(q2), imag(q2))
            r = run_to(method, y0, PlainEquations(T.(two)), tend, tol; regularization = SwitchingLeviCivita())
            @test record("run 1", "$tag: two bodies, $case: status ok and $legs leg(s)", r.status === :ok && r.legs == legs)
            @test record("run 1", "$tag: two bodies, $case: position error", maximum(abs(big(r.y[k]) - truth[k]) for k in 1:4), 100 * tol)
        end

        # row 3: the plain equations through the same loop (no charts), 3 periods
        y0 = T.(two_body_state(a, e, 1, 1, pi, 0))
        q1, q2 = two_body_truth(a, e, 1, 1, big(pi), big(T(3 * period)), 0)
        r = run_to(method, y0, PlainEquations(T.(two)), 3 * period, tol; regularization = NoRegularization())
        @test record("run 3", "$tag: two bodies, no regularization: position error",
                     max(abs(big(r.y[1]) - real(q1)), abs(big(r.y[2]) - imag(q1))), 1000 * tol)
        @test record("run 3", "$tag: no regularization uses one leg and no chart steps", r.legs == 1 && r.chart_steps == 0)

        # row 2: a two-body derivative against differences of the closed form (it changes energy and period)
        tend = 3 * period
        ρ = big(y0[1]) - big(y0[3]); speed = abs(big(y0[10]) - big(y0[8])); h = big(10.0)^-20
        hi = separation_truth(ρ + h, speed, big(T(tend))); lo = separation_truth(ρ - h, speed, big(T(tend)))
        want = ((hi[1] - lo[1]) / (2h), (hi[2] - lo[2]) / (2h))
        seeds = zeros(T, 12); seeds[1] = T(0.5); seeds[3] = T(-0.5)
        r = run_to(method, [ForwardDiff.Dual{Nothing}(y0[k], seeds[k]) for k in 1:12], PlainEquations(T.(two)), tend, tol; regularization = SwitchingLeviCivita())
        part(x) = ForwardDiff.partials(x)[1]
        got = (part(r.y[3]) - part(r.y[1]), part(r.y[4]) - part(r.y[2]))
        @test record("run 2", "$tag: two-body derivative of the final separation (relative)",
                     max(abs(big(got[1]) - want[1]), abs(big(got[2]) - want[2])) / max(abs(want[1]), abs(want[2])), 1000 * tol)

        # row 4: three bodies through chart changes, derivatives against the plain-equation truth;
        # row 5: without the fixed-time correction the same comparison must fail badly
        y3 = three_body_start(u, v, T; derivatives = true)
        r = run_to(method, y3, PlainEquations(T.(three)), t3, tol; regularization = SwitchingLeviCivita())
        J = [Double64(ForwardDiff.partials(r.y[k])[d]) for k in 1:6, d in 1:2]
        @test record("run 4", "$tag: three bodies to t = 6.5: status ok, at least 5 legs", r.status === :ok && r.legs >= 5)
        @test record("run 4", "$tag: three-body derivatives through charts (relative)", gap(J, truth3), 1e-8)
        @test record("run 4", "$tag: energy at the end, |H + 1|", abs(Float64(ForwardDiff.value(energy(r.y, three)) + 1)), 1000 * tol)
        w = run_to(method, y3, PlainEquations(T.(three)), t3, tol; regularization = SwitchingLeviCivita(), fixed_time = false)
        Jw = [Double64(ForwardDiff.partials(w.y[k])[d]) for k in 1:6, d in 1:2]
        @test record("run 5", "$tag: without the fixed-time correction the derivatives are wrong by more than 1e-2", gap(Jw, truth3) > 1e-2)

        # row 7: the derivative parts an observer sees inside a chart are at fixed time: they match a run
        # landed at that same time; and without the correction they do not
        function seen_in_chart(fixed)
            out = Tuple{T,Matrix{Double64}}[]
            run_to(method, y3, PlainEquations(T.(three)), t3, tol; regularization = SwitchingLeviCivita(), fixed_time = fixed,
                   observe = (t, y) -> (smallest_side(y) < 0.02 && push!(out, (t, [Double64(ForwardDiff.partials(y[k])[d]) for k in 1:6, d in 1:2])); false))
            out
        end
        inside = seen_in_chart(true); bare = seen_in_chart(false)
        @test record("run 7", "$tag: the observer saw at least one state with two bodies within 0.02", length(inside) >= 1 && length(bare) >= 1)
        println(RESULTS[], "run 7	$tag: states seen within 0.02	", length(inside), "	without the correction	", length(bare))
        # (the uncorrected run takes different steps, so each of its states is compared at its own time)
        landed_J(t) = (l = run_to(method, y3, PlainEquations(T.(three)), t, tol; regularization = SwitchingLeviCivita()); [Double64(ForwardDiff.partials(l.y[k])[d]) for k in 1:6, d in 1:2])
        three_of(list) = [list[n] for n in unique(round.(Int, range(1, length(list), length = 3)))]
        worst = maximum(gap(J, landed_J(t)) for (t, J) in three_of(inside))
        least = minimum(gap(J, landed_J(t)) for (t, J) in three_of(bare))
        @test record("run 7", "$tag: derivatives seen inside a chart against a run landed at that time (relative)", worst, 1e-7)
        @test record("run 7", "$tag: without the correction they differ by more than 1e-3", least > 1e-3)

        # row 6: the step limit is reported, not silently exceeded
        r = run_to(method, three_body_start(u, v, T), PlainEquations(T.(three)), t3, tol; regularization = SwitchingLeviCivita(), maxsteps = 10)
        @test record("run 6", "$tag: a run stopped at its step limit says so", r.status === :too_many_steps && r.steps == 10)
    end
end
