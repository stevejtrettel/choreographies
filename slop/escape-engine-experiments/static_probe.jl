# Probe (not adopted): Vern9 time per step with the state as an array against a fixed-size value (StaticArrays),
# on the plain equations, 300 steps from one pilot start, with and without two derivatives. Outside the run loop.
#   julia --project=escape-engine escape-engine/experiments/static_probe.jl   (needs StaticArrays in the default environment)
#   → printed; saved as output/escape-engine/experiments/static_probe.txt

using EscapeEngine, StaticArrays, Printf
import ForwardDiff, SciMLBase, OrdinaryDiffEqVerner
const M3 = (1.0, 1.0, 1.0)

# the plain equations on a fixed-size state, same arithmetic and order as cartesian_rhs!
function plain_static(y::SVector{12,T}, m, t) where {T}
    dx = y[3] - y[1]; dy = y[4] - y[2]; r2 = dx * dx + dy * dy; i3 = 1 / (r2 * sqrt(r2))
    a1x = m[2] * dx * i3; a1y = m[2] * dy * i3; a2x = -(m[1] * dx * i3); a2y = -(m[1] * dy * i3)
    dx = y[5] - y[1]; dy = y[6] - y[2]; r2 = dx * dx + dy * dy; i3 = 1 / (r2 * sqrt(r2))
    a1x += m[3] * dx * i3; a1y += m[3] * dy * i3; a3x = -(m[1] * dx * i3); a3y = -(m[1] * dy * i3)
    dx = y[5] - y[3]; dy = y[6] - y[4]; r2 = dx * dx + dy * dy; i3 = 1 / (r2 * sqrt(r2))
    a2x += m[3] * dx * i3; a2y += m[3] * dy * i3; a3x -= m[2] * dx * i3; a3y -= m[2] * dy * i3
    SVector{12,T}(y[7], y[8], y[9], y[10], y[11], y[12], a1x, a1y, a2x, a2y, a3x, a3y)
end
plain_array!(dy, y, m, t) = cartesian_rhs!(dy, y, m)

function ns_per_step(f, y0, steps)
    best = Inf; last = nothing
    for _ in 1:9
        i = SciMLBase.init(SciMLBase.ODEProblem(f, y0, (0.0, 1e12), M3), OrdinaryDiffEqVerner.Vern9(); abstol = 1e-12, reltol = 1e-12,
                           save_everystep = false, save_start = false, save_end = false, maxiters = typemax(Int))
        t0 = time_ns()
        for _ in 1:steps; SciMLBase.step!(i); end
        best = min(best, (time_ns() - t0) / steps); last = i
    end
    best, last.t, ForwardDiff.value(last.u[1])
end
name = ExplicitName(0.5184549847893343, -0.4495600438460656)
println("numbers                  state        ns per step   time reached after 300 steps   first component")
for (what, y0) in (("double", start_state(name, (1, 1, 1), Float64)), ("double + 2 derivatives", carried(start_state(name, (1, 1, 1), Float64; derivatives = true))))
    a = ns_per_step(plain_array!, copy(y0), 300)
    s = ns_per_step(plain_static, SVector{12}(y0), 300)
    @printf("%-24s array      %10.1f   %.15f   %.15f\n", what, a...)
    @printf("%-24s fixed-size %10.1f   %.15f   %.15f\n", what, s...)
end
