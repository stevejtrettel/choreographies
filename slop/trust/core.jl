# The double stage integrator (DOP853 + switching Levi-Civita), generic in the number type T.
# Same algorithm and operation order as slop/langbench/bench.jl (the line-for-line port of the JS), with
#   - the eighth root by three square roots (langbench's "exact" variant), and
#   - step-size control done on plain Float64 values (val), so that with T = Dual the step sequence is
#     that of the Float64 run and the dual part is the linearized flow along it.
# With T = Float64 the results equal langbench's jl-exact output bit for bit (checked by check.jl).
# Not ported (unused here): step limits, landing on a time, rewind.

const LB_ROOT = joinpath(@__DIR__, "..", "..", "output", "langbench")
const EPS = eps(Float64)
using DoubleFloats

# --- a number with N tangent directions --------------------------------------------------------------

struct Dual{N} <: Real
    v::Float64
    d::NTuple{N,Float64}
end
Dual{N}(x::Real) where {N} = Dual{N}(Float64(x), ntuple(_ -> 0.0, Val(N)))
Dual{N}(x::Dual{N}) where {N} = x
Dual(v::Float64, d::Float64) = Dual{1}(v, (d,))
Base.convert(::Type{Dual{N}}, x::Real) where {N} = Dual{N}(Float64(x), ntuple(_ -> 0.0, Val(N)))
Base.convert(::Type{Dual{N}}, x::Dual{N}) where {N} = x
Base.promote_rule(::Type{Dual{N}}, ::Type{<:Real}) where {N} = Dual{N}
Base.Float64(x::Dual) = x.v
Base.zero(::Type{Dual{N}}) where {N} = Dual{N}(0.0, ntuple(_ -> 0.0, Val(N)))
Base.one(::Type{Dual{N}}) where {N} = Dual{N}(1.0, ntuple(_ -> 0.0, Val(N)))
Base.:+(a::Dual{N}, b::Dual{N}) where {N} = Dual{N}(a.v + b.v, a.d .+ b.d)
Base.:-(a::Dual{N}, b::Dual{N}) where {N} = Dual{N}(a.v - b.v, a.d .- b.d)
Base.:-(a::Dual{N}) where {N} = Dual{N}(-a.v, .-a.d)
Base.:*(a::Dual{N}, b::Dual{N}) where {N} = Dual{N}(a.v * b.v, a.d .* b.v .+ a.v .* b.d)
function Base.:/(a::Dual{N}, b::Dual{N}) where {N}
    q = a.v / b.v
    Dual{N}(q, (a.d .- q .* b.d) ./ b.v)
end
function Base.sqrt(a::Dual{N}) where {N}
    s = sqrt(a.v)
    Dual{N}(s, a.d ./ (2 * s))
end
Base.abs(a::Dual) = a.v < 0 ? -a : a
Base.:<(a::Dual{N}, b::Dual{N}) where {N} = a.v < b.v
Base.:<=(a::Dual{N}, b::Dual{N}) where {N} = a.v <= b.v
Base.:(==)(a::Dual{N}, b::Dual{N}) where {N} = a.v == b.v
Base.isless(a::Dual{N}, b::Dual{N}) where {N} = isless(a.v, b.v)
Base.isfinite(a::Dual) = isfinite(a.v)
Base.isnan(a::Dual) = isnan(a.v)
Base.max(a::Dual{N}, b::Dual{N}) where {N} = b.v > a.v ? b : a      # as Math.max on the values (no NaNs reach it)
Base.min(a::Dual{N}, b::Dual{N}) where {N} = b.v < a.v ? b : a

val(x::Float64) = x
val(x::Dual) = x.v
val(x::Double64) = Float64(x)
tan1(x::Float64) = 0.0
tan1(x::Dual) = x.d
tan1(x::Double64) = 0.0
notan(x::Float64) = true
notan(x::Dual) = all(iszero, x.d)
notan(x::Double64) = true
epsof(::Type{Float64}) = eps(Float64)
epsof(::Type{<:Dual}) = eps(Float64)
epsof(::Type{Double64}) = eps(Double64)

