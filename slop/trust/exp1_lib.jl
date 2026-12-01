# Trust experiment 1: on each start, advance together
#   P    DOP853 + switching Levi-Civita, Float64, tol 1e-13, carrying one tangent vector (core.jl, T = Dual)
#   Q    the same at tol 1e-14 (Float64)
#   B, C the independent reference: Taylor series on the triangle sides, Double64, tol 1e-28 and 1e-25
#        (slop/julia/bench.jl, unregularized, a different formulation and integrator), read by dense output
#   X    (TRUST_QD=1 only) the same Taylor method in Float64x4 at 1e-60: the reference's own true error
# and record, at every check (0.05): the true errors eP = |P − B|, eQ = |Q − B|, the pair difference
# d = |P − Q|, the reference pair difference dref = |B − C|, the tangent growth g, (eB = |B − X|), all as
# max position difference / size; and the escape tests of every run.
#
#   julia slop/trust/exp1.jl <tag> <k> <n>     starts with index ≡ k mod n → output/trust1/<tag>-events-<k>.jsonl, <tag>-series-<k>.txt
#
# Nothing stops at a verdict of P and Q: the runs go on until the reference settles an escape (R > 20 L0),
# loses its own agreement (dref > 1e-3 with no candidate open), fails, reaches t = 1000, or hits the wall cap.

include("core.jl")
module Ref
include(joinpath(@__DIR__, "..", "julia", "bench.jl"))
end
using JSON, Printf

const OUT = joinpath(@__DIR__, "..", "..", "output", "trust1")
const CHECK_DT = 0.05; const T_MAX = 1000.0; const SETTLE = 20.0; const CAP = parse(Float64, get(ENV, "TRUST_CAP", "600"))
const QD = get(ENV, "TRUST_QD", "0") == "1"

# --- dense output of the Taylor stepper: the series of the current step, evaluated at any time in it ---

mutable struct Dense{T}
    s::Ref.TaylorStepper{T}
    t0::T; h::Float64; σ::Float64; have::Bool; ok::Bool
    x::Vector{T}; u::Vector{T}
end
Dense(::Type{T}, y0, m, tol) where {T} = (s = Ref.TaylorStepper(T, y0, m, tol; sides = true); Dense{T}(s, zero(T), 0.0, 1.0, false, true, similar(s.x), similar(s.x)))

function horner!(D::Dense{T}, dt::T) where {T}
    s = D.s; hτ = dt / T(D.σ)
    @inbounds for c in 1:12
        acc = s.X[c, s.p+1]
        for n in s.p:-1:1; acc = acc * hτ + s.X[c, n]; end
        D.x[c] = acc
    end
end

"Cartesian state of the reference at time t (non-decreasing calls); false if the stepper failed."
function at!(D::Dense{T}, t::Float64) where {T}
    s = D.s; tt = T(t)
    while !(D.have && tt <= D.t0 + T(D.h))
        if D.have                               # finish the current step
            horner!(D, T(D.h)); s.x .= D.x; s.t = D.t0 + T(D.h); s.σ = D.h; s.nsteps += 1
            isfinite(Float64(s.x[1])) || (D.ok = false; return false)
        end
        Ref.jet!(s)
        for a in 1:3; s.rmin = min(s.rmin, sqrt(Float64(s.W[a, 1]))); end
        h = s.σ * Ref.stepsize(s)
        (isfinite(h) && h > 1e-40) || (D.ok = false; return false)
        D.t0 = s.t; D.h = h; D.σ = s.σ; D.have = true
    end
    horner!(D, tt - D.t0)
    m1, m2, m3 = s.m; M = s.M; x = D.x; u = D.u
    for off in (0, 6), d in 0:1
        r12 = x[off+1+d]; r31 = x[off+5+d]
        q1 = (m3 * r31 - m2 * r12) / M
        u[off+1+d] = q1; u[off+3+d] = q1 + r12; u[off+5+d] = q1 - r31
    end
    true
end

# --- escape candidate tracking on a Float64 copy of a state (the rule of slop/julia/bench.jl) ---------

mutable struct Cand
    open::Int; openR::Float64; openT::Float64; returns::Int
    body::Int; tDetect::Float64; tSettle::Float64; first::Int; tFirst::Float64
