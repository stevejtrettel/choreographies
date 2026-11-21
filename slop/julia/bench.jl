# Integrator benchmark for the escape map (docs/plans/escape-wedge.md §6).
#
# Methods, each as a trust pair (B at tol, C at a looser tol; same trust rule as
# escape-dd.jl), with the exit rules of escape-wedge.md §4 (stop as soon as the
# verdict is fixed):
#   I1    Feagin14, Double64, Cartesian                 tol 1e-28 / 1e-25   (the old method)
#   I2dd  Taylor series, Double64, Cartesian            tol 1e-28 / 1e-25
#   I3dd  Taylor series, Double64, triangle sides       tol 1e-28 / 1e-25
#   I2qd  Taylor series, Float64x4 (~64 digits), Cart.  tol 1e-60 / 1e-57
#   I3qd  Taylor series, Float64x4, triangle sides      tol 1e-60 / 1e-57
#   I3td  Taylor series, Float64x3 (~48 digits), sides  tol 1e-44 / 1e-41   (added 2026-11-20)
#
# "Triangle sides" (Lagrange's form): the state is the three side vectors
# r12 = q2 − q1, r23 = q3 − q2, r31 = q1 − q3 and their velocities, with
#   r̈_ij = −(m_i + m_j) r_ij/|r_ij|³ + m_k (r_jk/|r_jk|³ + r_ki/|r_ki|³),
# so a close pair's separation is never the difference of two large numbers.
#
# Taylor method: coefficients by the standard recurrences (w = |r|², s = w^(−3/2),
# G = r s), order p = ⌈−ln(tol)/2⌉ + 1, step from the last two coefficients
# (Jorba & Zou 2005) with a relative tolerance per block (Cartesian: all positions,
# all velocities; sides: each side and each side velocity separately).
#
#   julia -t 18 slop/julia/bench.jl --test        integrator checks on 5 points
#   julia -t 18 slop/julia/bench.jl [methods...]   the benchmark (resumable)
#
# Reads output/escape-bench/sample.json; appends to output/escape-bench/results.jsonl.

using OrdinaryDiffEq, OrdinaryDiffEqFeagin, DoubleFloats, MultiFloats, JSON, Printf, Dates
Base.Float32(x::MultiFloat{Float64,N}) where {N} = Float32(Float64(x))

const CHECK_DT = 0.25
const DIVERGE = 1e-3
const SETTLE = 20
const TMAX = 2000.0
const PAIRS = ((1, 2), (2, 3), (3, 1))   # side a joins bodies PAIRS[a]; r_a = q_j − q_i

# --- helpers on a Cartesian state u = [q | v] (any number type) ----------------------------

hyp(x, y) = sqrt(x * x + y * y)
dist(u, i, j) = hyp(u[2i-1] - u[2j-1], u[2i] - u[2j])
sz(u) = max(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3))
relerr(a, b) = Float64(maximum(abs(a[k] - b[k]) for k in 1:6) / sz(b))   # positions only, as in escape-dd.jl

function jsplit(u, m, k)
    i = mod1(k + 1, 3); j = mod1(k + 2, 3); Mij = m[i] + m[j]
    cx = (m[i] * u[2i-1] + m[j] * u[2j-1]) / Mij; cy = (m[i] * u[2i] + m[j] * u[2j]) / Mij
    ux = (m[i] * u[6+2i-1] + m[j] * u[6+2j-1]) / Mij; uy = (m[i] * u[6+2i] + m[j] * u[6+2j]) / Mij
    Rx = u[2k-1] - cx; Ry = u[2k] - cy; Vx = u[6+2k-1] - ux; Vy = u[6+2k] - uy
    rx = u[2j-1] - u[2i-1]; ry = u[2j] - u[2i]; vx = u[6+2j-1] - u[6+2i-1]; vy = u[6+2j] - u[6+2i]
    mu = m[k] * Mij / (m[k] + Mij); muij = m[i] * m[j] / Mij
    R = hyp(Rx, Ry); r = hyp(rx, ry)
    Eout = mu * (Vx^2 + Vy^2) / 2 - m[k] * Mij / R
    Epair = muij * (vx^2 + vy^2) / 2 - m[i] * m[j] / r
    (; i, j, R = Float64(R), r = Float64(r), radial = Float64(Rx * Vx + Ry * Vy), Eout = Float64(Eout), Epair = Float64(Epair))
end

