# Language bench, Julia side: a line-for-line port of the JS double stage
#   src/integrate/dop853.ts, src/model/nbody.ts (three bodies, Newtonian), src/regularize/levi-civita.ts,
#   levi-civita-pair.ts, physical-time.ts, switching.ts, and the classify loop of slop/langbench/bench.ts.
# Same algorithm, same order of floating-point operations, Float64 only. No packages.
#
#   julia slop/langbench/bench.jl <tag> [slice k n]      writes output/langbench/jl-<tag>.txt
#
# Indices: arrays are 1-based here; body and component indices are kept 0-based as in the JS and shifted
# at each access.

const ROOT = joinpath(@__DIR__, "..", "..", "output", "langbench")
const EPS = eps(Float64)
# LB_SQRT8=1: eighth root by three square roots, as in the JS bench copy (exact/); else Julia's own power.
const SQRT8 = get(ENV, "LB_SQRT8", "0") == "1"
@inline p8(x::Float64) = SQRT8 ? sqrt(sqrt(sqrt(x))) : x^0.125

# V8's Math.hypot (builtins/math.tq): scale by the largest, Kahan-sum the squares.
@inline function hyp(x::Float64, y::Float64)
    ax = abs(x); ay = abs(y)
    mx = ax > ay ? ax : ay
    mx == Inf && return Inf
    (isnan(x) || isnan(y)) && return NaN
    mx == 0.0 && return 0.0
    sum = 0.0; comp = 0.0
    n = ax / mx; summand = n * n - comp; pre = sum + summand; comp = (pre - sum) - summand; sum = pre
    n = ay / mx; summand = n * n - comp; pre = sum + summand; comp = (pre - sum) - summand; sum = pre
    return sqrt(sum) * mx
end

# --- tableau ------------------------------------------------------------------------------------------

struct SparseRow
    stages::Vector{Int}      # 1-based stage indices
    coefs::Vector{Float64}
end
function sparse(row::Vector{Float64}, upTo::Int)
    st = Int[]; co = Float64[]
    for j in 1:upTo
        if row[j] != 0
            push!(st, j); push!(co, row[j])
        end
    end
    SparseRow(st, co)
end

function loadtableau()
    c = Float64[]; a = Vector{Float64}[]; b = Float64[]; bhh = Float64[]; er = Float64[]; d = Vector{Float64}[]
    for line in eachline(joinpath(ROOT, "tableau.txt"))
        parts = split(line); v = parse.(Float64, parts[2:end])
        parts[1] == "c" ? (c = v) : parts[1] == "a" ? push!(a, v) : parts[1] == "b" ? (b = v) :
        parts[1] == "bhh" ? (bhh = v) : parts[1] == "er" ? (er = v) : push!(d, v)
    end
    (c = c, rows = [sparse(a[s], s - 1) for s in 1:16], B = sparse(b, 12), ER = sparse(er, 12),
     BHH1 = bhh[1], BHH2 = bhh[9], BHH3 = bhh[12], D = [sparse(row, 16) for row in d])
end
const TAB = loadtableau()

# --- systems ------------------------------------------------------------------------------------------

struct NBody
    m::Vector{Float64}       # 3 masses
    mm::Vector{Float64}      # m_i m_j, row-major 3×3
end
NBody(m::Vector{Float64}) = NBody(m, [m[i] * m[j] for i in 1:3 for j in 1:3])
dimension(::NBody) = 12

# kernel with perMass = true: accelerations into out[outOff+1 ...], returns U.
function kernel!(sys::NBody, q::Vector{Float64}, out::Vector{Float64}, outOff::Int, write::Bool)
    N = 3; mm = sys.mm
    if write
        for k in 0:2N-1; out[outOff+k+1] = 0.0; end
    end
    U = 0.0
    for i in 0:N-1
        xi = q[2i+1]; yi = q[2i+2]
        for j in i+1:N-1
            dx = q[2j+1] - xi; dy = q[2j+2] - yi
            r2 = dx * dx + dy * dy
            r = sqrt(r2)
            pairU = mm[i*N+j+1] / r
            coef = pairU / r2
            U += pairU
            if write
                ci = coef / sys.m[i+1]; cj = coef / sys.m[j+1]
                out[outOff+2i+1] = out[outOff+2i+1] + ci * dx
                out[outOff+2i+2] = out[outOff+2i+2] + ci * dy
                out[outOff+2j+1] = out[outOff+2j+1] - cj * dx
                out[outOff+2j+2] = out[outOff+2j+2] - cj * dy
            end
        end
    end
    U