# V8's Math.hypot: scale by the largest, Kahan-sum the squares.
@inline function hyp(x::T, y::T) where {T}
    ax = abs(x); ay = abs(y)
    mx = ax > ay ? ax : ay
    val(mx) == Inf && return mx
    (isnan(x) || isnan(y)) && return T(NaN)
    val(mx) == 0.0 && return zero(T)
    sum = zero(T); comp = zero(T)
    n = ax / mx; summand = n * n - comp; pre = sum + summand; comp = (pre - sum) - summand; sum = pre
    n = ay / mx; summand = n * n - comp; pre = sum + summand; comp = (pre - sum) - summand; sum = pre
    return sqrt(sum) * mx
end
@inline p8(x::Float64) = sqrt(sqrt(sqrt(x)))

# --- tableau ------------------------------------------------------------------------------------------

struct SparseRow{C}
    stages::Vector{Int}
    coefs::Vector{C}
end
function sparse(row::Vector{C}, upTo::Int) where {C}
    st = Int[]; co = C[]
    for j in 1:upTo
        if row[j] != 0
            push!(st, j); push!(co, row[j])
        end
    end
    SparseRow{C}(st, co)
end
struct Tableau{C}
    c::Vector{C}; rows::Vector{SparseRow{C}}; B::SparseRow{C}; ER::SparseRow{C}
    BHH1::C; BHH2::C; BHH3::C; D::Vector{SparseRow{C}}
end

# The 30-digit literals of src/integrate/dop853-coefficients.ts, keyed by their Float64 value.
function longcoefficients()
    d = Dict{Float64,String}()
    for line in eachline(joinpath(@__DIR__, "..", "..", "src", "integrate", "dop853-coefficients.ts"))
        mt = match(r"^export const \w+ = (-?[0-9.]+(?:e[-+]?[0-9]+)?);", line)
        mt === nothing || (d[parse(Float64, mt.captures[1])] = mt.captures[1])
    end
    d
end
const TABLEAU_FALLBACKS = Float64[]     # values taken as exact doubles (no long literal): must be exactly representable

# The tableau with coefficients of type C. Structure and Float64 values from output/langbench/tableau.txt (the dump
# of the JS tableau); for C other than Float64 each value is replaced by its 30-digit literal.
function loadtableau(::Type{C}) where {C}
    long = C === Float64 ? Dict{Float64,String}() : longcoefficients()
    conv(v::Float64) = C === Float64 ? v : haskey(long, v) ? C(parse(BigFloat, long[v])) : (v == 0 || push!(TABLEAU_FALLBACKS, v); C(v))
    c = C[]; a = Vector{C}[]; b = C[]; bhh = C[]; er = C[]; d = Vector{C}[]
    for line in eachline(joinpath(LB_ROOT, "tableau.txt"))
        parts = split(line); v = C[conv(x) for x in parse.(Float64, parts[2:end])]
        parts[1] == "c" ? (c = v) : parts[1] == "a" ? push!(a, v) : parts[1] == "b" ? (b = v) :
        parts[1] == "bhh" ? (bhh = v) : parts[1] == "er" ? (er = v) : push!(d, v)
    end
    Tableau{C}(c, [sparse(a[s], s - 1) for s in 1:16], sparse(b, 12), sparse(er, 12), bhh[1], bhh[9], bhh[12], [sparse(row, 16) for row in d])
end
const TAB64 = loadtableau(Float64)
const TABDD = loadtableau(Double64)
tableau(::Type{Float64}) = TAB64
tableau(::Type{<:Dual}) = TAB64
tableau(::Type{Double64}) = TABDD

# --- systems ------------------------------------------------------------------------------------------

struct NBody
    m::Vector{Float64}
    mm::Vector{Float64}
end
NBody(m::Vector{Float64}) = NBody(m, [m[i] * m[j] for i in 1:3 for j in 1:3])
dimension(::NBody) = 12

function kernel!(sys::NBody, q::Vector{T}, out::Vector{T}, outOff::Int, write::Bool) where {T}
    N = 3; mm = sys.mm
    if write
        for k in 0:2N-1; out[outOff+k+1] = zero(T); end
    end
    U = zero(T)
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
function rhs!(sys::NBody, t, y::Vector{T}, out::Vector{T}) where {T}
    for k in 1:6; out[k] = y[6+k]; end
    kernel!(sys, y, out, 6, true)
    nothing