"Snapshot escape test (as in stage 1 and escape-dd.jl): escaping body 1..3, or 0."
function escaped(u, m, L0)
    for k in 1:3
        s = jsplit(u, m, k)
        (s.R < 5L0 || s.R < 10s.r || s.radial <= 0) && continue
        (s.Eout > 0 && s.Epair < 0) && return k
    end
    0
end

function energy(u, m)
    E = zero(eltype(u))
    for i in 1:3; E += m[i] * (u[6+2i-1]^2 + u[6+2i]^2) / 2; end
    for (i, j) in ((1, 2), (1, 3), (2, 3)); E -= m[i] * m[j] / dist(u, i, j); end
    E
end

# --- I1: Feagin14 on the Cartesian equations (as escape-dd.jl) ----------------------------

function f!(du, u, m, t)
    @inbounds begin
        for k in 1:6; du[k] = u[6+k]; du[6+k] = zero(eltype(u)); end
        for (i, j) in ((1, 2), (1, 3), (2, 3))
            dx = u[2j-1] - u[2i-1]; dy = u[2j] - u[2i]
            r2 = dx * dx + dy * dy; inv3 = 1 / (r2 * sqrt(r2))
            du[6+2i-1] += m[j] * dx * inv3; du[6+2i] += m[j] * dy * inv3
            du[6+2j-1] -= m[i] * dx * inv3; du[6+2j] -= m[i] * dy * inv3
        end
    end
    nothing
end

mutable struct FeaginStepper{T}
    integ::Any
    rmin::Base.RefValue{Float64}
end
function FeaginStepper(::Type{T}, y0, m, tol) where {T}
    rmin = Ref(Inf)
    watch = DiscreteCallback((u, t, i) -> (rmin[] = min(rmin[], Float64(min(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3)))); false),
                             i -> nothing; save_positions = (false, false))
    prob = ODEProblem(f!, T.(y0), (zero(T), T(TMAX)), T.(m))
    integ = init(prob, Feagin14(); abstol = T(tol), reltol = T(tol), save_everystep = false, save_start = false,
                 dense = false, maxiters = 10^8, callback = watch)
    FeaginStepper{T}(integ, rmin)
end
function advance!(s::FeaginStepper, t)
    step!(s.integ, t - s.integ.t, true)
    (s.integ.sol.retcode in (ReturnCode.Default, ReturnCode.Success)) && s.integ.t >= t - 1e-9
end
cart(s::FeaginStepper) = s.integ.u
steps(s::FeaginStepper) = s.integ.stats.naccept
rmin(s::FeaginStepper) = s.rmin[]

# --- I2 / I3: Taylor series --------------------------------------------------------------

mutable struct TaylorStepper{T}
    sides::Bool          # false: Cartesian [q | v]; true: triangle sides [r12 r23 r31 | their velocities]
    m::NTuple{3,T}; M::T
    p::Int; tol::Float64
    x::Vector{T}; t::T
    X::Matrix{T}         # 12 × (p+1): Taylor coefficients of the state
    DX::Matrix{T}; DY::Matrix{T}; W::Matrix{T}; S::Matrix{T}; GX::Matrix{T}; GY::Matrix{T}   # 3 × (p+1), per side
    u::Vector{T}         # Cartesian state at t
    rmin::Float64
    nsteps::Int
    σ::Float64           # time scale of the series: coefficients are of x(t + σ τ), so they stay O(1) (no overflow at high order)
end

function TaylorStepper(::Type{T}, y0, m, tol; sides::Bool) where {T}
    p = ceil(Int, -log(tol) / 2) + 1
    mm = (T(m[1]), T(m[2]), T(m[3]))
    q = T.(y0)
    x = similar(q)
    if sides
        for (a, (i, j)) in enumerate(PAIRS), d in 0:1
            x[2a-1+d] = q[2j-1+d] - q[2i-1+d]           # exact for the start: one subtraction in Float64-representable data
            x[6+2a-1+d] = q[6+2j-1+d] - q[6+2i-1+d]
        end
    else
        x .= q
    end
    z() = zeros(T, 3, p + 1)
    s = TaylorStepper{T}(sides, mm, sum(mm), p, tol, x, zero(T), zeros(T, 12, p + 1), z(), z(), z(), z(), z(), z(), similar(q), Inf, 0, 1.0)
    tocart!(s)
    # First σ: a tenth of the free-fall time of the closest pair.
    r = Float64(min(dist(s.u, 1, 2), dist(s.u, 1, 3), dist(s.u, 2, 3)))
    s.σ = 0.1 * sqrt(r^3 / Float64(s.M))
    s