end
function rhs!(sys::NBody, t::Float64, y::Vector{Float64}, out::Vector{Float64})
    for k in 1:6; out[k] = y[6+k]; end
    kernel!(sys, y, out, 6, true)
    nothing
end
# H = K − U of a state [q | v].
function energy(sys::NBody, y::Vector{Float64})
    K = 0.0
    for i in 0:2
        vx = y[6+2i+1]; vy = y[6+2i+2]
        K += sys.m[i+1] * (vx * vx + vy * vy)
    end
    0.5 * K - kernel!(sys, y, y, 0, false)
end

mutable struct LCPair
    i::Int; j::Int; k::Int   # 0-based bodies: the pair and the third
    energy::Float64
    mu::Float64; mi::Float64; mj::Float64; mk::Float64
    mPair::Float64; mOut::Float64; kOut::Float64
    pulled::Vector{Float64}
end
function LCPair(m::Vector{Float64}, i::Int, j::Int, energy::Float64)
    k = 3 - i - j; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; mu = mi + mj; M = mu + mk
    LCPair(i, j, k, energy, mu, mi, mj, mk, (mi * mj) / mu, (mu * mk) / M, M / mu, zeros(6))
end
dimension(::LCPair) = 9
timeRate(w::Vector{Float64}) = w[1] * w[1] + w[2] * w[2]

function pull!(p::LCPair, w::Vector{Float64})
    mi = p.mi; mj = p.mj; mu = p.mu
    x = w[1]; y = w[2]; qx = x * x - y * y; qy = 2 * x * y; Rx = w[5]; Ry = w[6]
    dix = Rx + (mj / mu) * qx; diy = Ry + (mj / mu) * qy
    djx = Rx - (mi / mu) * qx; djy = Ry - (mi / mu) * qy
    rik = hyp(dix, diy); rjk = hyp(djx, djy)
    ci = 1 / (rik * rik * rik); cj = 1 / (rjk * rjk * rjk)
    aix = ci * dix; aiy = ci * diy; ajx = cj * djx; ajy = cj * djy
    q = p.pulled
    q[1] = p.mk * (ajx - aix)
    q[2] = p.mk * (ajy - aiy)
    q[3] = -p.kOut * (mi * aix + mj * ajx)
    q[4] = -p.kOut * (mi * aiy + mj * ajy)
    q[5] = rik
    q[6] = rjk
    q
end
function rhs!(p::LCPair, s::Float64, w::Vector{Float64}, out::Vector{Float64})
    x = w[1]; y = w[2]; r = x * x + y * y; q = pull!(p, w); Fx = q[1]; Fy = q[2]
    Vx = w[7]; Vy = w[8]; mk = p.mk
    h = (p.energy - 0.5 * p.mOut * (Vx * Vx + Vy * Vy) + (p.mi * mk) / q[5] + (p.mj * mk) / q[6]) / p.mPair
    out[1] = w[3]
    out[2] = w[4]
    out[3] = 0.5 * h * x + 0.5 * r * (x * Fx + y * Fy)
    out[4] = 0.5 * h * y + 0.5 * r * (x * Fy - y * Fx)
    out[5] = r * w[7]
    out[6] = r * w[8]
    out[7] = r * q[3]
    out[8] = r * q[4]
    out[9] = r
    nothing
end
function fromCartesian!(p::LCPair, y::Vector{Float64}, t::Float64, out::Vector{Float64})
    i = p.i; j = p.j; k = p.k; mi = p.mi; mj = p.mj; mu = p.mu
    qx = y[2j+1] - y[2i+1]; qy = y[2j+2] - y[2i+2]
    vx = y[6+2j+1] - y[6+2i+1]; vy = y[6+2j+2] - y[6+2i+2]
    # toLeviCivita
    r = hyp(qx, qy)
    r > 0 || error("toLeviCivita: q = 0 (collision)")
    if qx >= 0
        x = sqrt(0.5 * (r + qx)); yy = qy / (2 * x)
    else
        yy = (qy < 0 ? -1 : 1) * sqrt(0.5 * (r - qx)); x = qy / (2 * yy)
    end
    out[1] = x; out[2] = yy
    out[3] = 0.5 * (vx * x + vy * yy)
    out[4] = 0.5 * (vy * x - vx * yy)
    for d in 0:1
        out[5+d] = y[2k+d+1] - (mi * y[2i+d+1] + mj * y[2j+d+1]) / mu
        out[7+d] = y[6+2k+d+1] - (mi * y[6+2i+d+1] + mj * y[6+2j+d+1]) / mu
    end
    out[9] = t
    nothing