end
function energy(sys::NBody, y::Vector{T}) where {T}
    K = zero(T)
    for i in 0:2
        vx = y[6+2i+1]; vy = y[6+2i+2]
        K += sys.m[i+1] * (vx * vx + vy * vy)
    end
    0.5 * K - kernel!(sys, y, y, 0, false)
end

# Mass combinations (2/3, 1/3, ...) are held in the constant type C of the number type: Float64 for Float64 and
# Dual (as the JS), Double64 for Double64. As doubles they would cap a double-double run near 1e-17.
ctype(::Type{Float64}) = Float64
ctype(::Type{<:Dual}) = Float64
ctype(::Type{Double64}) = Double64
struct LCPair{T,C}
    i::Int; j::Int; k::Int
    energy::T
    mu::C; mi::C; mj::C; mk::C
    mPair::C; mOut::C; kOut::C
    pulled::Vector{T}
end
function LCPair(m::Vector{Float64}, i::Int, j::Int, energy::T) where {T}
    C = ctype(T)
    k = 3 - i - j; mi = C(m[i+1]); mj = C(m[j+1]); mk = C(m[k+1]); mu = mi + mj; M = mu + mk
    LCPair{T,C}(i, j, k, energy, mu, mi, mj, mk, (mi * mj) / mu, (mu * mk) / M, M / mu, zeros(T, 6))
end
dimension(::LCPair) = 9
timeRate(w) = w[1] * w[1] + w[2] * w[2]

function pull!(p::LCPair{T,C}, w::Vector{T}) where {T,C}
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
function rhs!(p::LCPair{T,C}, s, w::Vector{T}, out::Vector{T}) where {T,C}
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
function fromCartesian!(p::LCPair{T,C}, y::Vector{T}, t::T, out::Vector{T}) where {T,C}
    i = p.i; j = p.j; k = p.k; mi = p.mi; mj = p.mj; mu = p.mu
    qx = y[2j+1] - y[2i+1]; qy = y[2j+2] - y[2i+2]
    vx = y[6+2j+1] - y[6+2i+1]; vy = y[6+2j+2] - y[6+2i+2]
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
function toCartesian!(p::LCPair{T,C}, w::Vector{T}, out::Vector{T}) where {T,C}
    i = p.i; j = p.j; k = p.k; mi = p.mi; mj = p.mj; mu = p.mu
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

const OK = 0; const TOOSMALL = 2; const TOOMANY = 3

mutable struct Dop853{S,T}
    system::S
    n::Int
    rtol::Float64; atol::Float64
    k::Vector{Vector{T}}
    stage::Vector{T}; bsum::Vector{T}; yNew::Vector{T}; yCur::Vector{T}; yPrev::Vector{T}
    carry::Vector{T}; carryNew::Vector{T}
    r::Vector{Vector{T}}
    tCur::T; tStart::T
    hLast::Float64; h::Float64
    facOld::Float64; rejectedLast::Bool; fsalPending::Bool; denseValid::Bool
    evaluations::Int; accepted::Int; rejected::Int
end
function Dop853(system::S, ::Type{T}, tol::Float64) where {S,T}
    n = dimension(system); z() = zeros(T, n)
    Dop853{S,T}(system, n, tol, tol, [z() for _ in 1:16], z(), z(), z(), z(), z(), z(), z(), [z() for _ in 1:8],
        T(NaN), T(NaN), NaN, NaN, 1e-4, false, false, false, 0, 0, 0)
end
const SAFETY = 0.9; const MINFACTOR = 0.333; const MAXFACTOR = 6.0; const MAXREJ = 50

@inline function evaluate!(d::Dop853, s::Int, t, y)
    rhs!(d.system, t, y, d.k[s]); d.evaluations += 1; nothing
end

