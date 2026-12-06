# Which integrator? A like-for-like comparison: the same equations (plain Cartesian three-body, no
# regularization), the same starts, the same end time; each method run at several tolerances; time against
# the error actually achieved. Then: can each method carry a derivative with respect to the start?
#
#   julia --project=escape-engine escape-engine/experiments/integrators.jl
#   → output/escape-engine/experiments/integrators.txt
#
# Problems
#   kepler    two bodies (masses 1, 1, and a massless third far away), eccentricity 0.5, 3 periods.
#             Truth: Kepler's equation in 256-bit.
#   triple4   the start (6, 20, −18), equal masses, to t = 4 (before the close approach near t = 5.36).
#   triple10  the same start to t = 10 (through that close approach).
#             Truth for both: Vern9 at 1e-26 in double-double; its difference from the old Taylor code at
#             1e-28 is printed, and is the accuracy of that truth.
# Methods
#   ours DOP853   the hand-written DOP853 of src/dop853.jl
#   DP8, Vern9, Feagin12, Feagin14   explicit Runge–Kutta methods from OrdinaryDiffEq
#   IRKGL16       implicit Gauss method of order 16, package IRKGaussLegendre
#   Taylor N      the package TaylorIntegration at order N. In double-double its routine that makes
#                 "time + step" exactly representable fails; this script replaces that routine, for
#                 double-double only, by "do not step past the end".
#   old Taylor    PRE-EXISTING code, slop/julia/bench.jl: a hand-written Taylor method on the Cartesian
#                 equations, order ⌈−ln(tol)/2⌉ + 1. Its accuracy is judged here like the others.
# A run that does not reach the end time is reported as failed, not scored.
# Each timing is the smallest of three runs after a warm-up run. One thread.

using EscapeEngine, DoubleFloats, Printf
using OrdinaryDiffEq, OrdinaryDiffEqHighOrderRK, OrdinaryDiffEqFeagin, IRKGaussLegendre, TaylorIntegration
import ForwardDiff
include(joinpath(@__DIR__, "..", "..", "compute", "test", "fast", "reference.jl"))
module Old
include(joinpath(@__DIR__, "..", "..", "slop", "julia", "bench.jl"))
end

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")

# the workaround for the Taylor package in double-double (see the header)
TaylorIntegration._exact_step(t0::Double64, δt::Double64, tmax::Double64, s::Int) = s * min(s * δt, s * (tmax - t0))

"The plain number type underneath a derivative-carrying one."
plain(::Type{T}) where {T} = T
plain(::Type{ForwardDiff.Dual{G,V,N}}) where {G,V,N} = V
plain(::Type{EscapeEngine.Dual{N,V}}) where {N,V} = V

function rhs_ode!(dy, y, m, t)
    cartesian_rhs!(dy, y, m)
end
@taylorize function rhs_taylor!(dy, y, m, t)
    dx12 = y[3] - y[1]; dy12 = y[4] - y[2]
    dx13 = y[5] - y[1]; dy13 = y[6] - y[2]
    dx23 = y[5] - y[3]; dy23 = y[6] - y[4]
    i12 = (dx12^2 + dy12^2)^(-1.5)
    i13 = (dx13^2 + dy13^2)^(-1.5)
    i23 = (dx23^2 + dy23^2)^(-1.5)
    dy[1] = y[7]; dy[2] = y[8]; dy[3] = y[9]; dy[4] = y[10]; dy[5] = y[11]; dy[6] = y[12]
    dy[7] = m[2] * (dx12 * i12) + m[3] * (dx13 * i13)
    dy[8] = m[2] * (dy12 * i12) + m[3] * (dy13 * i13)
    dy[9] = m[3] * (dx23 * i23) - m[1] * (dx12 * i12)
    dy[10] = m[3] * (dy23 * i23) - m[1] * (dy12 * i12)
    dy[11] = (-m[1]) * (dx13 * i13) - m[2] * (dx23 * i23)
    dy[12] = (-m[1]) * (dy13 * i13) - m[2] * (dy23 * i23)
end

# --- each method: (state at tend, number of steps); an error if the end time is not reached ---------------

function run_ours(y0::Vector{T}, m, tend, tol) where {T}
    s = EscapeEngine.Stepper(cartesian_system(m, plain(T)), zero(T), y0, tol)
    while value(s.w) < tend
        st = EscapeEngine.step!(s)
        st === :ok || error("stopped at t = $(Float64(value(s.w))): $st")
    end
    _, _, y = EscapeEngine.land(s, tend)
    y, s.accepted
end
function run_ode(alg, y0::Vector{T}, m, tend, tol) where {T}
    B = plain(T)
    prob = ODEProblem(rhs_ode!, y0, (zero(B), B(tend)), B.(m))
    sol = solve(prob, alg; abstol = tol, reltol = tol, save_everystep = false, save_start = false, maxiters = 10^8)
    sol.t[end] == B(tend) || error("stopped at t = $(Float64(sol.t[end])) ($(sol.retcode))")
    n = try sol.stats.naccept catch; -1 end
    sol.u[end], n
end
function run_taylor(order, y0::Vector{T}, m, tend, tol) where {T}
    B = plain(T)
    sol = taylorinteg(rhs_taylor!, y0, zero(B), B(tend), order, tol, B.(collect(m)); maxsteps = 20_000)
    sol.t[end] == B(tend) || error("stopped at t = $(Float64(sol.t[end]))")
    sol.x[end, :], length(sol.t) - 1
end
function run_old(y0::Vector{T}, m, tend, tol) where {T}
    s = Old.TaylorStepper(T, y0, Float64.(collect(m)), tol; sides = false)
    Old.advance!(s, tend) || error("old Taylor stepper failed")
    copy(Old.cart(s)), Old.steps(s)