end
Cand() = Cand(-1, 0.0, 0.0, 0, -1, -1.0, -1.0, -1, -1.0)
function track!(c::Cand, y::Vector{Float64}, m, L0, t)
    c.body >= 0 && return
    if c.open >= 0
        R = outerR(y, m, c.open)
        if R < 0.5 * c.openR
            c.returns += 1; c.open = -1
        elseif R > SETTLE * L0 && escapedBody(y, m, L0) == c.open
            c.body = c.open; c.tDetect = c.openT; c.tSettle = t; return
        end
    end
    if c.open < 0
        k = escapedBody(y, m, L0)
        if k >= 0
            c.open = k; c.openR = outerR(y, m, k); c.openT = t
            c.first < 0 && (c.first = k; c.tFirst = t)
        end
    end
end

"Outer two-body energy of body k (0-based) about the other pair."
function eout(y, m, k)
    i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; Mij = mi + mj
    Rx = y[2k+1] - (mi * y[2i+1] + mj * y[2j+1]) / Mij; Ry = y[2k+2] - (mi * y[2i+2] + mj * y[2j+2]) / Mij
    Vx = y[6+2k+1] - (mi * y[6+2i+1] + mj * y[6+2j+1]) / Mij; Vy = y[6+2k+2] - (mi * y[6+2i+2] + mj * y[6+2j+2]) / Mij
    mu = (mk * Mij) / (mk + Mij)
    0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / hyp(Rx, Ry)
end

# --- first-crossing times of a quantity over thresholds -----------------------------------------------

struct Cross; th::Vector{Float64}; t::Vector{Float64}; end
Cross(th) = Cross(collect(th), fill(-1.0, length(th)))
function note!(c::Cross, x::Float64, t::Float64)
    for i in eachindex(c.th); (c.t[i] < 0 && x > c.th[i]) && (c.t[i] = t); end
end
const DOWN = [10.0^-k for k in 12:-1:2]     # 1e-12 … 1e-2
const UP = [10.0^k for k in 1:16]           # growth 1e1 … 1e16

