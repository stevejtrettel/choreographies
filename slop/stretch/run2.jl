# Stretch in two directions. Each start of output/stretch/line.txt, built by the Julia start map from its (u, v),
# is run once in double (tol 1e-13) carrying ∂/∂u and ∂/∂v (T = Dual{2}).
#
#   julia slop/stretch/run2.jl      → output/stretch/runs2.txt, and checks and timings on the console
#
# With J = ∂(positions)/∂(u, v) (6 × 2) at a fixed time and `size` the largest side of the triangle then:
#   smax, smin = singular values of J / size;  theta = direction in the (u, v) plane of the largest stretch;
#   gseg = largest |component| of J · (segment direction) / size   (the one-direction stretch used before).
# Line: i u v  fail body tDet  smax smin theta gseg  E dE/du dE/dv Epair R r vrad
#       then smax at the first times the double run's error passed 1e-12 … 1e-1 in the ladder run (12 values, −1 = none)

include(joinpath(@__DIR__, "..", "trust", "core.jl"))
include(joinpath(@__DIR__, "startmap.jl"))
using Printf
const OUT = joinpath(@__DIR__, "..", "..", "output", "stretch")
const CHECK_DT = 0.05; const T_MAX = 1000.0
const D2 = Dual{2}

"Outer and pair two-body quantities of body k (0-based): E_out, E_pair, R, r, radial speed."
function split3(y, m, k)
    i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; Mij = mi + mj
    Rx = y[2k+1] - (mi * y[2i+1] + mj * y[2j+1]) / Mij; Ry = y[2k+2] - (mi * y[2i+2] + mj * y[2j+2]) / Mij
    Vx = y[6+2k+1] - (mi * y[6+2i+1] + mj * y[6+2j+1]) / Mij; Vy = y[6+2k+2] - (mi * y[6+2i+2] + mj * y[6+2j+2]) / Mij
    rx = y[2j+1] - y[2i+1]; ry = y[2j+2] - y[2i+2]; vx = y[6+2j+1] - y[6+2i+1]; vy = y[6+2j+2] - y[6+2i+2]
    R = hyp(Rx, Ry); r = hyp(rx, ry); mu = (mk * Mij) / (mk + Mij); muij = (mi * mj) / Mij
    (0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R, 0.5 * muij * (vx * vx + vy * vy) - (mi * mj) / r, R, r, (Rx * Vx + Ry * Vy) / R)
end

function stretch(o::Vector{D2}, dir)
    a = 0.0; b = 0.0; c = 0.0; g = 0.0
    for k in 1:6
        du, dv = o[k].d; a += du * du; b += du * dv; c += dv * dv; g = max(g, abs(du * dir[1] + dv * dir[2]))
    end
    sz = size3([o[k].v for k in 1:6]); h = 0.5 * (a + c); w = sqrt((0.5 * (a - c))^2 + b^2)
    (sqrt(h + w) / sz, sqrt(max(h - w, 0.0)) / sz, 0.5 * atan(2b, a - c), g / sz)
end

function one(system::NBody, u::Float64, v::Float64, dir, tc::Vector{Float64})
    m = system.m
    y0 = start_state(D2(u, (1.0, 0.0)), D2(v, (0.0, 1.0)))
    L0 = size3([y0[k].v for k in 1:12])
    P = Switcher(system, D2, 1e-13); reset!(P, zero(D2), y0)
    o = zeros(D2, 12); yv = zeros(12)
    fail = 0; body = -1; det = nothing; sc = fill(-1.0, 12)
    tlast = maximum(tc); t = CHECK_DT
    while t <= T_MAX + 1e-9
        while val(P.tCur) < t
            if step!(P) != OK; fail = 1; break; end
        end
        fail == 1 && break
        interpolate!(P, t, o)
        for k in 1:12; yv[k] = o[k].v; end
        for q in 1:12
            (sc[q] < 0 && tc[q] >= 0 && t >= tc[q] - 1e-9) && (sc[q] = stretch(o, dir)[1])
        end
        if body < 0
            b = escapedBody(yv, m, L0)
            if b >= 0
                body = b; E, Ep, R, r, vr = split3(o, m, b)
                det = (t, stretch(o, dir)..., E.v, E.d[1], E.d[2], Ep.v, R.v, r.v, vr.v)
            end
        end
        (body >= 0 && t >= tlast) && break
        t += CHECK_DT
    end
    (fail, body, det, sc)
