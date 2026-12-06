# A small check of the run loop with the main configuration (Vern9, double), against Kepler's equation.
# The full set, for both integrators in both number types and with derivatives, is test/slow/run.jl.
#
# Bounds (measured 2026-12-03): about 10× the measured position error, as in test/slow/run.jl.

using Test
using ThreeBody

@testset "run loop (small)" begin
    setprecision(BigFloat, 256)
    two = (1, 1, 0); a = 1; e = 0.5; tol = 1e-12
    period = Float64(kepler_period(a, 2))
    for (case, distance, tend, legs) in (("inside the chart, 3 periods", 50.0, 3 * period, 1), ("in and out of the chart, 1 period", 6.0, period, 3))
        y0 = Float64.(two_body_state(a, e, 1, 1, pi, 0)); y0[5] = distance
        q1, q2 = two_body_truth(a, e, 1, 1, big(pi), big(tend), 0)
        truth = (real(q1), imag(q1), real(q2), imag(q2))
        r = run_to(Vern9Method(), y0, PlainEquations(Float64.(two)), tend, tol; regularization = SwitchingLeviCivita())
        bound = legs == 1 ? 1e-12 : 1e-11                          # measured 8.8e-14 inside, 6.9e-13 in and out
        @test record("loop 1", "Vern9 double: two bodies, $case: status ok and $legs leg(s)", r.status === :ok && r.legs == legs)
        @test record("loop 1", "Vern9 double: two bodies, $case: position error", maximum(abs(big(r.y[k]) - truth[k]) for k in 1:4), bound)
    end

    # watching a run: three bodies through chart changes (three_body_start in reference.jl)
    three = (1, 1, 1); y0 = three_body_start(0.0, 0.0, Float64); tend = 6.5
    plain = run_to(Vern9Method(), y0, PlainEquations(Float64.(three)), tend, tol; regularization = SwitchingLeviCivita())
    times = Float64[]
    watched = run_to(Vern9Method(), y0, PlainEquations(Float64.(three)), tend, tol; regularization = SwitchingLeviCivita(), observe = (t, y) -> (push!(times, t); false))
    @test record("loop 2", "an observer that never stops changes nothing, in any bit", watched.y == plain.y && watched.steps == plain.steps && watched.legs == plain.legs)
    @test record("loop 2", "it is called once per step except the last, which lands", length(times) == plain.steps - 1)
    @test record("loop 2", "its times increase and stay below the end time", issorted(times; lt = <=) && times[end] < tend)

    seen = Float64[]; seen_t = Ref(0.0); calls = Ref(0)
    r = run_to(Vern9Method(), y0, PlainEquations(Float64.(three)), tend, tol; regularization = SwitchingLeviCivita(), observe = (t, y) -> (calls[] += 1; t >= 3.0 ? (copyto!(resize!(seen, 12), y); seen_t[] = t; true) : false))
    @test record("loop 3", "stopping in the plain chart: status, time, state and step count are those the observer saw",
                 r.status === :stopped && r.t == seen_t[] && r.y == seen && r.steps == calls[] && r.t >= 3.0 && r.t < tend)

    empty!(seen)
    r = run_to(Vern9Method(), y0, PlainEquations(Float64.(three)), tend, tol; regularization = SwitchingLeviCivita(), observe = (t, y) -> smallest_side(y) < 0.01 ? (copyto!(resize!(seen, 12), y); seen_t[] = t; true) : false)
    @test record("loop 3", "stopping inside a chart: the same, and chart steps were taken",
                 r.status === :stopped && r.t == seen_t[] && r.y == seen && r.chart_steps > 0 && smallest_side(r.y) < 0.01)
end
