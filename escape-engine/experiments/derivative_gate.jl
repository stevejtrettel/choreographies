# The derivative gate. Are the derivatives the run loop carries right, on real three-body motion through
# chart changes?
#
# Start: the point of the disk with the double coordinates of (6, 20, −18); equal masses. End times 6.5
# and 10 (a close approach was measured near t = 5.36). The engine carries d/du and d/dv of the state.
#
# Truth: central differences of independent double-double runs from starts moved by ±h in u and in v.
#   T1  old Taylor code (slop/julia/bench.jl), plain equations, tolerance 1e-28, h = 2⁻²⁴
#   T2  the same with h = 2⁻²³                      (T1 against T2: is the step size adequate?)
#   T3  Vern9 through the run loop, regularized, tolerance 1e-26, h = 2⁻²⁴   (T1 against T3: independent?)
# Control: each method also with the fixed-time correction left out; its error must be visibly larger.
# All errors are the largest difference over the 6 positions × 2 directions, relative to the largest entry.
#
#   julia --project=escape-engine escape-engine/experiments/derivative_gate.jl
#   → output/escape-engine/experiments/derivative_gate.txt

include(joinpath(@__DIR__, "adapters.jl"))
module Old
include(joinpath(@__DIR__, "..", "..", "slop", "julia", "bench.jl"))
end
using Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "experiments")
const MASSES = (1, 1, 1)
short(err) = replace(first(sprint(showerror, err), 100), '\n' => ' ')

function old_taylor(u, v, tend)
    y0 = start_state(ExplicitName(u, v), MASSES, Double64)
    s = Old.TaylorStepper(Double64, y0, [1.0, 1.0, 1.0], 1e-28; sides = false)
    Old.advance!(s, tend) || error("old Taylor stepper failed")
    copy(Old.cart(s))
end
function vern9_charts(u, v, tend)
    r = run_to(Lib(Vern9(), "Vern9"), start_state(ExplicitName(u, v), MASSES, Double64), MASSES, tend, 1e-26)
    r.status === :ok || error("Vern9 truth run: $(r.status)")
    r.y
end

"The 6 × 2 matrix of d(position)/d(u, v) by central differences of `run`, step h."
function differences(run, u, v, tend, h)
    J = zeros(Double64, 6, 2)
    a = run(u + h, v, tend); b = run(u - h, v, tend)
    c = run(u, v + h, tend); d = run(u, v - h, tend)
    for k in 1:6
        J[k, 1] = (a[k] - b[k]) / (2 * Double64(h)); J[k, 2] = (c[k] - d[k]) / (2 * Double64(h))
    end
    J
end
gap(A, B) = Float64(maximum(abs.(A .- B)) / maximum(abs.(B)))

"The engine's 6 × 2 matrix for one method."
function carried(method, u, v, tend, ::Type{T}, tol; fixed_time = true) where {T}
    y0 = start_state(ExplicitName(u, v), MASSES, T; derivatives = true)
    if !(method isa Own)
        y0 = [ForwardDiff.Dual{Nothing}(value(x), derivs(x)...) for x in y0]
    end
    r = run_to(method, y0, MASSES, tend, tol; fixed_time)
    r.status === :ok || error("run: $(r.status)")
    part(x, d) = method isa Own ? derivs(x)[d] : ForwardDiff.partials(x)[d]
    [Double64(part(r.y[k], d)) for k in 1:6, d in 1:2], r
end

function main()
    mkpath(OUT)
    io = open(joinpath(OUT, "derivative_gate.txt"), "w")
    say(args...) = (println(args...); println(io, args...); flush(io))
    u = sqrt(2.0) * 20 / 64; v = -sqrt(2.0) * 18 / 64
    methods = [("ours DOP853", Own()), ("DP8", Lib(DP8(), "DP8")), ("Vern9", Lib(Vern9(), "Vern9")),
               ("Feagin12", Lib(Feagin12(), "Feagin12")), ("Feagin14", Lib(Feagin14(), "Feagin14")), ("Taylor 20 slow", TaylorLib(20, false)), ("Taylor 20 fast", TaylorLib(20, true))]
    for tend in (6.5, 10.0)
        T1 = differences(old_taylor, u, v, tend, 2.0^-24)
        T2 = differences(old_taylor, u, v, tend, 2.0^-23)
        T3 = differences(vern9_charts, u, v, tend, 2.0^-24)
        say(@sprintf("\n=== end time %g ===   largest derivative %.3e", tend, Float64(maximum(abs.(T1)))))
        say(@sprintf("truth: step 2⁻²⁴ against 2⁻²³ differs by %.1e;  old Taylor (plain) against Vern9 (regularized) differs by %.1e", gap(T2, T1), gap(T3, T1)))
        say("type      method        legs  in-chart steps   error      error without the correction")
        for (T, tol) in ((Float64, 1e-13), (Double64, 1e-24)), (label, method) in methods
            try
                J, r = carried(method, u, v, tend, T, tol)
                Jw, _ = carried(method, u, v, tend, T, tol; fixed_time = false)
                say(@sprintf("%-9s %-12s %5d %15d   %.1e    %.1e", T, label, r.legs, r.chart_steps, gap(J, T1), gap(Jw, T1)))
            catch err
                say(@sprintf("%-9s %-12s failed: %s", T, label, short(err)))
            end
        end
    end
    close(io)
end
main()
