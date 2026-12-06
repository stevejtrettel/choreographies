# Newton from scattered "stable at 1e4" starts (Steve, 2026-12-06: try Newton near a pixel before longer runs).
#   MASSES=... julia --project=escape-engine escape-engine/experiments/brake_probe.jl tmax u1 v1 u2 v2 ...
# For each start: the three deepest kinetic-energy minima up to tmax as seeds, Newton from each (quiet); prints where
# it lands (distance from the start, tau, |R|) and the monodromy pairs off 1 for a converged orbit.
include("brake_newton.jl")
tmax = parse(Float64, ARGS[1]); xs = parse.(Float64, ARGS[2:end])
for i in 1:2:length(xs)
    u0, v0 = xs[i], xs[i+1]
    @printf("start (%+.6f, %+.6f)\n", u0, v0)
    for (t, k) in kinetic_minima(u0, v0, tmax)[1:min(3, end)]
        u, v, tau, n = try newton(u0, v0, t; quiet = true) catch err; (NaN, NaN, NaN, NaN) end
        line = @sprintf("  seed t %8.3f K %.1e -> (%+.6f, %+.6f) tau %9.4f |R| %.1e  moved %.2e", t, k, u, v, tau, n, hypot(u - u0, v - v0))
        # A binary collision ends at rest too (ejection-collision: tau = pi/2 multiples in our units): reject.
        # The start triangle itself: a converged "rest" at a collision point of the rim is a collision orbit.
        closest = if n < 1e-9 && u^2 + v^2 < 2
            q = start_state(ExplicitName(u, v), MASSES, Float64)
            d = [hypot(q[2j-1] - q[2i-1], q[2j] - q[2i]) for (i, j) in ((1, 2), (1, 3), (2, 3))]
            minimum(d) / maximum(d)
        else Inf end
        if n < 1e-9 && closest < 1e-4
            line *= @sprintf("  COLLISION (start side ratio %.1e): not a brake orbit", closest)
        elseif n < 1e-9
            e, _ = monodromy_eigs(u, v, tau)
            far = sort(filter(x -> abs(x - 1) > 0.02 && abs(x) > 1e-6, e), by = x -> -abs(x))
            line *= isempty(far) ? "  multipliers: all near 1" : "  multipliers off 1: " * join([@sprintf("%.4g%+.4gi |%.4g|", real(x), imag(x), abs(x)) for x in far], ", ")
        end
        println(line)
    end
end
