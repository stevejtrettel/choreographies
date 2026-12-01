# Pilot: time per real start for each candidate integrator, on the real (regularized) equations.
#
# Starts: 8 points of today's segment (output/escape-engine/experiments/pilot_starts.txt), chosen at fixed
# percentiles of the end time the experimental kernel recorded for them, plus one that ran to its cap.
# Each run goes to that recorded end time (a stand-in stopping rule: it only fixes how long a run is).
#
# Truth for each start: Vern9 through the loop (regularized) at 1e-26 and the old Taylor code
# (slop/julia/bench.jl, plain equations) at 1e-28, both double-double. Their disagreement is printed;
# position errors below are against the Vern9 run and mean nothing below that disagreement.
#
# Rows: status, accepted steps, legs, seconds, |energy + 1|, position error relative to the triangle's
# size at the end, and (when derivatives are carried) the largest derivative of a position.
# Double: smallest of three timings after a warm-up. Double-double: one timing after a warm-up elsewhere.
# One thread.
#
#   julia --project=escape-engine escape-engine/experiments/pilot.jl
#   → output/escape-engine/experiments/pilot.txt

include(joinpath(@__DIR__, "adapters.jl"))
module Old
include(joinpath(@__DIR__, "..", "..", "slop", "julia", "bench.jl"))
end
using Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
const MASSES = (1, 1, 1)
short(err) = replace(first(sprint(showerror, err), 90), '\n' => ' ')

plain_values(y) = [x isa ForwardDiff.Dual ? ForwardDiff.value(x) : value(x) for x in y]
largest_derivative(y) = maximum(x isa ForwardDiff.Dual ? maximum(abs, ForwardDiff.partials(x)) : maximum(abs, derivs(x)) for x in y[1:6])
function triangle_size(y)
    d(i, j) = sqrt(Float64((y[2j-1] - y[2i-1])^2 + (y[2j] - y[2i])^2))
    max(d(1, 2), d(1, 3), d(2, 3))
end
position_error(y, truth) = Float64(maximum(abs(Double64(y[k]) - truth[k]) for k in 1:6)) / triangle_size(truth)

function start(u, v, ::Type{T}, method, derivatives) where {T}
    y0 = start_state(ExplicitName(u, v), MASSES, T; derivatives)
    (derivatives && !(method isa Own)) ? [ForwardDiff.Dual{Nothing}(value(x), derivs(x)...) for x in y0] : y0
end
function old_taylor(u, v, tend, tol)
    s = Old.TaylorStepper(Double64, start_state(ExplicitName(u, v), MASSES, Double64), [1.0, 1.0, 1.0], tol; sides = false)
    Old.advance!(s, tend) || error("old Taylor stepper failed")
    (; status = :ok, y = copy(Old.cart(s)), steps = Old.steps(s), legs = 1)
end

loop_methods() = [("ours DOP853", Own()), ("DP8", Lib(DP8(), "DP8")), ("Vern9", Lib(Vern9(), "Vern9")),
                  ("Feagin12", Lib(Feagin12(), "Feagin12")), ("Taylor 20", TaylorLib(20, true)), ("Taylor 28", TaylorLib(28, true))]

