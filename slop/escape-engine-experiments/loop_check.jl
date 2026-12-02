# Does the run loop work with each candidate? Two bodies (masses 1, 1 and a massless third), eccentricity
# 0.5, against Kepler's equation in 256-bit. Regularized equations, chart rule on.
#
#   inside     the third body at distance 50: the pair is inside its chart for the whole run (3 periods)
#   switching  the third body at distance 6: the rule takes the pair into and out of its chart (1 period)
#   derivative the "inside" run carrying one derivative: of the final separation with respect to the
#              starting separation (which changes the energy and the period). Truth: differences of the
#              closed form in 256-bit.
#
#   julia --project=escape-engine escape-engine/experiments/loop_check.jl
#   → output/escape-engine/experiments/loop_check.txt

include(joinpath(@__DIR__, "adapters.jl"))
include(joinpath(@__DIR__, "..", "..", "compute", "test", "fast", "reference.jl"))
using Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
short(err) = replace(first(sprint(showerror, err), 100), '\n' => ' ')

"The final separation q₂ − q₁ of the orbit that starts at rest-frame apocentre distance ρ with speed v."
function separation_truth(ρ::BigFloat, v::BigFloat, t::BigFloat)
    μ = big(2.0)
    a = 1 / (2 / ρ - v^2 / μ); e = ρ / a - 1
    z = kepler_position(a, e, μ, big(pi), t, 0)
    (real(z), imag(z))
end

function main()
    mkpath(OUT)
    io = open(joinpath(OUT, "loop_check.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    setprecision(BigFloat, 256)
    masses = (1, 1, 0); a = 1; e = 0.5
    period = Float64(kepler_period(a, 2))
    say("type      case        method        steps  legs  in-chart   error")
    for (T, tol) in ((Float64, 1e-12), (Double64, 1e-24))
        for (case, distance, tend) in (("inside", 50.0, 3 * period), ("switching", 6.0, period))
            y0 = T.(two_body_state(a, e, 1, 1, pi, 0)); y0[5] = T(distance)
            q1, q2 = two_body_truth(a, e, 1, 1, big(pi), big(T(tend)), 0)
            truth = (real(q1), imag(q1), real(q2), imag(q2))
            for (label, method) in candidates()
                try
                    r = run_to(method, y0, masses, tend, tol)
                    err = Float64(maximum(abs(big(r.y[k]) - truth[k]) for k in 1:4))
                    say(@sprintf("%-9s %-11s %-12s %6d %5d %9d   %.2e   %s", T, case, label, r.steps, r.legs, r.chart_steps, err, r.status))
                catch err
                    say(@sprintf("%-9s %-11s %-12s failed: %s", T, case, label, short(err)))
                end
            end
        end

        # the derivative
        tend = 3 * period
        y0 = T.(two_body_state(a, e, 1, 1, pi, 0))
        ρ = big(y0[1]) - big(y0[3]); v = big(y0[10]) - big(y0[8])        # separation along x, speed along y
        v = abs(v); h = big(10.0)^-20
        hi = separation_truth(ρ + h, v, big(T(tend))); lo = separation_truth(ρ - h, v, big(T(tend)))
        # the start is on the negative x-axis for q₂ − q₁, so "ρ larger" moves q₁ by +½ and q₂ by −½ along x
        want = ((hi[1] - lo[1]) / (2h), (hi[2] - lo[2]) / (2h))
        say(@sprintf("%-9s derivative  truth: d(separation)/dρ = (%.6f, %.6f)", T, Float64(want[1]), Float64(want[2])))
        seeds = zeros(T, 12); seeds[1] = T(0.5); seeds[3] = T(-0.5)
        for (label, method) in candidates()
            try
                y = if method isa Own
                    [Dual(y0[k], (seeds[k],)) for k in 1:12]
                else
                    [ForwardDiff.Dual{Nothing}(y0[k], seeds[k]) for k in 1:12]
                end
                r = run_to(method, y, masses, tend, tol)
                part(x) = method isa Own ? derivs(x)[1] : ForwardDiff.partials(x)[1]
                got = (part(r.y[3]) - part(r.y[1]), part(r.y[4]) - part(r.y[2]))
                rel = Float64(max(abs(big(got[1]) - want[1]), abs(big(got[2]) - want[2])) / max(abs(want[1]), abs(want[2])))
                say(@sprintf("%-9s derivative  %-12s %6d steps   relative error %.2e   %s", T, label, r.steps, rel, r.status))
            catch err
                say(@sprintf("%-9s derivative  %-12s failed: %s", T, label, short(err)))
            end
        end
    end
    close(io)
end
main()
