# The kernel: one start → one record.  (docs/plans/escape-structures.md §3.3, §3.4, §4, §8 K)
#
# Runs the orbit of a start (slop/trust/core.jl: DOP853 + switching Levi-Civita) in the number type T, follows
# every outgoing leg of every body, and applies the energy test:
#   for body k and the pair (i, j):  E* = E_out + <W>,  U = m_k μ r_max² / R³,  eps = r_max / R,  Λ = E* / U
#   (E_out the point-mass energy, <W> the orbit-averaged quadrupole term, r_max = m_i m_j / |E_pair|).
# A leg is "outgoing" while the radial speed of k about the pair's centre of mass is positive. While the pair
# is bound and eps ≤ EPS0, the first times Λ exceeds each of LAMS are recorded with a snapshot; the run stops
# when Λ exceeds the last of LAMS ("escaped"), at t = tmax ("tmax"), if a step fails ("failed"), or at the
# step or wall-clock cap ("capped").
# With T = Dual{2} (derivatives with respect to the disk coordinates u, v) each snapshot also holds the
# stretch (§4): largest and smallest singular value of J / size, the direction of the largest, the sideways
# stretch, and the gradient of E*. With any other T those fields are NaN.
#
# include after slop/trust/core.jl and slop/stretch/startmap.jl.

const EPS0 = 0.1                       # hierarchy required: r_max / R ≤ EPS0
const LAMS = (1.0, 5.0, 10.0, 100.0)   # Λ levels recorded; the run stops at the last
const KCHECK = 0.05                    # time between checks
const NSNAP = 12                       # numbers per snapshot

"E*, U, eps, R, radial speed, E_pair of the split (i j) + k at state y, in the number type of y. Bodies 0-based."
function split_energy(y::Vector{T}, m, k) where {T}
    i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; M = mi + mj
    Rx = y[2k+1] - (mi * y[2i+1] + mj * y[2j+1]) / M; Ry = y[2k+2] - (mi * y[2i+2] + mj * y[2j+2]) / M
    Vx = y[6+2k+1] - (mi * y[6+2i+1] + mj * y[6+2j+1]) / M; Vy = y[6+2k+2] - (mi * y[6+2i+2] + mj * y[6+2j+2]) / M
    rx = y[2j+1] - y[2i+1]; ry = y[2j+2] - y[2i+2]; vx = y[6+2j+1] - y[6+2i+1]; vy = y[6+2j+2] - y[6+2i+2]
    R = sqrt(Rx * Rx + Ry * Ry); r = sqrt(rx * rx + ry * ry); mu = mi * mj / M; muo = mk * M / (mk + M)
    Eout = 0.5 * muo * (Vx * Vx + Vy * Vy) - mk * M / R
    Epair = 0.5 * mu * (vx * vx + vy * vy) - mi * mj / r
    vrad = (Rx * Vx + Ry * Vy) / R
    val(Epair) < 0 || return (Eout, zero(T), T(Inf), R, vrad, Epair)
    rmax = mi * mj / abs(Epair); a = rmax / 2
    v2 = vx * vx + vy * vy; rv = rx * vx + ry * vy
    ex = ((v2 - M / r) * rx - rv * vx) / M; ey = ((v2 - M / r) * ry - rv * vy) / M; e2 = ex * ex + ey * ey
    c2 = val(e2) > 1e-24 ? (ex * Rx + ey * Ry) * (ex * Rx + ey * Ry) / (e2 * R * R) : one(T)     # cos² of the angle between the major axis and R
    x2 = a * a * (1 + 4 * e2) / 2; y2 = a * a * (1 - e2) / 2; r2 = a * a * (1 + 1.5 * e2)
    Wavg = -mk * mu * (3 * (x2 * c2 + y2 * (1 - c2)) - r2) / (2 * R * R * R)
    (Eout + Wavg, mk * mu * rmax * rmax / (R * R * R), rmax / R, R, vrad, Epair)
end

grad2(x::Dual{2}) = x.d
grad2(x) = (NaN, NaN)

"Stretch of a state carrying ∂/∂u, ∂/∂v: (largest, sideways largest, smallest, direction of the largest)."
function stretch4(o::Vector{Dual{2}})
    sz = size3([o[k].v for k in 1:6]); vv = 0.0; su = 0.0; sv = 0.0
    for k in 1:6; w = o[6+k].v; vv += w * w; su += o[k].d[1] * w; sv += o[k].d[2] * w; end
    a = 0.0; b = 0.0; c = 0.0; pa = 0.0; pb = 0.0; pc = 0.0
    for k in 1:6
        du, dv = o[k].d; a += du * du; b += du * dv; c += dv * dv
        w = o[6+k].v; pu = du - su / vv * w; pv = dv - sv / vv * w; pa += pu * pu; pb += pu * pv; pc += pv * pv
    end
    top(a, b, c) = sqrt(0.5 * (a + c) + sqrt((0.5 * (a - c))^2 + b^2)) / sz
    (top(a, b, c), top(pa, pb, pc), sqrt(max(0.5 * (a + c) - sqrt((0.5 * (a - c))^2 + b^2), 0.0)) / sz, 0.5 * atan(2b, a - c))