end
function toCartesian!(p::LCPair, w::Vector{Float64}, out::Vector{Float64})
    i = p.i; j = p.j; k = p.k; mi = p.mi; mj = p.mj; mu = p.mu
    # fromLeviCivita
    x = w[1]; y = w[2]; dx = w[3]; dy = w[4]; r = x * x + y * y
    q1 = x * x - y * y; q2 = 2 * x * y
    v1 = (2 * (x * dx - y * dy)) / r; v2 = (2 * (x * dy + y * dx)) / r
    f = -p.mk / (mu + p.mk)
    for d in 0:1
        qd = d == 0 ? q1 : q2; vd = d == 0 ? v1 : v2
        c = f * w[5+d]; u = f * w[7+d]
        out[2i+d+1] = c - (mj / mu) * qd
        out[2j+d+1] = c + (mi / mu) * qd
        out[2k+d+1] = c + w[5+d]
        out[6+2i+d+1] = u - (mj / mu) * vd
        out[6+2j+d+1] = u + (mi / mu) * vd
        out[6+2k+d+1] = u + w[7+d]
    end
    nothing
end

# --- DOP853 -------------------------------------------------------------------------------------------

const OK = 0; const REACHED = 1; const TOOSMALL = 2; const TOOMANY = 3

mutable struct Dop853{S}
    system::S
    n::Int
    rtol::Float64; atol::Float64
    k::Vector{Vector{Float64}}
    stage::Vector{Float64}; bsum::Vector{Float64}; yNew::Vector{Float64}; yCur::Vector{Float64}; yPrev::Vector{Float64}
    carry::Vector{Float64}; carryNew::Vector{Float64}; carryPrev::Vector{Float64}
    r::Vector{Vector{Float64}}
    tCur::Float64; tStart::Float64; hLast::Float64; h::Float64
    direction::Float64
    facOld::Float64; rejectedLast::Bool; fsalPending::Bool; denseValid::Bool; canRewind::Bool
    hPrev::Float64; facOldPrev::Float64; rejectedLastPrev::Bool
    evaluations::Int; accepted::Int; rejected::Int; lastError::Float64
end
function Dop853(system::S, tol::Float64) where {S}
    n = dimension(system); z() = zeros(n)
    Dop853{S}(system, n, tol, tol, [z() for _ in 1:16], z(), z(), z(), z(), z(), z(), z(), z(), [z() for _ in 1:8],
        NaN, NaN, NaN, NaN, 1.0, 1e-4, false, false, false, false, NaN, 1e-4, false, 0, 0, 0, NaN)
end
const HMAX = Inf; const SAFETY = 0.9; const MINFACTOR = 0.333; const MAXFACTOR = 6.0; const BETA = 0.0; const MAXREJ = 50

@inline function evaluate!(d::Dop853, s::Int, t::Float64, y::Vector{Float64})
    rhs!(d.system, t, y, d.k[s]); d.evaluations += 1; nothing
end

function initialStep(d::Dop853)
    n = d.n; y = d.yCur; f0 = d.k[1]; atol = d.atol; rtol = d.rtol; dir = d.direction
    dnf = 0.0; dny = 0.0
    for i in 1:n
        sk = atol + rtol * abs(y[i])
        a = f0[i] / sk; b = y[i] / sk
        dnf += a * a; dny += b * b
    end
    h = (dnf <= 1e-10 || dny <= 1e-10) ? 1e-6 : sqrt(dny / dnf) * 0.01
    h = dir * min(h, HMAX)
    y1 = d.stage
    for i in 1:n; y1[i] = y[i] + h * f0[i]; end
    evaluate!(d, 2, d.tCur + h, y1)
    f1 = d.k[2]
    der2 = 0.0
    for i in 1:n
        sk = atol + rtol * abs(y[i])
        e = (f1[i] - f0[i]) / sk
        der2 += e * e
    end
    der2 = sqrt(der2) / h
    der12 = max(abs(der2), sqrt(dnf))
    h1 = der12 <= 1e-15 ? max(1e-6, abs(h) * 1e-3) : p8(0.01 / der12)
    dir * min(100 * abs(h), h1, HMAX)