end

"Seconds to run every start to its first detection (or t = 1000) with number type T."
function timing(system, rows, ::Type{T}) where {T}
    t0 = time(); o = zeros(T, 12); yv = zeros(12)
    for r in rows
        y0 = T === Float64 ? r[5:16] : T === Dual{1} ? [Dual(r[4+k], r[16+k]) for k in 1:12] : start_state(D2(r[3], (1.0, 0.0)), D2(r[4], (0.0, 1.0)))
        L0 = size3(r[5:16]); P = Switcher(system, T, 1e-13); reset!(P, zero(T), y0); t = CHECK_DT
        while t <= T_MAX + 1e-9
            ok = true
            while val(P.tCur) < t; step!(P) == OK || (ok = false; break); end
            ok || break
            interpolate!(P, t, o); for k in 1:12; yv[k] = val(o[k]); end
            escapedBody(yv, system.m, L0) >= 0 && break
            t += CHECK_DT
        end
    end
    time() - t0
end

function main()
    system = NBody([1.0, 1.0, 1.0])
    rows = [parse.(Float64, split(l)) for l in eachline(joinpath(OUT, "line.txt"))]
    N = length(rows); L = hypot(rows[end][3] - rows[1][3], rows[end][4] - rows[1][4])
    dir = ((rows[end][3] - rows[1][3]) / L, (rows[end][4] - rows[1][4]) / L)
    # Check of the Julia start map against the JS one (values) and its finite-difference derivative.
    nbit = 0; worstv = 0.0; worstd = 0.0
    for r in rows
        y = start_state(D2(r[3], (1.0, 0.0)), D2(r[4], (0.0, 1.0)))
        nbit += all(y[k].v == r[4+k] for k in 1:12)
        sc = maximum(abs(r[16+k]) for k in 1:6)
        for k in 1:12
            worstv = max(worstv, abs(y[k].v - r[4+k]))
            worstd = max(worstd, abs(y[k].d[1] * dir[1] + y[k].d[2] * dir[2] - r[16+k]) / sc)
        end
    end
    println("start map, Julia against JS on $N starts: identical in every bit on $nbit; worst difference $worstv")
    println("its derivative along the segment against the JS finite difference: worst relative difference $worstd")
    tc = Dict{Int,Vector{Float64}}()
    for f in readdir(OUT; join = true)
        occursin(r"ladder-\d+\.txt$", f) || continue
        for l in eachline(f); p = split(l); tc[parse(Int, p[1])] = parse.(Float64, p[20:31]); end
    end
    open(joinpath(OUT, "runs2.txt"), "w") do io
        for r in rows
            i = Int(r[1]); fail, body, det, sc = one(system, r[3], r[4], dir, tc[i])
            print(io, i, " ", repr(r[3]), " ", repr(r[4]), " ", fail, " ", body)
            for x in (det === nothing ? fill(-1.0, 12) : det); print(io, " ", repr(x)); end
            for x in sc; print(io, " ", repr(x)); end
            println(io)
        end
    end
    timing(system, rows[1:40], Float64); timing(system, rows[1:40], Dual{1}); timing(system, rows[1:40], D2)   # compile
    for T in (Float64, Dual{1}, D2)
        s = minimum(timing(system, rows, T) for _ in 1:2)
        @printf("one double run per start to its first detection, %-10s: %6.2f s for %d starts (%.1f ms per start)\n", string(T), s, N, 1000s / N)
    end
end
main()
