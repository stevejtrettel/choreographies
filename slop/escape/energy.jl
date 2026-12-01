# Escape by energy: how well do the point-mass energy and its first correction predict the final outer energy?
#
# Each start of output/stretch/line.txt (Julia start map), one plain double run (slop/trust/core.jl, tol 1e-13),
# to t = 3000. No escape test. For each body k and each of its outgoing legs (radial speed about the other
# pair's centre of mass positive), with the pair bound:
#   E_out   = ½ μ_out V² − m_k M / R                    the point-mass (level 0) energy
#   W       = −m_k μ (3 (r·R̂)² − r²) / (2 R³)           the quadrupole term now
#   <W>     = the same averaged over the pair's current Kepler ellipse (planar):
#             <x²> = a²(1 + 4e²)/2 along the major axis, <y²> = a²(1 − e²)/2, <r²> = a²(1 + 3e²/2)
#   U       = m_k μ r_max² / R³, r_max = m_i m_j / |E_pair|   the tidal unit with the pair's largest possible separation
# are recorded at the first check (every 0.05) where eps = r_max / R falls below 1/2, 1/3, 1/5, 1/10, 1/20.
# A leg ends when the body turns back ("returned"), when eps < 1/200 ("escaped"; E_out there is the final
# energy, and the run stops), or at t = 3000 ("open").
#
#   julia slop/escape/energy.jl      → output/escape/legs.txt
# Line: i k outcome tStart tEnd Rend EoutEnd | per level (5): have t Eout Epair R W Wavg U

include(joinpath(@__DIR__, "..", "trust", "core.jl"))
include(joinpath(@__DIR__, "..", "stretch", "startmap.jl"))
using Printf
const OUT = joinpath(@__DIR__, "..", "..", "output", "escape")
const LEVELS = (1 / 2, 1 / 3, 1 / 5, 1 / 10, 1 / 20); const FAR = 1 / 200; const T_MAX = 3000.0; const CHECK_DT = 0.05

"Everything about the split (i j) + k at state y (Float64), bodies 0-based."
function split_all(y, m, k)
    i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; M = mi + mj
    Rx = y[2k+1] - (mi * y[2i+1] + mj * y[2j+1]) / M; Ry = y[2k+2] - (mi * y[2i+2] + mj * y[2j+2]) / M
    Vx = y[6+2k+1] - (mi * y[6+2i+1] + mj * y[6+2j+1]) / M; Vy = y[6+2k+2] - (mi * y[6+2i+2] + mj * y[6+2j+2]) / M
    rx = y[2j+1] - y[2i+1]; ry = y[2j+2] - y[2i+2]; vx = y[6+2j+1] - y[6+2i+1]; vy = y[6+2j+2] - y[6+2i+2]
    R = sqrt(Rx^2 + Ry^2); r = sqrt(rx^2 + ry^2); mu = mi * mj / M; muo = mk * M / (mk + M)
    Eout = 0.5 * muo * (Vx^2 + Vy^2) - mk * M / R
    Epair = 0.5 * mu * (vx^2 + vy^2) - mi * mj / r
    vrad = (Rx * Vx + Ry * Vy) / R
    c = (rx * Rx + ry * Ry) / R                               # r · R̂
    W = -mk * mu * (3 * c^2 - r^2) / (2 * R^3)
    Wavg = NaN; U = NaN; eps = Inf
    if Epair < 0
        rmax = mi * mj / abs(Epair); eps = rmax / R; U = mk * mu * rmax^2 / R^3
        a = mi * mj / (2 * abs(Epair)); v2 = vx^2 + vy^2; rv = rx * vx + ry * vy
        ex = ((v2 - M / r) * rx - rv * vx) / M; ey = ((v2 - M / r) * ry - rv * vy) / M; e = sqrt(ex^2 + ey^2)
        cosphi = e > 1e-12 ? (ex * Rx + ey * Ry) / (e * R) : 1.0
        x2 = a^2 * (1 + 4 * e^2) / 2; y2 = a^2 * (1 - e^2) / 2; r2 = a^2 * (1 + 1.5 * e^2)
        Wavg = -mk * mu * (3 * (x2 * cosphi^2 + y2 * (1 - cosphi^2)) - r2) / (2 * R^3)
    end
    (Eout, Epair, R, vrad, W, Wavg, U, eps)