end

function reset!(d::Dop853, t0::Float64, y0::Vector{Float64}, direction::Float64)
    copyto!(d.yCur, y0); copyto!(d.yPrev, y0)
    fill!(d.carry, 0.0); fill!(d.carryPrev, 0.0)
    d.tCur = d.tStart = t0
    d.direction = direction
    d.evaluations = 0; d.accepted = 0; d.rejected = 0; d.lastError = NaN
    evaluate!(d, 1, t0, d.yCur)
    d.h = initialStep(d)
    d.facOld = 1e-4; d.rejectedLast = false; d.fsalPending = false; d.denseValid = false; d.canRewind = false
    nothing
end

function computeStages!(d::Dop853, h::Float64)
    n = d.n; k = d.k; y = d.yCur; stage = d.stage; t = d.tCur
    for s in 2:12
        row = TAB.rows[s]; stages = row.stages; coefs = row.coefs; m = length(stages)
        for i in 1:n
            acc = 0.0
            for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
            stage[i] = y[i] + h * acc
        end
        evaluate!(d, s, t + TAB.c[s] * h, stage)
    end
    nothing
end

function computeNewState!(d::Dop853, h::Float64)
    n = d.n; k = d.k; y = d.yCur; yNew = d.yNew; bsum = d.bsum
    stages = TAB.B.stages; coefs = TAB.B.coefs; m = length(stages)
    finite = true
    for i in 1:n
        acc = 0.0
        for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
        bsum[i] = acc
        delta = h * acc
        e = delta + d.carry[i]
        yi = y[i] + e
        d.carryNew[i] = e - (yi - y[i])
        yNew[i] = yi
        isfinite(yi) || (finite = false)
    end
    finite
end

function errorEstimate(d::Dop853, h::Float64)
    nErr = d.n
    k = d.k; y = d.yCur; yNew = d.yNew; bsum = d.bsum; atol = d.atol; rtol = d.rtol
    stages = TAB.ER.stages; coefs = TAB.ER.coefs; m = length(stages)
    k1 = k[1]; k9 = k[9]; k12 = k[12]
    err5 = 0.0; err3 = 0.0
    for i in 1:nErr
        sk = atol + rtol * max(abs(y[i]), abs(yNew[i]))
        e3 = bsum[i] - TAB.BHH1 * k1[i] - TAB.BHH2 * k9[i] - TAB.BHH3 * k12[i]
        e5 = 0.0
        for q in 1:m; e5 += coefs[q] * k[stages[q]][i]; end
        q3 = e3 / sk; q5 = e5 / sk
        err3 += q3 * q3
        err5 += q5 * q5
    end
    deno = err5 + 0.01 * err3
    deno <= 0 && (deno = 1.0)
    abs(h) * err5 * sqrt(1 / (nErr * deno))
end

# tLimit = NaN: no limit.
function step!(d::Dop853, tLimit::Float64)
    dir = d.direction; hasLimit = !isnan(tLimit)
    hasLimit && (tLimit - d.tCur) * dir <= 0 && return REACHED
    if d.fsalPending
        k1 = d.k[1]; d.k[1] = d.k[13]; d.k[13] = k1
        d.fsalPending = false
    end
    d.denseValid = false; d.canRewind = false
    hAtEntry = d.h; facOldAtEntry = d.facOld; rejectedAtEntry = d.rejectedLast
    h = d.h
    rejections = 0
    while true
        if 0.1 * abs(h) <= abs(d.tCur) * EPS
            d.h = h; return TOOSMALL
        end
        last = hasLimit && (d.tCur + 1.01 * h - tLimit) * dir > 0
        last && (h = tLimit - d.tCur)
        computeStages!(d, h)
        finite = computeNewState!(d, h)
        err = finite ? errorEstimate(d, h) : Inf
        d.lastError = err
        if err <= 1
            copyto!(d.yPrev, d.yCur); copyto!(d.carryPrev, d.carry)
            d.tStart = d.tCur
            d.hPrev = hAtEntry; d.facOldPrev = facOldAtEntry; d.rejectedLastPrev = rejectedAtEntry
            tNew = last ? tLimit : d.tCur + h
            d.hLast = h
            evaluate!(d, 13, tNew, d.yNew)
            copyto!(d.yCur, d.yNew); copyto!(d.carry, d.carryNew)
            d.tCur = tNew
            fac11 = p8(err)
            fac = max(1 / MAXFACTOR, min(1 / MINFACTOR, fac11 / 1 / SAFETY))
            hNew = h / fac
            d.facOld = max(err, 1e-4)
            abs(hNew) > HMAX && (hNew = dir * HMAX)
            d.rejectedLast && (hNew = dir * min(abs(hNew), abs(h)))
            d.h = hNew
            d.rejectedLast = false
            d.accepted += 1
            d.fsalPending = true; d.canRewind = true
            return OK
        end
        fac11 = isfinite(err) ? p8(err) : Inf
        h = h / min(1 / MINFACTOR, fac11 / SAFETY)
        d.rejectedLast = true
        d.rejected += 1
        rejections += 1
        if rejections > MAXREJ
            d.h = h; return TOOMANY
        end
    end