end
stretch4(o) = (NaN, NaN, NaN, NaN)

"""
One start. y0: the start state in T (from start_state). Returns a NamedTuple:
  outcome ("escaped", "tmax", "failed", "capped"), body (0-based, −1 if none), tEnd, tLeg (start of the final
  outgoing leg), returns (outgoing legs that reached eps ≤ EPS0 and turned back), steps, seconds,
  snaps: for each of LAMS, (t, Λ, E*, U, eps, R, smax, sside, smin, theta, dE*/du, dE*/dv) or NaNs,
  last: the same snapshot for the most advanced open leg when the run ended without an escape.
"""
function kernel(system::NBody, ::Type{T}, y0::Vector{T}, tol::Float64; tmax = 1000.0, maxsteps = 5_000_000, maxsec = 120.0) where {T}
    m = system.m; wall0 = time()
    P = Switcher(system, T, tol); reset!(P, zero(T), y0); o = zeros(T, 12)
    active = fill(false, 3); t0 = zeros(3); reached = fill(false, 3)
    nan = ntuple(_ -> NaN, NSNAP); snaps = [[nan for _ in LAMS] for _ in 1:3]
    returns = 0; outcome = "tmax"; body = -1; t = KCHECK; last = nan; lastlam = -Inf
    snapshot(tt, q) = (lam = val(q[1]) / val(q[2]); s = stretch4(o); g = grad2(q[1]);
        (tt, lam, val(q[1]), val(q[2]), val(q[3]), val(q[4]), s[1], s[2], s[3], s[4], g[1], g[2]))
    while t <= tmax + 1e-9
        ok = true
        while val(P.tCur) < t
            if step!(P) != OK; ok = false; break; end
        end
        if !ok; outcome = "failed"; break; end
        if P.accepted > maxsteps || time() - wall0 > maxsec; outcome = "capped"; break; end
        interpolate!(P, t, o)
        for k in 0:2
            q = split_energy(o, m, k)
            if val(q[5]) > 0
                if !active[k+1]
                    active[k+1] = true; t0[k+1] = t; reached[k+1] = false
                    for j in eachindex(LAMS); snaps[k+1][j] = nan; end
                end
                if val(q[3]) <= EPS0
                    reached[k+1] = true; lam = val(q[1]) / val(q[2])
                    for (j, L) in enumerate(LAMS)
                        (isnan(snaps[k+1][j][1]) && lam > L) && (snaps[k+1][j] = snapshot(t, q))
                    end
                    if lam > LAMS[end]; outcome = "escaped"; body = k; break; end
                end
            elseif active[k+1]
                active[k+1] = false; reached[k+1] && (returns += 1)
            end
        end
        outcome == "escaped" && break
        t += KCHECK
    end
    tLeg = body >= 0 ? t0[body+1] : NaN
    if body < 0 && outcome != "failed"
        # the open leg with the largest Λ, for the record
        for k in 0:2
            q = split_energy(o, m, k)
            (active[k+1] && val(q[3]) <= EPS0) || continue
            lam = val(q[1]) / val(q[2])
            lam > lastlam && (lastlam = lam; last = snapshot(min(t, tmax), q); body = k; tLeg = t0[k+1])
        end
    end
    (outcome = outcome, body = body, tEnd = min(t, tmax + KCHECK), tLeg = tLeg, returns = returns, steps = P.accepted,
     seconds = time() - wall0, snaps = body >= 0 ? snaps[body+1] : [nan for _ in LAMS], last = last)
end

"The record as one text line (after the caller's own leading fields)."
function record_line(r)
    io = IOBuffer()
    print(io, r.outcome, " ", r.body, " ", round(r.tEnd, digits = 2), " ", isnan(r.tLeg) ? "NaN" : round(r.tLeg, digits = 2), " ", r.returns, " ", r.steps, " ", round(r.seconds, digits = 3))
    for s in (r.snaps..., r.last), x in s; print(io, " ", isnan(x) ? "NaN" : repr(x)); end
    String(take!(io))
end
# Columns after the leading fields: outcome body tEnd tLeg returns steps seconds, then 5 snapshots of 12 numbers
# (Λ > 1, 5, 10, 100, and "last"): t Λ E* U eps R smax sside smin theta dE*/du dE*/dv.