function initialStep(d::Dop853)
    n = d.n; y = d.yCur; f0 = d.k[1]; atol = d.atol; rtol = d.rtol
    dnf = 0.0; dny = 0.0
    for i in 1:n
        sk = atol + rtol * abs(val(y[i]))
        a = val(f0[i]) / sk; b = val(y[i]) / sk
        dnf += a * a; dny += b * b
    end
    h = (dnf <= 1e-10 || dny <= 1e-10) ? 1e-6 : sqrt(dny / dnf) * 0.01
    h = 1.0 * min(h, Inf)
    y1 = d.stage
    for i in 1:n; y1[i] = y[i] + h * f0[i]; end
    evaluate!(d, 2, d.tCur + h, y1)
    f1 = d.k[2]
    der2 = 0.0
    for i in 1:n
        sk = atol + rtol * abs(val(y[i]))
        e = (val(f1[i]) - val(f0[i])) / sk
        der2 += e * e
    end
    der2 = sqrt(der2) / h
    der12 = max(abs(der2), sqrt(dnf))
    h1 = der12 <= 1e-15 ? max(1e-6, abs(h) * 1e-3) : p8(0.01 / der12)
    1.0 * min(100 * abs(h), h1, Inf)
end

function reset!(d::Dop853{S,T}, t0::T, y0::Vector{T}) where {S,T}
    copyto!(d.yCur, y0); copyto!(d.yPrev, y0)
    fill!(d.carry, zero(T))
    d.tCur = d.tStart = t0
    d.evaluations = 0; d.accepted = 0; d.rejected = 0
    evaluate!(d, 1, t0, d.yCur)
    d.h = initialStep(d)
    d.facOld = 1e-4; d.rejectedLast = false; d.fsalPending = false; d.denseValid = false
    nothing
end

function computeStages!(d::Dop853{S,T}, h::Float64) where {S,T}
    n = d.n; k = d.k; y = d.yCur; stage = d.stage; t = d.tCur; tab = tableau(T)
    for s in 2:12
        row = tab.rows[s]; stages = row.stages; coefs = row.coefs; m = length(stages)
        for i in 1:n
            acc = zero(T)
            for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
            stage[i] = y[i] + h * acc
        end
        evaluate!(d, s, t + tab.c[s] * h, stage)
    end
    nothing
end

function computeNewState!(d::Dop853{S,T}, h::Float64) where {S,T}
    n = d.n; k = d.k; y = d.yCur; yNew = d.yNew; bsum = d.bsum; tab = tableau(T)
    stages = tab.B.stages; coefs = tab.B.coefs; m = length(stages)
    finite = true
    for i in 1:n
        acc = zero(T)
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

function errorEstimate(d::Dop853{S,T}, h::Float64) where {S,T}
    nErr = d.n; tab = tableau(T)
    k = d.k; y = d.yCur; yNew = d.yNew; bsum = d.bsum; atol = d.atol; rtol = d.rtol
    stages = tab.ER.stages; coefs = tab.ER.coefs; m = length(stages)
    k1 = k[1]; k9 = k[9]; k12 = k[12]
    err5 = zero(T); err3 = zero(T)
    for i in 1:nErr
        sk = atol + rtol * max(abs(y[i]), abs(yNew[i]))
        e3 = bsum[i] - tab.BHH1 * k1[i] - tab.BHH2 * k9[i] - tab.BHH3 * k12[i]
        e5 = zero(T)
        for q in 1:m; e5 += coefs[q] * k[stages[q]][i]; end
        q3 = e3 / sk; q5 = e5 / sk
        err3 += q3 * q3
        err5 += q5 * q5
    end
    v5 = val(err5); v3 = val(err3)
    deno = v5 + 0.01 * v3
    deno <= 0 && (deno = 1.0)
    abs(h) * v5 * sqrt(1 / (nErr * deno))
end

function step!(d::Dop853{S,T}) where {S,T}
    if d.fsalPending
        k1 = d.k[1]; d.k[1] = d.k[13]; d.k[13] = k1
        d.fsalPending = false
    end
    d.denseValid = false
    h = d.h
    rejections = 0
    while true
        if 0.1 * abs(h) <= abs(val(d.tCur)) * EPS
            d.h = h; return TOOSMALL
        end
        computeStages!(d, h)
        finite = computeNewState!(d, h)
        err = finite ? errorEstimate(d, h) : Inf
        if err <= 1
            copyto!(d.yPrev, d.yCur)
            d.tStart = d.tCur
            tNew = d.tCur + h
            d.hLast = h
            evaluate!(d, 13, tNew, d.yNew)
            copyto!(d.yCur, d.yNew); copyto!(d.carry, d.carryNew)
            d.tCur = tNew
            fac11 = p8(err)
            fac = max(1 / MAXFACTOR, min(1 / MINFACTOR, fac11 / 1 / SAFETY))
            hNew = h / fac
            d.facOld = max(err, 1e-4)
            d.rejectedLast && (hNew = 1.0 * min(abs(hNew), abs(h)))
            d.h = hNew
            d.rejectedLast = false
            d.accepted += 1
            d.fsalPending = true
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