end

mutable struct Leg
    active::Bool; t0::Float64
    snap::Vector{NTuple{7,Float64}}; have::Vector{Bool}
end
Leg() = Leg(false, 0.0, [ntuple(_ -> 0.0, 7) for _ in LEVELS], fill(false, length(LEVELS)))

function writeleg(io, i, k, outcome, leg::Leg, tEnd, Rend, Eend)
    any(leg.have) || return
    @printf(io, "%d %d %s %.2f %.2f %.6g %.12g", i, k, outcome, leg.t0, tEnd, Rend, Eend)
    for (q, s) in enumerate(leg.snap)
        print(io, " ", leg.have[q] ? 1 : 0); for x in s; @printf(io, " %.12g", x); end
    end
    println(io)
end

function one(io, system::NBody, i::Int, u::Float64, v::Float64)
    m = system.m; y0 = start_state(u, v)
    P = Switcher(system, Float64, 1e-13); reset!(P, 0.0, y0); o = zeros(12)
    legs = [Leg() for _ in 1:3]; t = CHECK_DT
    while t <= T_MAX + 1e-9
        while P.tCur < t
            step!(P) == OK || return "failed"
        end
        interpolate!(P, t, o)
        for k in 0:2
            Eout, Epair, R, vrad, W, Wavg, U, eps = split_all(o, m, k); leg = legs[k+1]
            if vrad > 0
                leg.active || (leg.active = true; leg.t0 = t; fill!(leg.have, false))
                if Epair < 0
                    for (q, lev) in enumerate(LEVELS)
                        (!leg.have[q] && eps <= lev) && (leg.have[q] = true; leg.snap[q] = (t, Eout, Epair, R, W, Wavg, U))
                    end
                    if eps <= FAR && Eout > 0
                        writeleg(io, i, k, "escaped", leg, t, R, Eout)
                        return "escaped"
                    end                                       # eps small with Eout < 0: a bound leg of a tight pair; it will turn back
                end
            elseif leg.active
                writeleg(io, i, k, "returned", leg, t, R, Eout); leg.active = false
            end
        end
        t += CHECK_DT
    end
    for k in 0:2
        s = split_all(o, m, k); legs[k+1].active && writeleg(io, i, k, "open", legs[k+1], t, s[3], s[1])
    end
    "tmax"
end

function selftest()
    # the orbit averages, by quadrature over the eccentric anomaly (time average = (1/2π) ∫ (1 − e cos E) f dE)
    a = 1.3; e = 0.6; n = 200000; sx = 0.0; sy = 0.0; sr = 0.0
    for q in 1:n
        E = 2pi * (q - 0.5) / n; w = (1 - e * cos(E)) / n; x = a * (cos(E) - e); y = a * sqrt(1 - e^2) * sin(E)
        sx += w * x^2; sy += w * y^2; sr += w * (x^2 + y^2)
    end
    @printf("orbit averages by quadrature / formula (a = 1.3, e = 0.6):  <x²> %.12f  <y²> %.12f  <r²> %.12f\n",
        sx / (a^2 * (1 + 4e^2) / 2), sy / (a^2 * (1 - e^2) / 2), sr / (a^2 * (1 + 1.5e^2)))
end

function main()
    selftest(); mkpath(OUT)
    system = NBody([1.0, 1.0, 1.0])
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(@__DIR__, "..", "..", "output", "stretch", "line.txt"))]
    ends = Dict{String,Int}(); t0 = time()
    open(joinpath(OUT, "legs.txt"), "w") do io
        for r in rows
            e = one(io, system, Int(r[1]), r[3], r[4]); ends[e] = get(ends, e, 0) + 1
        end
    end
    println("runs ended: ", ends, "   seconds: ", round(time() - t0, digits = 1))
end
main()