end

function computeDense!(d::Dop853)
    n = d.n; k = d.k; h = d.hLast; t0 = d.tStart; y0 = d.yPrev; stage = d.stage
    for s in 14:16
        row = TAB.rows[s]; stages = row.stages; coefs = row.coefs; m = length(stages)
        for i in 1:n
            acc = 0.0
            for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
            stage[i] = y0[i] + h * acc
        end
        evaluate!(d, s, t0 + TAB.c[s] * h, stage)
    end
    r = d.r; k1 = k[1]; k13 = k[13]; y1 = d.yCur
    for i in 1:n
        ydiff = y1[i] - y0[i]
        bspl = h * k1[i] - ydiff
        r[1][i] = y0[i]
        r[2][i] = ydiff
        r[3][i] = bspl
        r[4][i] = ydiff - h * k13[i] - bspl
    end
    for K in 1:4
        row = TAB.D[K]; stages = row.stages; coefs = row.coefs; m = length(stages); rK = r[4+K]
        for i in 1:n
            acc = 0.0
            for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
            rK[i] = h * acc
        end
    end
    d.denseValid = true
    nothing
end

function interpolate!(d::Dop853, t::Float64, out::Vector{Float64})
    if t == d.tCur
        copyto!(out, d.yCur); return
    end
    d.fsalPending || error("interpolate: no step to interpolate")
    if t == d.tStart
        copyto!(out, d.yPrev); return
    end
    theta = (t - d.tStart) / (d.tCur - d.tStart)
    (theta >= 0 && theta <= 1) || error("interpolate: outside the last step")
    d.denseValid || computeDense!(d)
    th1 = 1 - theta; r = d.r
    r0 = r[1]; r1 = r[2]; r2 = r[3]; r3 = r[4]; r4 = r[5]; r5 = r[6]; r6 = r[7]; r7 = r[8]
    for i in 1:d.n
        conpar = r4[i] + theta * (r5[i] + th1 * (r6[i] + theta * r7[i]))
        out[i] = r0[i] + theta * (r1[i] + th1 * (r2[i] + theta * (r3[i] + th1 * conpar)))
    end
    nothing
end

function rewind!(d::Dop853)
    d.canRewind || error("rewind: no step to rewind")
    copyto!(d.yCur, d.yPrev); copyto!(d.carry, d.carryPrev)
    d.tCur = d.tStart
    d.h = d.hPrev; d.facOld = d.facOldPrev; d.rejectedLast = d.rejectedLastPrev
    d.fsalPending = false; d.denseValid = false; d.canRewind = false
    nothing
end

# --- physical time (physical-time.ts) -----------------------------------------------------------------

const TI = 9   # index of t in an LC state

function sAtTime(st::Dop853{LCPair}, t::Float64, scratch::Vector{Float64})
    lo = min(st.tStart, st.tCur); hi = max(st.tStart, st.tCur)
    interpolate!(st, lo, scratch); tLo = scratch[TI]
    interpolate!(st, hi, scratch); tHi = scratch[TI]
    s = tHi == tLo ? lo : lo + ((hi - lo) * (t - tLo)) / (tHi - tLo)
    for it in 1:100
        interpolate!(st, s, scratch)
        f = scratch[TI] - t
        f == 0 && return s
        if f < 0; lo = s; else; hi = s; end
        next = s - f / timeRate(scratch)
        (next > lo && next < hi) || (next = 0.5 * (lo + hi))
        abs(next - s) <= 2 * EPS * max(abs(lo), abs(hi), 1e-300) && return next
        s = next
    end
    s
end