function computeDense!(d::Dop853{S,T}) where {S,T}
    n = d.n; k = d.k; h = d.hLast; t0 = d.tStart; y0 = d.yPrev; stage = d.stage; tab = tableau(T)
    for s in 14:16
        row = tab.rows[s]; stages = row.stages; coefs = row.coefs; m = length(stages)
        for i in 1:n
            acc = zero(T)
            for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
            stage[i] = y0[i] + h * acc
        end
        evaluate!(d, s, t0 + tab.c[s] * h, stage)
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
        row = tab.D[K]; stages = row.stages; coefs = row.coefs; m = length(stages); rK = r[4+K]
        for i in 1:n
            acc = zero(T)
            for q in 1:m; acc += coefs[q] * k[stages[q]][i]; end
            rK[i] = h * acc
        end
    end
    d.denseValid = true
    nothing
end

# t: a time of the stepper's own independent variable (may carry a tangent).
function interpolate!(d::Dop853{S,T}, t::T, out::Vector{T}) where {S,T}
    if t == d.tCur && tan1(t) == tan1(d.tCur)
        copyto!(out, d.yCur); return
    end
    d.fsalPending || error("interpolate: no step to interpolate")
    if t == d.tStart && tan1(t) == tan1(d.tStart)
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

# --- physical time ------------------------------------------------------------------------------------

const TI = 9

function sAtTime(st::Dop853{LCPair{T,C},T}, t::Float64, scratch::Vector{T}) where {T,C}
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
        abs(next - s) <= 2 * epsof(T) * max(abs(lo), abs(hi), 1e-300) && return next
        s = next
    end
    s
end

# --- switching ----------------------------------------------------------------------------------------

const ENTER = Ref(0.1); const LEAVE = Ref(0.2)     # switching thresholds (Refs so a diagnostic can vary them)
const NOPAIR = (-1, -1)
const PAIRS3 = ((0, 1), (0, 2), (1, 2))

function pairRatio(q, pair::Tuple{Int,Int})
    i, j = pair; k = 3 - i - j
    dij = hyp(q[2j+1] - q[2i+1], q[2j+2] - q[2i+2])
    dik = hyp(q[2k+1] - q[2i+1], q[2k+2] - q[2i+2])
    djk = hyp(q[2k+1] - q[2j+1], q[2k+2] - q[2j+2])
    dij / min(dik, djk)
end
function chooseChart(q, current::Tuple{Int,Int})
    current != NOPAIR && pairRatio(q, current) <= LEAVE[] && return current
    best = NOPAIR; bestRatio = ENTER[]
    for pair in PAIRS3
        ratio = val(pairRatio(q, pair))
        if ratio < bestRatio
            best = pair; bestRatio = ratio
        end
    end
    best
end

mutable struct Switcher{T,C}
    system::NBody
    tol::Float64
    cartesian::Dop853{NBody,T}
    nextLC::Union{Nothing,Dop853{LCPair{T,C},T}}
    lastLC::Union{Nothing,Dop853{LCPair{T,C},T}}
    tCur::T; tStart::T
    yCur::Vector{T}; yPrev::Vector{T}
    hasStep::Bool
    switches::Int
    mt0::T; c0x::T; c0y::T; ux::T; uy::T
    frame::Vector{T}; w::Vector{T}
    evaluations::Int; accepted::Int; rejected::Int
end
Switcher(system::NBody, ::Type{T}, tol::Float64) where {T} = Switcher{T,ctype(T)}(system, tol, Dop853(system, T, tol), nothing, nothing, T(NaN), T(NaN),
    zeros(T, 12), zeros(T, 12), false, 0, zero(T), zero(T), zero(T), zero(T), zero(T), zeros(T, 12), zeros(T, 9), 0, 0, 0)

