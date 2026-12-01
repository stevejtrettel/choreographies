# Levi-Civita regularization (the chart rule of src/levicivita.jl) against no regularization.
# The same integrator, starts, end times and tolerances in both arms; only `charts` differs.
#
# Starts and end times: the 8 pilot starts (pilot_starts.txt). Integrators: Vern9 and the Taylor package at
# order 28, each in double and in double-double; Vern9 in double also carrying the two derivatives.
# Truth: Vern9 regularized at 1e-26 and the old Taylor code on plain equations at 1e-28 (double-double), one
# from each arm; their disagreement is printed and position errors mean nothing below it.
# Rows: status, steps, legs, seconds, |energy + 1|, position error relative to the triangle's size at the
# end, and the smallest distance between two bodies seen at the end of any step.
# A run is stopped at 3,000,000 steps. Double: smallest of three timings; double-double: one.
#
#   julia --project=escape-engine escape-engine/experiments/regularization.jl
#   → output/escape-engine/experiments/regularization.txt

include(joinpath(@__DIR__, "adapters.jl"))
module Old
include(joinpath(@__DIR__, "..", "..", "slop", "julia", "bench.jl"))
end
using Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
const MASSES = (1, 1, 1)
const CAP = 3_000_000
short(err) = replace(first(sprint(showerror, err), 90), '\n' => ' ')

plain_values(y) = [x isa ForwardDiff.Dual ? ForwardDiff.value(x) : value(x) for x in y]
function triangle_size(y)
    d(i, j) = sqrt(Float64((y[2j-1] - y[2i-1])^2 + (y[2j] - y[2i])^2))
    max(d(1, 2), d(1, 3), d(2, 3))
end
position_error(y, truth) = Float64(maximum(abs(Double64(y[k]) - truth[k]) for k in 1:6)) / triangle_size(truth)
function start(u, v, ::Type{T}, carry) where {T}
    y0 = start_state(ExplicitName(u, v), MASSES, T; derivatives = carry)
    carry ? [ForwardDiff.Dual{Nothing}(value(x), derivs(x)...) for x in y0] : y0
end
function old_taylor(u, v, tend, tol)
    s = Old.TaylorStepper(Double64, start_state(ExplicitName(u, v), MASSES, Double64), [1.0, 1.0, 1.0], tol; sides = false)
    Old.advance!(s, tend) || error("old Taylor stepper failed")
    copy(Old.cart(s))
end
methods_compared() = [("Vern9", Lib(Vern9(), "Vern9")), ("Taylor 28", TaylorLib(28, true))]

function main()
    mkpath(OUT)
    io = open(joinpath(OUT, "regularization.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    starts = [(parse(Int, f[1]), parse(Float64, f[2]), parse(Float64, f[3]), parse(Float64, f[4]))
              for f in split.(readlines(joinpath(OUT, "pilot_starts.txt")))]

    say("=== truth: one double-double run from each arm ===")
    say("start   end time   disagreement (relative to size)")
    truths = Dict{Int,Vector{Double64}}()
    for (i, u, v, tend) in starts
        a = run_to(Lib(Vern9(), "Vern9"), start(u, v, Double64, false), MASSES, tend, 1e-26)
        truths[i] = a.y
        gap = try @sprintf("%.2e", position_error(old_taylor(u, v, tend, 1e-28), a.y)) catch err; "old Taylor failed" end
        say(@sprintf("%5d %10.2f   %s", i, tend, gap))
    end

    say("\nstart   end time  type      derivs  method     equations    tol     status           steps  legs    seconds    |E+1|     pos error   closest")
    function row(i, tend, T, carry, label, charts, tol, runner, repeats)
        try
            t0 = time_ns(); r = runner(); best = (time_ns() - t0) / 1e9
            for n in 1:repeats
                t0 = time_ns(); r = runner(); dt = (time_ns() - t0) / 1e9
                best = n == 1 ? dt : min(best, dt)
            end
            yv = plain_values(r.y)
            perr = r.status === :ok ? position_error(yv, truths[i]) : NaN
            say(@sprintf("%5d %10.2f  %-9s %-6s  %-9s  %-11s %6.0e  %-15s %7d %5d %10.5f   %.1e    %.1e    %.1e", i, tend, T, carry ? "yes" : "no", label,
                charts ? "regularized" : "plain", tol, r.status, r.steps, r.legs, best, abs(Float64(energy(yv, MASSES) + 1)), perr, r.closest))
        catch err
            say(@sprintf("%5d %10.2f  %-9s %-6s  %-9s  %-11s %6.0e  failed: %s", i, tend, T, carry ? "yes" : "no", label, charts ? "regularized" : "plain", tol, short(err)))
        end
    end

    # compile every combination on a short run
    for (label, method) in methods_compared(), charts in (true, false)
        run_to(method, start(starts[1][2], starts[1][3], Float64, false), MASSES, 2.0, 1e-12; regularization = charts ? SwitchingLeviCivita() : NoRegularization())
        run_to(method, start(starts[1][2], starts[1][3], Double64, false), MASSES, 2.0, 1e-22; regularization = charts ? SwitchingLeviCivita() : NoRegularization())
        run_to(method, start(starts[1][2], starts[1][3], Float64, true), MASSES, 2.0, 1e-12; regularization = charts ? SwitchingLeviCivita() : NoRegularization())
    end

    for (i, u, v, tend) in starts
        for (label, method) in methods_compared(), tol in (1e-10, 1e-12, 1e-14), charts in (true, false)
            y0 = start(u, v, Float64, false)
            row(i, tend, Float64, false, label, charts, tol, () -> run_to(method, y0, MASSES, tend, tol; regularization = charts ? SwitchingLeviCivita() : NoRegularization(), maxsteps = CAP), 2)
        end
        for charts in (true, false)
            y0 = start(u, v, Float64, true); method = Lib(Vern9(), "Vern9")
            row(i, tend, Float64, true, "Vern9", charts, 1e-12, () -> run_to(method, y0, MASSES, tend, 1e-12; regularization = charts ? SwitchingLeviCivita() : NoRegularization(), maxsteps = CAP), 2)
        end
        for (label, method) in methods_compared(), tol in (1e-20, 1e-24), charts in (true, false)
            y0 = start(u, v, Double64, false)
            row(i, tend, Double64, false, label, charts, tol, () -> run_to(method, y0, MASSES, tend, tol; regularization = charts ? SwitchingLeviCivita() : NoRegularization(), maxsteps = CAP), 0)
        end
    end
    close(io)
end
main()