function landAtTime!(st::Dop853{LCPair}, tLimit::Float64, scratch::Vector{Float64})
    s = sAtTime(st, tLimit, scratch)
    for it in 1:4
        rewind!(st)
        status = step!(st, s)
        (status != OK || st.tCur != s) && return status
        miss = st.yCur[TI] - tLimit; rate = timeRate(st.yCur)
        (abs(miss) <= 4 * EPS * max(1, abs(tLimit)) || !(rate > 0)) && break
        s -= miss / rate
    end
    OK
end
landedAt(t::Float64, tLimit::Float64) = abs(t - tLimit) <= 1e-12 * max(1, abs(tLimit))

# --- switching (switching.ts) -------------------------------------------------------------------------

const ENTER = 0.1; const LEAVE = 0.2
const NOPAIR = (-1, -1)
const PAIRS = ((0, 1), (0, 2), (1, 2))

function pairRatio(q::Vector{Float64}, pair::Tuple{Int,Int})
    i, j = pair; k = 3 - i - j
    dd(a, b) = hyp(q[2b+1] - q[2a+1], q[2b+2] - q[2a+2])
    dd(i, j) / min(dd(i, k), dd(j, k))
end
function chooseChart(q::Vector{Float64}, current::Tuple{Int,Int})
    current != NOPAIR && pairRatio(q, current) <= LEAVE && return current
    best = NOPAIR; bestRatio = ENTER
    for pair in PAIRS
        ratio = pairRatio(q, pair)
        if ratio < bestRatio
            best = pair; bestRatio = ratio
        end
    end
    best
end

mutable struct Switcher
    system::NBody
    tol::Float64
    cartesian::Dop853{NBody}
    nextLC::Union{Nothing,Dop853{LCPair}}    # nothing: the next step is Cartesian
    lastLC::Union{Nothing,Dop853{LCPair}}    # nothing: the last step was Cartesian
    tCur::Float64; tStart::Float64
    yCur::Vector{Float64}; yPrev::Vector{Float64}
    hasStep::Bool; canRewind::Bool; switchedLast::Bool
    switches::Int
    # CenterOfMassMotion
    mt0::Float64; c0x::Float64; c0y::Float64; ux::Float64; uy::Float64
    frame::Vector{Float64}; w::Vector{Float64}
    evaluations::Int; accepted::Int; rejected::Int
end
Switcher(system::NBody, tol::Float64) = Switcher(system, tol, Dop853(system, tol), nothing, nothing, NaN, NaN, zeros(12), zeros(12),
    false, false, false, 0, 0.0, 0.0, 0.0, 0.0, 0.0, zeros(12), zeros(9), 0, 0, 0)

function fromFrame!(s::Switcher, frame::Vector{Float64}, t::Float64, out::Vector{Float64})
    cx = s.c0x + s.ux * (t - s.mt0); cy = s.c0y + s.uy * (t - s.mt0)
    for i in 0:2
        out[2i+1] = frame[2i+1] + cx
        out[2i+2] = frame[2i+2] + cy
        out[6+2i+1] = frame[6+2i+1] + s.ux
        out[6+2i+2] = frame[6+2i+2] + s.uy
    end
    nothing
end

# A new leg in `chart` from the frame state y at time t; returns the LC stepper or nothing (Cartesian).
function enter!(s::Switcher, chart::Tuple{Int,Int}, t::Float64, y::Vector{Float64})
    if chart == NOPAIR
        reset!(s.cartesian, t, y, 1.0)
        return nothing
    end
    pair = LCPair(s.system.m, chart[1], chart[2], energy(s.system, y))
    w = zeros(9)
    fromCartesian!(pair, y, t, w)
    st = Dop853(pair, s.tol)
    reset!(st, 0.0, w, 1.0)
    st
end