end

"Cartesian state from the current x (sides: centre of mass at rest at the origin)."
function tocart!(s::TaylorStepper{T}) where {T}
    if !s.sides; s.u .= s.x; return s.u; end
    m1, m2, m3 = s.m; M = s.M; x = s.x; u = s.u
    for off in (0, 6), d in 0:1
        r12 = x[off+1+d]; r31 = x[off+5+d]
        q1 = (m3 * r31 - m2 * r12) / M
        u[off+1+d] = q1; u[off+3+d] = q1 + r12; u[off+5+d] = q1 - r31
    end
    u
end

"All Taylor coefficients at the current point, orders 0..p."
function jet!(s::TaylorStepper{T}) where {T}
    p = s.p; X = s.X; DX = s.DX; DY = s.DY; W = s.W; S = s.S; GX = s.GX; GY = s.GY
    m1, m2, m3 = s.m; α = T(-3) / 2; σ = T(s.σ)
    @inbounds begin
        for c in 1:12; X[c, 1] = s.x[c]; end
        for n in 0:p-1
            for a in 1:3
                if s.sides
                    DX[a, n+1] = X[2a-1, n+1]; DY[a, n+1] = X[2a, n+1]
                else
                    i, j = PAIRS[a]
                    DX[a, n+1] = X[2j-1, n+1] - X[2i-1, n+1]; DY[a, n+1] = X[2j, n+1] - X[2i, n+1]
                end
                acc = zero(T)
                for l in 0:n; acc += DX[a, l+1] * DX[a, n-l+1] + DY[a, l+1] * DY[a, n-l+1]; end
                W[a, n+1] = acc
                if n == 0
                    S[a, 1] = 1 / (acc * sqrt(acc))
                else
                    acc = zero(T)
                    for l in 0:n-1; acc += (α * (n - l) - l) * W[a, n-l+1] * S[a, l+1]; end
                    S[a, n+1] = acc / (n * W[a, 1])
                end
                gx = zero(T); gy = zero(T)
                for l in 0:n; gx += DX[a, l+1] * S[a, n-l+1]; gy += DY[a, l+1] * S[a, n-l+1]; end
                GX[a, n+1] = gx; GY[a, n+1] = gy
            end
            k1 = (n + 1) / σ   # d/dτ = σ d/dt: each derivative order gains a factor σ
            for c in 1:6; X[c, n+2] = X[6+c, n+1] / k1; end
            if s.sides
                # side 1 (1,2), third 3; side 2 (2,3), third 1; side 3 (3,1), third 2
                X[7, n+2]  = (-(m1 + m2) * GX[1, n+1] + m3 * (GX[2, n+1] + GX[3, n+1])) / k1
                X[8, n+2]  = (-(m1 + m2) * GY[1, n+1] + m3 * (GY[2, n+1] + GY[3, n+1])) / k1
                X[9, n+2]  = (-(m2 + m3) * GX[2, n+1] + m1 * (GX[3, n+1] + GX[1, n+1])) / k1
                X[10, n+2] = (-(m2 + m3) * GY[2, n+1] + m1 * (GY[3, n+1] + GY[1, n+1])) / k1
                X[11, n+2] = (-(m3 + m1) * GX[3, n+1] + m2 * (GX[1, n+1] + GX[2, n+1])) / k1
                X[12, n+2] = (-(m3 + m1) * GY[3, n+1] + m2 * (GY[1, n+1] + GY[2, n+1])) / k1
            else
                # body i gains m_j G_a, body j loses m_i G_a, for side a = (i, j)
                ax = (m2 * GX[1, n+1] - m3 * GX[3, n+1]); ay = (m2 * GY[1, n+1] - m3 * GY[3, n+1])     # body 1: sides 1 (as i) and 3 (as j)
                bx = (m3 * GX[2, n+1] - m1 * GX[1, n+1]); by = (m3 * GY[2, n+1] - m1 * GY[1, n+1])     # body 2: sides 2 (as i) and 1 (as j)
                cx = (m1 * GX[3, n+1] - m2 * GX[2, n+1]); cy = (m1 * GY[3, n+1] - m2 * GY[2, n+1])     # body 3: sides 3 (as i) and 2 (as j)
                X[7, n+2] = ax / k1; X[8, n+2] = ay / k1; X[9, n+2] = bx / k1; X[10, n+2] = by / k1; X[11, n+2] = cx / k1; X[12, n+2] = cy / k1
            end
        end
    end
    nothing