end

function timed(f)
    f()
    best = Inf; out = nothing
    for _ in 1:3
        t0 = time_ns(); out = f(); best = min(best, (time_ns() - t0) / 1e9)
    end
    best, out
end

position_error(y, truth) = Float64(maximum(abs(big(y[k]) - truth[k]) for k in 1:4))
short(err) = replace(first(sprint(showerror, err), 110), '\n' => ' ')

"The candidates, each as (label, (start, masses, end time, tolerance) -> (state, steps))."
function candidates(taylor_orders)
    list = Any[("ours DOP853", run_ours),
               ("DP8", (x, m, te, tol) -> run_ode(DP8(), x, m, te, tol)),
               ("Vern9", (x, m, te, tol) -> run_ode(Vern9(), x, m, te, tol)),
               ("Feagin12", (x, m, te, tol) -> run_ode(Feagin12(), x, m, te, tol)),
               ("Feagin14", (x, m, te, tol) -> run_ode(Feagin14(), x, m, te, tol)),
               ("IRKGL16", (x, m, te, tol) -> run_ode(IRKGL16(), x, m, te, tol))]
    for o in taylor_orders
        push!(list, ("Taylor $o", (x, m, te, tol) -> run_taylor(o, x, m, te, tol)))
    end
    push!(list, ("old Taylor", run_old))
    list
end

function main()
    mkpath(OUT)
    io = open(joinpath(OUT, "integrators.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    setprecision(BigFloat, 256)
    mk = (1, 1, 0); a = 1; e = 0.5
    mt = (1, 1, 1)
    triple(T) = start_state(reduce_name(6, 20, -18), mt, T)

    # the three-body truths, and how well two unrelated methods agree on them
    truths = Dict{Float64,Vector{BigFloat}}()
    for te in (4.0, 10.0)
        ref, _ = run_ode(Vern9(), triple(Double64), mt, te, 1e-26)
        chk, _ = run_old(triple(Double64), mt, te, 1e-28)
        truths[te] = [big(ref[k]) for k in 1:4]
        say(@sprintf("three-body truth at t = %g: Vern9 at 1e-26 and old Taylor at 1e-28 (double-double) differ by %.1e",
            te, position_error(chk, truths[te])))
    end

    for (T, tols, taylor_orders) in ((Float64, (1e-9, 1e-11, 1e-13), (12, 20, 28)), (Double64, (1e-18, 1e-22, 1e-25), (20, 28)))
        y0 = T.(two_body_state(a, e, 1, 1, pi, 0))
        tend = Float64(3 * kepler_period(a, 2)); tt = big(T(tend))
        q1, q2 = two_body_truth(a, e, 1, 1, big(pi), tt, 0)
        truth_k = [real(q1), imag(q1), real(q2), imag(q2)]
        say("\n=== $T ===")
        say("problem   method        tol      steps   seconds     error")
        for (name, x0, m, te, truth) in (("kepler", y0, mk, tend, truth_k), ("triple4", triple(T), mt, 4.0, truths[4.0]),
                                         ("triple10", triple(T), mt, 10.0, truths[10.0]))
            for (label, f) in candidates(taylor_orders), tol in tols
                try
                    sec, (y, steps) = timed(() -> f(copy(x0), m, te, tol))
                    say(@sprintf("%-9s %-12s %7.0e %7d %9.5f   %.2e", name, label, tol, steps, sec, position_error(y, truth)))
                catch err
                    say(@sprintf("%-9s %-12s %7.0e   failed: %s", name, label, tol, short(err)))
                end
            end
        end
    end

    # --- can each method carry a derivative with respect to the start? ------------------------------------
    # The kepler problem; the derivative of body 1's final x with respect to body 1's starting x.
    # Check value: a central difference of two Vern9 runs in double-double at 1e-24, start moved by ±1e-8.
    say("\n=== derivative with respect to the start (kepler; d final x₁ / d start x₁) ===")
    tend = Float64(3 * kepler_period(a, 2))
    yd = Double64.(two_body_state(a, e, 1, 1, pi, 0))
    shift(y, s) = (z = copy(y); z[1] += s; z)
    hi, _ = run_ode(Vern9(), shift(yd, Double64(1e-8)), mk, tend, 1e-24)
    lo, _ = run_ode(Vern9(), shift(yd, Double64(-1e-8)), mk, tend, 1e-24)
    check = Float64((hi[1] - lo[1]) / 2e-8)
    say(@sprintf("check value from differences: %.12f", check))
    say("type      method        carrier      result")
    for (T, tol) in ((Float64, 1e-11), (Double64, 1e-22))
        y0 = T.(two_body_state(a, e, 1, 1, pi, 0))
        for (label, f) in candidates((28,))
            try
                d = ForwardDiff.derivative(s -> f(y0 .+ s .* (1:12 .== 1), mk, tend, tol)[1][1], zero(T))
                say(@sprintf("%-9s %-12s  ForwardDiff  runs; value − check = %.1e", T, label, Float64(d) - check))
            catch err
                say(@sprintf("%-9s %-12s  ForwardDiff  failed: %s", T, label, short(err)))
            end
        end
        try   # the engine's own derivative-carrying numbers, with the engine's own integrator
            z = [EscapeEngine.Dual(y0[k], (k == 1 ? one(T) : zero(T),)) for k in 1:12]
            y, _ = run_ours(z, mk, tend, tol)
            say(@sprintf("%-9s %-12s  own Dual     runs; value − check = %.1e", T, "ours DOP853", Float64(derivs(y[1])[1]) - check))
        catch err
            say(@sprintf("%-9s %-12s  own Dual     failed: %s", T, "ours DOP853", short(err)))
        end
    end
    close(io)
end
main()