function one(system::NBody, id::Int, y0::Vector{Float64}, series::IO)
    m = system.m; L0 = size3(y0); wall0 = time()
    # Tangent: a fixed pseudo-random position displacement of relative size 1 (max component = L0).
    dir = [k <= 6 ? sin(12.9898 * (k + 7.0 * id)) : 0.0 for k in 1:12]; dir .*= L0 / maximum(abs, dir)
    P = Switcher(system, Dual{1}, 1e-13); reset!(P, zero(Dual{1}), [Dual(y0[k], dir[k]) for k in 1:12])
    Q = Switcher(system, Float64, 1e-14); reset!(Q, 0.0, y0)
    B = Dense(Ref.Double64, y0, m, 1e-28); C = Dense(Ref.Double64, y0, m, 1e-25)
    X = QD ? Dense(Ref.Float64x4, y0, m, 1e-60) : nothing
    oP = zeros(Dual{1}, 12); oQ = zeros(12); yP = zeros(12); yB = zeros(12); yC = zeros(12)
    aliveP = true; aliveQ = true; tFailP = -1.0; tFailQ = -1.0; aliveX = QD
    cP = Cand(); cQ = Cand(); cB = Cand(); cC = Cand()
    xeP = Cross(DOWN); xeQ = Cross(DOWN); xd = Cross(DOWN); xdref = Cross(DOWN); xg = Cross(UP); xeB = Cross(DOWN)
    # The baseline rule of the double stage, evaluated as it would have stopped.
    baseCode = -1; baseT = -1.0; bP = -1; bQ = -1
    mx = fill(-Inf, 6); unit = 1; stop = "tmax"; t = CHECK_DT; drefSettle = -1.0; eoutSettle = NaN
    flush_unit() = (@printf(series, "%d %d %.2f %.2f %.2f %.2f %.2f %.2f\n", id, unit, (max(v, -99.0) for v in mx)...); fill!(mx, -Inf))
    while t <= T_MAX + 1e-9
        if aliveP
            while val(P.tCur) < t
                if step!(P) != OK; aliveP = false; tFailP = t; break; end
            end
            aliveP && interpolate!(P, t, oP)
        end
        if aliveQ
            while Q.tCur < t
                if step!(Q) != OK; aliveQ = false; tFailQ = t; break; end
            end
            aliveQ && interpolate!(Q, t, oQ)
        end
        (at!(B, t) && at!(C, t)) || (stop = "ref failed"; break)
        for k in 1:12; yB[k] = Float64(B.u[k]); yC[k] = Float64(C.u[k]); end
        sB = size3(yB)
        dref = 0.0; for k in 1:6; dref = max(dref, Float64(abs(B.u[k] - C.u[k]))); end; dref /= sB
        eP = NaN; eQ = NaN; d = NaN; g = NaN; eB = NaN
        if aliveP
            eP = 0.0; g = 0.0
            for k in 1:6; eP = max(eP, Float64(abs(Ref.Double64(oP[k].v) - B.u[k]))); g = max(g, abs(oP[k].d[1])); end
            eP /= sB; g /= sB
            for k in 1:12; yP[k] = oP[k].v; end
            track!(cP, yP, m, L0, t)
        end
        if aliveQ
            eQ = 0.0; for k in 1:6; eQ = max(eQ, Float64(abs(Ref.Double64(oQ[k]) - B.u[k]))); end; eQ /= sB
            track!(cQ, oQ, m, L0, t)
        end
        if aliveP && aliveQ
            d = 0.0; for k in 1:6; d = max(d, abs(oP[k].v - oQ[k])); end; d /= size3(oQ)
        end
        if aliveX
            if at!(X, t)
                eB = 0.0
                for k in 1:6; eB = max(eB, Float64(abs(Ref.Float64x4(B.u[k].hi) + Ref.Float64x4(B.u[k].lo) - X.u[k]))); end
                eB /= sB
            else
                aliveX = false
            end
        end
        track!(cB, yB, m, L0, t); track!(cC, yC, m, L0, t)
        for (c, x) in ((xeP, eP), (xeQ, eQ), (xd, d), (xdref, dref), (xg, g), (xeB, eB)); isnan(x) || note!(c, x, t); end
        for (i, x) in enumerate((eP, eQ, d, dref, g, eB)); isnan(x) || (mx[i] = max(mx[i], log10(max(x, 1e-99)))); end
        # Baseline: first snapshot detection in each run; diverged at d > 1e-3; verdict when both have a body.
        if baseCode < 0
            if !(aliveP && aliveQ)
                baseCode = 5; baseT = t
            else
                bP < 0 && (bP = escapedBody(yP, m, L0)); bQ < 0 && (bQ = escapedBody(oQ, m, L0))
                if d > 1e-3; baseCode = 3; baseT = t
                elseif bP >= 0 && bQ >= 0; baseCode = bP == bQ ? bP : 4; baseT = t; end
            end
        end
        if cB.body >= 0 && drefSettle < 0; drefSettle = dref; eoutSettle = eout(yB, m, cB.body); end
        if t >= unit - 1e-9; flush_unit(); unit += 1; end
        if cB.body >= 0 && cC.body >= 0; stop = "settled"; break; end
        if dref > 1e-3 && cB.body < 0 && cB.open < 0; stop = "ref diverged"; break; end
        if time() - wall0 > CAP; stop = "cap"; break; end
        t += CHECK_DT
    end
    any(isfinite, mx) && flush_unit()
    Dict{String,Any}("id" => id, "L0" => L0, "stop" => stop, "tEnd" => t, "sec" => round(time() - wall0, digits = 2),
        "baseCode" => baseCode, "baseT" => baseT, "tFailP" => tFailP, "tFailQ" => tFailQ,
        "P" => [cP.first, cP.tFirst, cP.body, cP.tDetect, cP.tSettle, cP.returns],
        "Q" => [cQ.first, cQ.tFirst, cQ.body, cQ.tDetect, cQ.tSettle, cQ.returns],
        "B" => [cB.first, cB.tFirst, cB.body, cB.tDetect, cB.tSettle, cB.returns],
        "C" => [cC.first, cC.tFirst, cC.body, cC.tDetect, cC.tSettle, cC.returns],
        "drefSettle" => drefSettle, "eoutSettle" => (isnan(eoutSettle) ? nothing : eoutSettle),
        "xeP" => xeP.t, "xeQ" => xeQ.t, "xd" => xd.t, "xdref" => xdref.t, "xg" => xg.t, "xeB" => xeB.t,
        "stepsP" => P.accepted, "stepsQ" => Q.accepted, "stepsB" => B.s.nsteps, "stepsC" => C.s.nsteps, "rminB" => B.s.rmin, "qd" => QD)
end

