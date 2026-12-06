# Newton for brake orbits (Steve, 2026-12-06: "throw Newton at" the grey pixels and the islands).
#
# A free-fall start (u, v) is at rest at t = 0. If the orbit is at rest again at a time tau, it retraces itself:
# a periodic orbit of period 2 tau (a brake orbit). With the centre of mass fixed and angular momentum zero, "at
# rest" is 3 conditions (size and two shape velocities) in 3 unknowns (u, v, tau), so brake orbits are isolated
# points of the disc.
#
# Residual: the six velocities at tau, weighted by sqrt(m) (so that |R|^2 / 2 is the kinetic energy). They span only
# 3 directions (momentum and angular momentum are zero), so the step is a least-squares (Gauss-Newton) step.
# Jacobian: d/du and d/dv from the engine's derivative parts at fixed time (fix_time!), d/dtau the acceleration.
#
#   MASSES=2,3,4 julia --project=compute/studies/escape slop/escape-run/brake_newton.jl scan u v tmax
#       the local minima of the kinetic energy K(t) along the orbit up to tmax (step ends), smallest first: seeds
#   MASSES=2,3,4 julia --project=compute/studies/escape slop/escape-run/brake_newton.jl newton u v tau
#       Newton from (u, v, tau); prints every iteration
using ThreeBody, Escape, LinearAlgebra, Printf
import ForwardDiff
include("masses.jl")
const TOL = 1e-12
const EQ = PlainEquations(Float64.(MASSES)); const REG = SwitchingLeviCivita()      # as the runner (verdict.jl)

kinetic(y, m) = sum(m[i] * (value(y[6+2i-1])^2 + value(y[6+2i])^2) for i in 1:3) / 2

"Local minima of K along the orbit from (u, v), up to tmax, at step ends: [(t, K)], smallest K first."
function kinetic_minima(u, v, tmax)
    m = Float64.(MASSES)
    y0 = start_state(ExplicitName(u, v), MASSES, Float64)
    ts = Float64[]; ks = Float64[]
    run_to(Vern9Method(), y0, EQ, tmax, TOL; regularization = REG, observe = (t, y) -> (push!(ts, t); push!(ks, kinetic(y, m)); false))
    mins = [(ts[i], ks[i]) for i in 2:length(ks)-1 if ks[i] < ks[i-1] && ks[i] <= ks[i+1]]
    sort(mins, by = last)
end

"Residual and Jacobian at (u, v, tau)."
function residual(u, v, tau)
    m = Float64.(MASSES); w = sqrt.(m)
    y0 = start_state(ExplicitName(u, v), MASSES, Float64; derivatives = true)
    r = run_to(Vern9Method(), y0, EQ, tau, TOL; regularization = REG)
    r.status === :ok || error("run status $(r.status)")
    y = r.y
    vals = [value(x) for x in y]; acc = zeros(12); plain_rhs!(acc, vals, m, nothing)
    R = zeros(6); J = zeros(6, 3)
    for k in 1:6
        s = w[(k + 1) ÷ 2]
        R[k] = s * vals[6+k]
        p = ForwardDiff.partials(y[6+k])
        J[k, 1] = s * p[1]; J[k, 2] = s * p[2]; J[k, 3] = s * acc[6+k]
    end
    R, J
end

function newton(u, v, tau; iters = 30, quiet = false)
    R, J = residual(u, v, tau); n = norm(R)
    quiet || @printf("  it  0  u %+.15f  v %+.15f  tau %.12f  |R| %.3e\n", u, v, tau, n)
    for it in 1:iters
        d = J \ R; lam = 1.0; ok = false
        for _ in 1:20
            U, V, T = u - lam * d[1], v - lam * d[2], tau - lam * d[3]
            if U^2 + V^2 < 2 && T > 0
                R2, J2 = try residual(U, V, T) catch; (nothing, nothing) end
                if R2 !== nothing && norm(R2) < n
                    u, v, tau, R, J, n = U, V, T, R2, J2, norm(R2); ok = true; break
                end
            end
            lam /= 2
        end
        sv = svdvals(J)
        quiet || @printf("  it %2d  u %+.15f  v %+.15f  tau %.12f  |R| %.3e  step %.0e  cond %.1e\n", it, u, v, tau, n, lam, sv[1] / sv[end])
        (!ok || n < 1e-11) && break
    end
    u, v, tau, n
end

"""
Stability of the periodic orbit through the rest start (u, v), period 2 tau: the monodromy (12 x 12, all initial
positions and velocities carried as derivative parts) over 2 tau. Eight eigenvalues are 1 (centre of mass, momentum,
rotation, angular momentum, energy, time shift); the other four come in pairs (l, 1/l): on the unit circle = linearly
stable (elliptic), real off it = unstable. Returns the eigenvalues, largest modulus first.
"""
function monodromy_eigs(u, v, tau)
    y = start_state(ExplicitName(u, v), MASSES, Float64)
    # The 12 unit directions, each with the centre-of-mass shift it causes removed (the new SwitchingLeviCivita
    # refuses a start whose derivative parts move the centre of mass; 2026-12-06). Column j is e_j minus
    # (m_i(j) / M) on the same component of every body; the 4 centre-of-mass directions become exactly zero
    # eigenvalues (before, the charts dropped them, with the same 4 zeros), the rest are the reduced monodromy.
    m = Float64.(MASSES); Mt = sum(m); body(k) = ((k - 1) % 6) ÷ 2 + 1
    same(k, j) = (k - 1) ÷ 6 == (j - 1) ÷ 6 && k % 2 == j % 2           # same block (position/velocity), same x/y
    proj(k, j) = (k == j ? 1.0 : 0.0) - (same(k, j) ? m[body(j)] / Mt : 0.0)
    y0 = [ForwardDiff.Dual{Nothing}(y[k], ntuple(j -> proj(k, j), 12)...) for k in 1:12]
    r = run_to(Vern9Method(), y0, EQ, 2tau, TOL; regularization = REG)
    r.status === :ok || error("run status $(r.status)")
    Mo = [ForwardDiff.partials(r.y[i])[j] for i in 1:12, j in 1:12]
    back = maximum(abs(value(r.y[k]) - y[k]) for k in 1:12)
    sort(eigvals(Mo), by = x -> -abs(x)), back
end

if abspath(PROGRAM_FILE) == (@__FILE__) && ARGS[1] == "stability"
    u, v, tau = parse.(Float64, ARGS[2:4])
    e, back = monodromy_eigs(u, v, tau)
    @printf("  return to the start after 2 tau: %.2e\n", back)
    for x in e
        @printf("  %+.10f %+.10fi   |l| %.10f\n", real(x), imag(x), abs(x))
    end
elseif abspath(PROGRAM_FILE) == (@__FILE__)
    mode = ARGS[1]; u, v, x = parse.(Float64, ARGS[2:4])
    if mode == "scan"
        for (t, k) in kinetic_minima(u, v, x)[1:min(15, end)]
            @printf("  t %10.5f   K %.3e\n", t, k)
        end
    else
        newton(u, v, x)
    end
end