end

"Step size from the last two coefficients, per block with its own scale (Jorba–Zou)."
function stepsize(s::TaylorStepper)
    p = s.p; X = s.X; h = Inf
    # Velocity scale floor: the orbital speed of the block's own separation, so a start from rest is fine.
    blocks = s.sides ? ((1:2, 7:8, 1), (3:4, 9:10, 2), (5:6, 11:12, 3)) : ((1:6, 7:12, 0),)
    for (P, V, a) in blocks
        rs = s.sides ? sqrt(Float64(s.W[a, 1])) : Float64(maximum(abs, @view s.x[P]))
        rmin_b = s.sides ? rs : sqrt(Float64(minimum(@view s.W[:, 1])))
        vs = max(Float64(maximum(abs, @view s.x[V])), sqrt(Float64(s.M) / rmin_b))
        for (blk, scale) in ((P, rs), (V, vs)), mo in (p - 1, p)
            c = 0.0
            for k in blk; c = max(c, abs(Float64(X[k, mo+1]))); end
            c > 0 && (h = min(h, exp((log(s.tol * scale) - log(c)) / mo)))
        end
    end
    h
end

function advance!(s::TaylorStepper{T}, t) where {T}
    tt = T(t); n0 = s.nsteps
    while s.t < tt
        s.nsteps - n0 > 200_000 && return false   # stalled inside one check interval
        jet!(s)
        for a in 1:3; s.rmin = min(s.rmin, sqrt(Float64(s.W[a, 1]))); end
        h = s.σ * stepsize(s)            # stepsize() is in τ
        (isfinite(h) && h > 1e-40) || return false
        dt = tt - s.t
        last = h >= Float64(dt)
        hh = last ? dt : T(h)
        hτ = hh / T(s.σ)
        @inbounds for c in 1:12
            acc = s.X[c, s.p+1]
            for n in s.p:-1:1; acc = acc * hτ + s.X[c, n]; end
            s.x[c] = acc
        end
        s.t = last ? tt : s.t + hh
        last || (s.σ = h)                # next series in units of the step just taken
        s.nsteps += 1
        isfinite(Float64(s.x[1])) || return false
    end
    tocart!(s)
    true
end
cart(s::TaylorStepper) = s.u
steps(s::TaylorStepper) = s.nsteps
rmin(s::TaylorStepper) = s.rmin

# --- one start, a trust pair, with exit rules -------------------------------------------

mutable struct Track
    st::Any; m::Vector{Float64}; L0::Float64
    status::Symbol; body::Int; tDetect::Float64
    open::Int; openR::Float64; openT::Float64; returns::Int
    lastClose::Vector{Float64}
end
Track(st, m, L0) = Track(st, m, L0, :running, 0, NaN, 0, 0.0, 0.0, 0, zeros(3))

function step_track!(r::Track, t)
    r.status === :running || return nothing
    if !advance!(r.st, t); r.status = :failed; return nothing; end
    u = cart(r.st)
    for k in 1:3; jsplit(u, r.m, k).R < 2r.L0 && (r.lastClose[k] = t); end
    if r.open > 0
        R = jsplit(u, r.m, r.open).R
        if R < 0.5r.openR
            r.returns += 1; r.open = 0
        elseif R > SETTLE * r.L0 && escaped(u, r.m, r.L0) == r.open
            r.status = :settled; r.body = r.open; r.tDetect = r.openT
            return u
        end
    end
    if r.open == 0
        k = escaped(u, r.m, r.L0)
        k > 0 && (r.open = k; r.openR = jsplit(u, r.m, k).R; r.openT = t)
    end
    u
end

const METHODS = Dict(
    "I1"   => (cap = 120.0, mk = (y0, m, tol) -> FeaginStepper(Double64, y0, m, tol), tols = (1e-28, 1e-25)),
    "I2dd" => (cap = 120.0, mk = (y0, m, tol) -> TaylorStepper(Double64, y0, m, tol; sides = false), tols = (1e-28, 1e-25)),
    "I3dd" => (cap = 120.0, mk = (y0, m, tol) -> TaylorStepper(Double64, y0, m, tol; sides = true), tols = (1e-28, 1e-25)),
    "I2qd" => (cap = 300.0, mk = (y0, m, tol) -> TaylorStepper(Float64x4, y0, m, tol; sides = false), tols = (1e-60, 1e-57)),
    "I3qd" => (cap = 300.0, mk = (y0, m, tol) -> TaylorStepper(Float64x4, y0, m, tol; sides = true), tols = (1e-60, 1e-57)),
    "I3td" => (cap = 300.0, mk = (y0, m, tol) -> TaylorStepper(Float64x3, y0, m, tol; sides = true), tols = (1e-44, 1e-41)),
)