function reset!(s::Switcher, t0::Float64, y0::Vector{Float64})
    m = s.system.m; M = m[1] + m[2] + m[3]
    # CenterOfMassMotion.reset: centerOfMass, linearMomentum / M, toCenterOfMassFrame.
    s.mt0 = t0
    MM = 0.0; cx = 0.0; cy = 0.0
    for i in 0:2
        MM += m[i+1]; cx += m[i+1] * y0[2i+1]; cy += m[i+1] * y0[2i+2]
    end
    s.c0x = cx / MM; s.c0y = cy / MM
    px = 0.0; py = 0.0
    for i in 0:2
        px += m[i+1] * y0[6+2i+1]; py += m[i+1] * y0[6+2i+2]
    end
    s.ux = px / M; s.uy = py / M
    M2 = 0.0; cx = 0.0; cy = 0.0; ux = 0.0; uy = 0.0
    for i in 0:2
        mi = m[i+1]; M2 += mi
        cx += mi * y0[2i+1]; cy += mi * y0[2i+2]
        ux += mi * y0[6+2i+1]; uy += mi * y0[6+2i+2]
    end
    cx /= M2; cy /= M2; ux /= M2; uy /= M2
    for i in 0:2
        s.frame[2i+1] = y0[2i+1] - cx; s.frame[2i+2] = y0[2i+2] - cy
        s.frame[6+2i+1] = y0[6+2i+1] - ux; s.frame[6+2i+2] = y0[6+2i+2] - uy
    end
    copyto!(s.yCur, y0); copyto!(s.yPrev, y0)
    s.tCur = s.tStart = t0
    s.evaluations = 0; s.accepted = 0; s.rejected = 0; s.switches = 0
    s.nextLC = enter!(s, chooseChart(s.frame, NOPAIR), t0, s.frame)
    s.lastLC = s.nextLC
    s.hasStep = false; s.canRewind = false; s.switchedLast = false
    nothing
end

# One step with no time limit (the bench never passes one).
function step!(s::Switcher)
    lc = s.nextLC
    if lc === nothing
        st = s.cartesian
        ev = st.evaluations; rj = st.rejected
        status = step!(st, NaN)
        s.evaluations += st.evaluations - ev; s.rejected += st.rejected - rj
        status != OK && return status
        copyto!(s.yPrev, s.yCur); s.tStart = s.tCur
        s.lastLC = nothing
        copyto!(s.frame, st.yCur)
        s.tCur = st.tCur
        current = NOPAIR
    else
        ev = lc.evaluations; rj = lc.rejected
        status = step!(lc, NaN)
        s.evaluations += lc.evaluations - ev; s.rejected += lc.rejected - rj
        status != OK && return status
        copyto!(s.yPrev, s.yCur); s.tStart = s.tCur
        s.lastLC = lc
        toCartesian!(lc.system, lc.yCur, s.frame)
        s.tCur = lc.yCur[TI]
        current = (lc.system.i, lc.system.j)
    end
    fromFrame!(s, s.frame, s.tCur, s.yCur)
    s.accepted += 1
    s.hasStep = true; s.canRewind = true
    chart = chooseChart(s.frame, current)
    s.switchedLast = chart != current
    if s.switchedLast
        s.nextLC = enter!(s, chart, s.tCur, s.frame)
        s.switches += 1
    end
    OK
end

function interpolate!(s::Switcher, t::Float64, out::Vector{Float64})
    if t == s.tCur
        copyto!(out, s.yCur); return
    end
    s.hasStep || error("interpolate: no step to interpolate")
    if t == s.tStart
        copyto!(out, s.yPrev); return
    end
    ((t - s.tStart) * (t - s.tCur) <= 0) || error("interpolate: outside the last step")
    lc = s.lastLC
    if lc === nothing
        interpolate!(s.cartesian, t, s.frame)
    else
        interpolate!(lc, sAtTime(lc, t, s.w), s.w)
        toCartesian!(lc.system, s.w, s.frame)
    end
    fromFrame!(s, s.frame, t, out)
    nothing
end

# --- the classify loop (slop/langbench/bench.ts) ------------------------------------------------------

const CHECK_DT = 0.05; const DIVERGE = 1e-3; const T_MAX = 1000.0; const MAX_STEPS = 2_000_000
const DIVERGED = 3; const DISAGREE = 4; const FAILED = 5; const NO_ESCAPE = 6

dist(q, i, j) = hyp(q[2i+1] - q[2j+1], q[2i+2] - q[2j+2])
size3(q) = max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2))
function outerR(y, m, k)
    i = (k + 1) % 3; j = (k + 2) % 3; Mij = m[i+1] + m[j+1]
    hyp(y[2k+1] - (m[i+1] * y[2i+1] + m[j+1] * y[2j+1]) / Mij, y[2k+2] - (m[i+1] * y[2i+2] + m[j+1] * y[2j+2]) / Mij)