function fromFrame!(s::Switcher, frame, t, out)
    cx = s.c0x + s.ux * (t - s.mt0); cy = s.c0y + s.uy * (t - s.mt0)
    for i in 0:2
        out[2i+1] = frame[2i+1] + cx
        out[2i+2] = frame[2i+2] + cy
        out[6+2i+1] = frame[6+2i+1] + s.ux
        out[6+2i+2] = frame[6+2i+2] + s.uy
    end
    nothing
end

function enter!(s::Switcher{T}, chart::Tuple{Int,Int}, t::T, y::Vector{T}) where {T}
    if chart == NOPAIR
        reset!(s.cartesian, t, y)
        return nothing
    end
    pair = LCPair(s.system.m, chart[1], chart[2], energy(s.system, y))
    w = zeros(T, 9)
    fromCartesian!(pair, y, t, w)
    st = Dop853(pair, T, s.tol)
    reset!(st, zero(T), w)
    st
end

function reset!(s::Switcher{T}, t0::T, y0::Vector{T}) where {T}
    m = s.system.m; M = m[1] + m[2] + m[3]
    s.mt0 = t0
    MM = 0.0; cx = zero(T); cy = zero(T)
    for i in 0:2
        MM += m[i+1]; cx += m[i+1] * y0[2i+1]; cy += m[i+1] * y0[2i+2]
    end
    s.c0x = cx / MM; s.c0y = cy / MM
    px = zero(T); py = zero(T)
    for i in 0:2
        px += m[i+1] * y0[6+2i+1]; py += m[i+1] * y0[6+2i+2]
    end
    s.ux = px / M; s.uy = py / M
    M2 = 0.0; cx = zero(T); cy = zero(T); ux = zero(T); uy = zero(T)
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
    s.hasStep = false
    nothing
end

function step!(s::Switcher{T}) where {T}
    lc = s.nextLC
    if lc === nothing
        st = s.cartesian
        ev = st.evaluations; rj = st.rejected
        status = step!(st)
        s.evaluations += st.evaluations - ev; s.rejected += st.rejected - rj
        status != OK && return status
        copyto!(s.yPrev, s.yCur); s.tStart = s.tCur
        s.lastLC = nothing
        copyto!(s.frame, st.yCur)
        s.tCur = st.tCur
        current = NOPAIR
    else
        ev = lc.evaluations; rj = lc.rejected
        status = step!(lc)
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
    s.hasStep = true
    chart = chooseChart(s.frame, current)
    if chart != current
        s.nextLC = enter!(s, chart, s.tCur, s.frame)
        s.switches += 1
    end
    OK
end

# The Cartesian state at the physical time t (a plain number), into out.
function interpolate!(s::Switcher{T}, t::Float64, out::Vector{T}) where {T}
    if t == val(s.tCur) && notan(s.tCur)
        copyto!(out, s.yCur); return
    end
    s.hasStep || error("interpolate: no step to interpolate")
    if t == val(s.tStart) && notan(s.tStart)
        copyto!(out, s.yPrev); return
    end
    ((t - val(s.tStart)) * (t - val(s.tCur)) <= 0) || error("interpolate: outside the last step")
    lc = s.lastLC
    if lc === nothing
        interpolate!(s.cartesian, T(t), s.frame)
    else
        interpolate!(lc, sAtTime(lc, t, s.w), s.w)
        toCartesian!(lc.system, s.w, s.frame)
    end
    fromFrame!(s, s.frame, T(t), out)
    nothing
end

# --- the escape test of the double stage (0-based bodies, as the JS) -----------------------------------

dist0(q, i, j) = hyp(q[2i+1] - q[2j+1], q[2i+2] - q[2j+2])
size3(q) = max(dist0(q, 0, 1), dist0(q, 0, 2), dist0(q, 1, 2))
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
        R = hyp(Rx, Ry); rij = dist0(y, i, j)
        (R < 5 * L0 || R < 10 * rij || Rx * Vx + Ry * Vy <= 0) && continue
        mu = (mk * Mij) / (mk + Mij); Eout = 0.5 * mu * (Vx * Vx + Vy * Vy) - (mk * Mij) / R
        muij = (mi * mj) / Mij; vx = y[6+2i+1] - y[6+2j+1]; vy = y[6+2i+2] - y[6+2j+2]
        Epair = 0.5 * muij * (vx * vx + vy * vy) - (mi * mj) / rij
        (Eout > 0 && Epair < 0) && return k
    end
    -1
end