function runpoint(y0, m, method; tmax = TMAX, cap = METHODS[method].cap)
    M = METHODS[method]; t0 = time()
    L0 = Float64(sz(y0))
    B = Track(M.mk(y0, m, M.tols[1]), m, L0); C = Track(M.mk(y0, m, M.tols[2]), m, L0)
    tDiv = NaN; t = 0.0; stop = "tmax"; tDivSeen = NaN
    while t < tmax
        t += CHECK_DT
        b = step_track!(B, t); c = step_track!(C, t)
        (B.status === :failed || C.status === :failed) && (stop = "failed"; break)
        if b !== nothing && c !== nothing && isnan(tDiv) && relerr(c, b) > DIVERGE; tDiv = t; end
        (B.status !== :running && C.status !== :running) && (stop = "both settled"; break)
        # Exit rule: diverged and B has no escape candidate open, so B can no longer detect an escape before tDiv.
        if !isnan(tDiv) && B.status === :running && B.open == 0; stop = "diverged"; break; end
        if time() - t0 > cap
            for r in (B, C); r.status === :running && (r.status = :failed); end
            stop = "cap"; break
        end
    end
    code = if B.status === :failed || C.status === :failed
        5
    elseif B.status === :settled && C.status === :settled
        !isnan(tDiv) && tDiv <= B.tDetect ? 3 : (B.body == C.body ? B.body - 1 : 4)
    elseif !isnan(tDiv)
        3
    else
        6
    end
    sec = time() - t0
    Dict{String,Any}("code" => code, "stop" => stop, "body" => B.body - 1, "tDetect" => isnan(B.tDetect) ? nothing : B.tDetect,
        "openT" => B.open > 0 || B.status === :settled ? B.openT : nothing,
        "tLast" => B.body > 0 ? B.lastClose[B.body] : nothing, "tDiv" => isnan(tDiv) ? nothing : tDiv, "tEnd" => t,
        "sec" => round(sec, digits = 3), "msPerT" => round(1000sec / t, digits = 2),
        "stepsB" => steps(B.st), "stepsC" => steps(C.st), "rmin" => rmin(B.st), "returns" => B.returns + C.returns)
end

# --- checks of the integrators ------------------------------------------------------------

function sides_of(u)
    [u[2j-1+d] - u[2i-1+d] for (i, j) in PAIRS for d in 0:1]
end

function test(sample)
    m = [1.0, 1.0, 1.0]
    println("checks on 5 points, t = 0 → 10: max side difference relative to size; energy drift; ms per time unit")
    for p in sample[1:40:200]
        y0 = Float64.(p["y0"])
        ref = FeaginStepper(Double64, y0, m, 1e-28)
        ts = time(); advance!(ref, 10.0); tref = time() - ts
        uref = cart(ref); E0 = energy(Double64.(y0), Double64.(m)); L = Float64(sz(uref))
        @printf("point (%d,%d) %s: Feagin14 dd %.0f ms/t, energy drift %.1e\n", p["i"], p["j"], p["stratum"], 100tref, Float64(energy(uref, Double64.(m)) - E0))
        for (name, mk) in (("I2dd", y -> TaylorStepper(Double64, y, m, 1e-28; sides = false)), ("I3dd", y -> TaylorStepper(Double64, y, m, 1e-28; sides = true)),
                           ("I2qd", y -> TaylorStepper(Float64x4, y, m, 1e-60; sides = false)), ("I3qd", y -> TaylorStepper(Float64x4, y, m, 1e-60; sides = true)))
            s = mk(y0); ts = time(); ok = advance!(s, 10.0); dt = time() - ts
            u = cart(s); d = Float64(maximum(abs.(BigFloat.(sides_of(u)) .- BigFloat.(sides_of(uref))))) / L
            @printf("   %-5s ok=%s  vs Feagin %.1e  energy drift %.1e  %.0f ms/t  %d steps\n", name, ok, d, Float64(energy(u, eltype(u).(m)) - energy(eltype(u).(y0), eltype(u).(m))), 100dt, steps(s))
        end
        # 64-digit Cartesian vs sides: should agree far beyond double-double
        a = TaylorStepper(Float64x4, y0, m, 1e-60; sides = false); b = TaylorStepper(Float64x4, y0, m, 1e-60; sides = true)
        advance!(a, 10.0); advance!(b, 10.0)
        @printf("   I2qd vs I3qd: %.1e\n", Float64(maximum(abs.(sides_of(cart(a)) .- sides_of(cart(b)))) / L))
    end