end
function escapedBody(y, m, L0)
    for k in 0:2
        i = (k + 1) % 3; j = (k + 2) % 3; mi = m[i+1]; mj = m[j+1]; mk = m[k+1]; Mij = mi + mj
        cx = (mi * y[2i+1] + mj * y[2j+1]) / Mij; cy = (mi * y[2i+2] + mj * y[2j+2]) / Mij
        ux = (mi * y[6+2i+1] + mj * y[6+2j+1]) / Mij; uy = (mi * y[6+2i+2] + mj * y[6+2j+2]) / Mij
        Rx = y[2k+1] - cx; Ry = y[2k+2] - cy; Vx = y[6+2k+1] - ux; Vy = y[6+2k+2] - uy
        R = hyp(Rx, Ry); rij = dist(y, i, j)
        (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) && continue
        mu = (mk * Mij) / (mk + Mij); Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R
        muij = (mi * mj) / Mij; vx = y[6+2i+1] - y[6+2j+1]; vy = y[6+2i+2] - y[6+2j+2]
        Epair = 0.5 * muij * (vx * vx + vy * vy) - (mi * mj) / rij
        (Eout > 0 && Epair < 0) && return k
    end
    -1
end

mutable struct Run
    st::Switcher
    out::Vector{Float64}
    body::Int
    steps::Int
    lastClose::Vector{Float64}
end

function classify(system::NBody, y0::Vector{Float64})
    masses = system.m; L0 = size3(y0)
    runs = map((1e-13, 1e-14)) do tol
        st = Switcher(system, tol)
        reset!(st, 0.0, y0)
        Run(st, zeros(12), -1, 0, zeros(3))
    end
    tDiv = -1.0; rmin = Inf; code = NO_ESCAPE; t = CHECK_DT
    failed = false
    while t <= T_MAX + 1e-9
        for (idx, r) in enumerate(runs)
            while r.st.tCur < t
                if step!(r.st) != OK
                    failed = true; break
                end
                r.steps += 1
                if r.steps > MAX_STEPS
                    failed = true; break
                end
                if idx == 1
                    q = r.st.yCur; rmin = min(rmin, dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2))
                end
            end
            failed && break
            interpolate!(r.st, t, r.out)
            for k in 0:2
                outerR(r.out, masses, k) < 2 * L0 && (r.lastClose[k+1] = t)
            end
            r.body < 0 && (r.body = escapedBody(r.out, masses, L0))
        end
        if failed
            code = FAILED; break
        end
        a = runs[1]; b = runs[2]
        e = 0.0
        for k in 1:6; e = max(e, abs(a.out[k] - b.out[k])); end
        (tDiv < 0 && e > DIVERGE * size3(b.out)) && (tDiv = t)
        if tDiv >= 0
            code = DIVERGED; break
        end
        if a.body >= 0 && b.body >= 0
            code = a.body == b.body ? a.body : DISAGREE; break
        end
        t += CHECK_DT
    end
    P = runs[1]; Q = runs[2]
    (code, t, tDiv, P.body, P.steps, Q.steps, P.st.evaluations + Q.st.evaluations, P.out)
end

# JS Number → string: integers print without ".0".
jsnum(x::Float64) = (isfinite(x) && x == trunc(x) && abs(x) < 1e21) ? string(Int64(x)) : repr(x)

function main()
    tag = ARGS[1]
    k, n = length(ARGS) >= 4 ? (parse(Int, ARGS[3]), parse(Int, ARGS[4])) : (0, 1)
    system = NBody([1.0, 1.0, 1.0])
    starts = [parse.(Float64, split(l)) for l in eachline(joinpath(ROOT, "starts.txt"))]
    starts = [s for (idx, s) in enumerate(starts) if (idx - 1) % n == k]
    for s in starts[1:min(20, end)]; classify(system, s[4:15]); end   # warm-up (and compilation), discarded
    lines = String[]; t0 = time_ns()
    for s in starts
        y0 = s[4:15]; a = time_ns(); r = classify(system, y0); ms = (time_ns() - a) / 1e6
        push!(lines, join(vcat([string(Int(s[1])), string(r[1]), jsnum(r[2]), jsnum(r[3]), string(r[4]), string(r[5]), string(r[6]), string(r[7]),
            string(round(ms, digits = 3))], jsnum.(r[8])), " "))
    end
    total = (time_ns() - t0) / 1e9
    open(joinpath(ROOT, "jl-$tag.txt"), "w") do io
        for l in lines; println(io, l); end
    end
    println("jl $tag: $(length(starts)) starts, $(round(total, digits = 2)) s")
end

main()
