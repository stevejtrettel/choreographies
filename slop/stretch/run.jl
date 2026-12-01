# Stretch experiment: each start of output/stretch/line.txt run once in double (DOP853 + switching
# Levi-Civita, tol 1e-13; slop/trust/core.jl), carrying the derivative along the segment (T = Dual).
#
#   julia slop/stretch/run.jl      → output/stretch/runs.txt
#
# Recorded per start:
#   - at the fixed times 10, 20, 40, 80: positions q (6) and their derivative dq/ds (6);
#   - at the first check (every 0.05) where the snapshot escape test fires: the body, the time, the
#     stretch g = max|dq/ds| / size, the outer energy E of that body and dE/ds.
# A run stops when both are done, or at t = 1000, or if a step fails.
# Line: i s  fail  body tDet gDet E dE  then for each fixed time: have(0/1) g q[6] dq[6]

include(joinpath(@__DIR__, "..", "trust", "core.jl"))
using Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "stretch")
const CHECK_DT = 0.05; const T_MAX = 1000.0
const FIXED = (200, 400, 800, 1600)          # check counts: t = 10, 20, 40, 80

"Outer two-body energy of body k (0-based) about the other pair; any number type."
function eout(y, m, k)
    i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; Mij = mi + mj
    Rx = y[2k+1] - (mi * y[2i+1] + mj * y[2j+1]) / Mij; Ry = y[2k+2] - (mi * y[2i+2] + mj * y[2j+2]) / Mij
    Vx = y[6+2k+1] - (mi * y[6+2i+1] + mj * y[6+2j+1]) / Mij; Vy = y[6+2k+2] - (mi * y[6+2i+2] + mj * y[6+2j+2]) / Mij
    mu = (mk * Mij) / (mk + Mij)
    0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / hyp(Rx, Ry)
end

function one(system::NBody, y0::Vector{Float64}, dy0::Vector{Float64})
    m = system.m; L0 = size3(y0)
    P = Switcher(system, Dual{1}, 1e-13); reset!(P, zero(Dual{1}), [Dual(y0[k], dy0[k]) for k in 1:12])
    o = zeros(Dual{1}, 12); yv = zeros(12)
    body = -1; tDet = -1.0; gDet = -1.0; E = 0.0; dE = 0.0; fail = 0
    snaps = [(0, 0.0, zeros(6), zeros(6)) for _ in FIXED]
    t = CHECK_DT; n = 0
    while t <= T_MAX + 1e-9
        n += 1
        while val(P.tCur) < t
            if step!(P) != OK; fail = 1; break; end
        end
        fail == 1 && break
        interpolate!(P, t, o)
        for k in 1:12; yv[k] = o[k].v; end
        sz = size3(yv)
        g = 0.0; for k in 1:6; g = max(g, abs(o[k].d[1])); end; g /= sz
        f = findfirst(==(n), FIXED)
        f === nothing || (snaps[f] = (1, g, yv[1:6], [o[k].d[1] for k in 1:6]))
        if body < 0
            b = escapedBody(yv, m, L0)
            if b >= 0
                e = eout(o, m, b)
                body = b; tDet = t; gDet = g; E = e.v; dE = e.d[1]
            end
        end
        (body >= 0 && n >= FIXED[end]) && break
        t += CHECK_DT
    end
    (fail, body, tDet, gDet, E, dE, snaps)
end

function main()
    system = NBody([1.0, 1.0, 1.0])
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(OUT, "line.txt"))]
    # Checks of the start map: energy −1, at rest, centre of mass at the origin.
    worstE = 0.0; worstC = 0.0
    for r in rows
        y0 = r[5:16]
        worstE = max(worstE, abs(energy(system, copy(y0)) + 1)); worstC = max(worstC, abs(y0[1] + y0[3] + y0[5]), abs(y0[2] + y0[4] + y0[6]), maximum(abs, y0[7:12]))
    end
    println("start map checks over $(length(rows)) starts: worst |energy + 1| = $worstE, worst centre-of-mass or velocity = $worstC")
    t0 = time()
    open(joinpath(OUT, "runs.txt"), "w") do io
        for r in rows
            fail, body, tDet, gDet, E, dE, snaps = one(system, r[5:16], r[17:28])
            print(io, Int(r[1]), " ", repr(r[2]), " ", fail, " ", body, " ", repr(tDet), " ", repr(gDet), " ", repr(E), " ", repr(dE))
            for (have, g, q, dq) in snaps
                print(io, " ", have, " ", repr(g)); for x in q; print(io, " ", repr(x)); end; for x in dq; print(io, " ", repr(x)); end
            end
            println(io)
        end
    end
    println("done in $(round(time() - t0, digits = 1)) s")
end
main()