function main()
    mkpath(OUT)
    io = open(joinpath(OUT, "pilot.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    starts = [(parse(Int, f[1]), parse(Float64, f[2]), parse(Float64, f[3]), parse(Float64, f[4]), f[5])
              for f in split.(readlines(joinpath(OUT, "pilot_starts.txt")))]

    # what opening one leg costs each method (plain equations, the first start)
    say("=== cost of opening one leg, microseconds (smallest of 50) ===")
    for T in (Float64, Double64), (label, method) in loop_methods()
        y0 = start(starts[1][2], starts[1][3], T, method, false)
        eq = PlainEquations(T.(MASSES)); tol = T === Float64 ? 1e-12 : 1e-24
        open_leg(method, eq, y0, tol)
        best = minimum((t0 = time_ns(); open_leg(method, eq, y0, tol); (time_ns() - t0) / 1e3) for _ in 1:50)
        say(@sprintf("%-9s %-12s %9.1f", T, label, best))
    end

    # truths
    say("\n=== truth: two unrelated double-double runs per start ===")
    say("start   end time   Vern9 regularized (s, steps, legs)   old Taylor plain (s, steps)   disagreement (relative to size)")
    truths = Dict{Int,Vector{Double64}}()
    run_to(Lib(Vern9(), "Vern9"), start(starts[1][2], starts[1][3], Double64, Own(), false), MASSES, 2.0, 1e-26); old_taylor(starts[1][2], starts[1][3], 2.0, 1e-28)
    for (i, u, v, tend, kind) in starts
        try
            t0 = time(); a = run_to(Lib(Vern9(), "Vern9"), start(u, v, Double64, Own(), false), MASSES, tend, 1e-26); ta = time() - t0
            a.status === :ok || error("Vern9 truth: $(a.status)")
            truths[i] = a.y
            line = @sprintf("%5d %10.2f   %8.2f %8d %5d", i, tend, ta, a.steps, a.legs)
            try
                t0 = time(); b = old_taylor(u, v, tend, 1e-28); tb = time() - t0
                line *= @sprintf("        %8.2f %8d        %.2e", tb, b.steps, position_error(b.y, a.y))
            catch err
                line *= "        old Taylor failed: " * short(err)
            end
            say(line)
        catch err
            say(@sprintf("%5d %10.2f   failed: %s", i, tend, short(err)))
        end
    end

    header = "start   end time  type      derivs  method        tol     status   steps  legs    seconds    |E+1|     pos error   largest derivative"
    function row(i, tend, T, derivatives, label, tol, runner, repeats)
        try
            # repeats = 0: one timed run (the code is already compiled); otherwise a warm-up, then the smallest of `repeats`
            t0 = time_ns(); r = runner(); best = (time_ns() - t0) / 1e9
            for n in 1:repeats
                t0 = time_ns(); r = runner(); dt = (time_ns() - t0) / 1e9
                best = n == 1 ? dt : min(best, dt)
            end
            yv = plain_values(r.y)
            perr = haskey(truths, i) ? position_error(yv, truths[i]) : NaN
            big = derivatives ? Float64(largest_derivative(r.y)) : NaN
            say(@sprintf("%5d %10.2f  %-9s %-6s  %-12s %7.0e  %-7s %7d %5d %10.5f   %.1e    %.1e    %.1e", i, tend, T, derivatives ? "yes" : "no",
                label, tol, r.status, r.steps, r.legs, best, abs(Float64(energy(yv, MASSES) + 1)), perr, big))
        catch err
            say(@sprintf("%5d %10.2f  %-9s %-6s  %-12s %7.0e  failed: %s", i, tend, T, derivatives ? "yes" : "no", label, tol, short(err)))
        end
    end

    say("\n=== double ===")
    say(header)
    for (i, u, v, tend, kind) in starts, derivatives in (false, true), (label, method) in loop_methods(), tol in (1e-10, 1e-12, 1e-14)
        y0 = start(u, v, Float64, method, derivatives)
        row(i, tend, Float64, derivatives, label, tol, () -> run_to(method, y0, MASSES, tend, tol), 3)
    end

    say("\n=== double-double (no derivatives) ===")
    say(header)
    for (label, method) in loop_methods(), tol in (1e-20, 1e-24)             # compile everything on a short run first
        run_to(method, start(starts[1][2], starts[1][3], Double64, method, false), MASSES, 2.0, tol)
    end
    for (i, u, v, tend, kind) in starts, tol in (1e-20, 1e-24)
        for (label, method) in loop_methods()
            y0 = start(u, v, Double64, method, false)
            row(i, tend, Double64, false, label, tol, () -> run_to(method, y0, MASSES, tend, tol), 0)
        end
        row(i, tend, Double64, false, "old Taylor*", tol, () -> old_taylor(u, v, tend, tol), 0)
    end
    say("* old Taylor: plain equations, no charts.")
    close(io)
end
main()