end

# Long-budget rerun of chosen starts: output/escape-bench/long-points.json ([{i, j}]),
#   julia -t 18 bench.jl --long <method> <tmax> <cap seconds> [points file]   → long.jsonl (I3qd) or long-<method>.jsonl
function long(root, sample)
    k = findfirst(==("--long"), ARGS); meth = ARGS[k+1]; tmax = parse(Float64, ARGS[k+2]); cap = parse(Float64, ARGS[k+3])
    pf = length(ARGS) >= k + 4 ? ARGS[k+4] : "long-points.json"
    want = Set((q["i"], q["j"]) for q in JSON.parsefile(joinpath(root, pf)))
    out = joinpath(root, meth == "I3qd" ? "long.jsonl" : "long-$meth.jsonl")
    done = Set{Tuple{Int,Int}}()
    isfile(out) && for l in eachline(out); r = JSON.parse(l); push!(done, (r["i"], r["j"])); end
    jobs = [p for p in sample if (p["i"], p["j"]) in want && !((p["i"], p["j"]) in done)]
    lk = ReentrantLock(); n = 0; t0 = time()
    println("$(length(jobs)) long jobs, $meth, tmax $tmax, cap $cap s, $(Threads.nthreads()) threads"); flush(stdout)
    Threads.@threads :dynamic for p in jobs
        rec = try runpoint(Float64.(p["y0"]), [1.0, 1.0, 1.0], meth; tmax = tmax, cap = cap) catch err
            Dict{String,Any}("code" => 5, "stop" => "error", "error" => sprint(showerror, err))
        end
        rec["method"] = meth; rec["i"] = p["i"]; rec["j"] = p["j"]; rec["stratum"] = p["stratum"]; rec["tmax"] = tmax; rec["cap"] = cap
        lock(lk) do
            open(io -> println(io, JSON.json(rec)), out, "a"); n += 1
            @printf("%s  %d/%d  (%d,%d) %s t=%.0f %.0f s
", Dates.format(now(), "HH:MM:SS"), n, length(jobs), p["i"], p["j"], rec["stop"], get(rec, "tEnd", NaN), get(rec, "sec", NaN)); flush(stdout)
        end
    end
    println("all done in $(round(time() - t0)) s")
end

function main()
    root = normpath(joinpath(@__DIR__, "..", "..", "output", "escape-bench"))
    sample = JSON.parsefile(joinpath(root, "sample.json"))
    if "--test" in ARGS; test(sample); return; end
    if "--long" in ARGS; long(root, sample); return; end
    methods = filter(a -> !startswith(a, "--"), ARGS)
    isempty(methods) && (methods = ["I1", "I2dd", "I3dd", "I3qd", "I2qd"])
    out = joinpath(root, "results.jsonl")
    done = Set{String}()
    isfile(out) && for l in eachline(out); r = JSON.parse(l); push!(done, "$(r["method"]) $(r["i"]) $(r["j"])"); end
    jobs = [(meth, p) for meth in methods for p in sample if !("$meth $(p["i"]) $(p["j"])" in done)]
    lk = ReentrantLock(); n = 0; t0 = time()
    println("$(length(jobs)) jobs on $(Threads.nthreads()) threads"); flush(stdout)
    Threads.@threads :dynamic for (meth, p) in jobs
        rec = try runpoint(Float64.(p["y0"]), [1.0, 1.0, 1.0], meth) catch err
            Dict{String,Any}("code" => 5, "stop" => "error", "error" => sprint(showerror, err))
        end
        rec["method"] = meth; rec["i"] = p["i"]; rec["j"] = p["j"]; rec["stratum"] = p["stratum"]
        lock(lk) do
            open(io -> println(io, JSON.json(rec)), out, "a"); n += 1
            n % 20 == 0 && (@printf("%s  %d/%d done, %.0f s\n", Dates.format(now(), "HH:MM:SS"), n, length(jobs), time() - t0); flush(stdout))
        end
    end
    println("all done in $(round(time() - t0)) s")
end

abspath(PROGRAM_FILE) == (@__FILE__) && main()
