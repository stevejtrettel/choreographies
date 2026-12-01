# First high-precision check of escapes (docs/plans/escape-census.md).
#
# Reads starts from output/julia-check/starts.csv (chosen from the JS horizon
# test, slop/escape-horizon.ts) and integrates each three ways, with no
# regularization:
#   A  Float64,  DP8       tol 1e-13   (double, like the JS runs)
#   B  Double64, Feagin14  tol 1e-28   (double-double, kept)
#   C  Double64, Feagin14  tol 1e-25   (double-double, looser: estimates B's error)
# Every CHECK_DT all three land exactly on the check time (no interpolation) and
# we compare: A vs B gives the double-precision horizon, C vs B the
# double-double horizon (relative position difference > DIVERGE, as in the
# census). Each run also applies census-core's snapshot escape test, and an
# escape is settled at R > SETTLE · L0 (the JS test saw no snapshot escape
# come back in 1,435).
#
#   julia -t auto slop/julia/horizon.jl [name=starts] [first_n]
#
# Reads output/julia-check/<name>.csv, writes output/julia-check/results-<name>.csv.

using OrdinaryDiffEq, OrdinaryDiffEqHighOrderRK, OrdinaryDiffEqFeagin, DoubleFloats, Printf

const CHECK_DT = 0.25
const DIVERGE = 1e-3
const SETTLE = 20
const TMAX = 2000.0
const MAX_SECONDS = 300.0   # per start, all runs together

# --- Newtonian three-body problem, equal masses 1, G = 1. u = [q1 q2 q3 | v1 v2 v3] ---------

function f!(du, u, p, t)
    @inbounds begin
        for k in 1:6
            du[k] = u[6+k]
            du[6+k] = zero(eltype(u))
        end
        for (i, j) in ((1, 2), (1, 3), (2, 3))
            dx = u[2j-1] - u[2i-1]; dy = u[2j] - u[2i]
            r2 = dx * dx + dy * dy
            inv3 = 1 / (r2 * sqrt(r2))
            du[6+2i-1] += dx * inv3; du[6+2i] += dy * inv3
            du[6+2j-1] -= dx * inv3; du[6+2j] -= dy * inv3
        end
    end
    nothing
end

dist(u, i, j) = hypot(u[2i-1] - u[2j-1], u[2i] - u[2j])
sz(u) = max(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3))

"Free-fall start (x, y) in the centre-of-mass frame at energy −1, computed in type T."
function start(::Type{T}, x, y) where {T}
    q = T[-0.5, 0, 0.5, 0, T(x), T(y)]
    cx = (q[1] + q[3] + q[5]) / 3; cy = (q[2] + q[4] + q[6]) / 3
    q[1:2:5] .-= cx; q[2:2:6] .-= cy
    U = 1 / dist(q, 1, 2) + 1 / dist(q, 1, 3) + 1 / dist(q, 2, 3)
    q .*= U   # H = −U at rest; scaling positions by λ = H/E = U gives H = −1
    vcat(q, zeros(T, 6))
end

"Distance of body k from the centre of mass of the other two."
function outerR(u, k)
    i = mod1(k + 1, 3); j = mod1(k + 2, 3)
    hypot(u[2k-1] - (u[2i-1] + u[2j-1]) / 2, u[2k] - (u[2i] + u[2j]) / 2)
end

"census-core's snapshot escape test (equal masses): the escaping body 1..3, or 0."
function escaped(u, L0)
    for k in 1:3
        i = mod1(k + 1, 3); j = mod1(k + 2, 3)
        cx = (u[2i-1] + u[2j-1]) / 2; cy = (u[2i] + u[2j]) / 2
        ux = (u[6+2i-1] + u[6+2j-1]) / 2; uy = (u[6+2i] + u[6+2j]) / 2
        Rx = u[2k-1] - cx; Ry = u[2k] - cy; Vx = u[6+2k-1] - ux; Vy = u[6+2k] - uy
        R = hypot(Rx, Ry); rij = dist(u, i, j)
        (R < 5L0 || R < 10rij || Rx * Vx + Ry * Vy <= 0) && continue
        Eout = (Vx * Vx + Vy * Vy) / 3 - 2 / R
        vx = u[6+2i-1] - u[6+2j-1]; vy = u[6+2i] - u[6+2j]
        Epair = (vx * vx + vy * vy) / 4 - 1 / rij
        (Eout > 0 && Epair < 0) && return k
    end
    0
end

mutable struct Run
    integ::Any
    L0::Float64
    status::Symbol          # :running, :settled, :failed
    body::Int
    tDetect::Float64        # detection time of the escape that settled
    open::Int; openR::Float64; openT::Float64
    returns::Int            # snapshot escapes that came back
    rmin::Base.RefValue{Float64}   # closest approach, updated every step (callback)
    steps::Int
end

function Run(::Type{T}, alg, tol, x, y) where {T}
    u0 = start(T, x, y)
    prob = ODEProblem(f!, u0, (zero(T), T(TMAX)))
    rmin = Ref(Inf)
    watch = DiscreteCallback((u, t, i) -> (rmin[] = min(rmin[], Float64(min(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3)))); false),
                             i -> nothing; save_positions = (false, false))
    integ = init(prob, alg; abstol = T(tol), reltol = T(tol), save_everystep = false, save_start = false,
                 dense = false, maxiters = 10^8, callback = watch)
    Run(integ, Float64(sz(u0)), :running, 0, NaN, 0, 0.0, 0.0, 0, rmin, 0)
end

function advance!(r::Run, t)
    r.status === :running || return nothing
    step!(r.integ, t - r.integ.t, true)
    if !(r.integ.sol.retcode in (ReturnCode.Default, ReturnCode.Success)) || r.integ.t < t - 1e-9
        r.status = :failed; return nothing
    end
    u = r.integ.u
    if r.open > 0
        R = Float64(outerR(u, r.open))
        if R < 0.5r.openR
            r.returns += 1; r.open = 0
        elseif R > SETTLE * r.L0 && escaped(u, r.L0) == r.open
            r.status = :settled; r.body = r.open; r.tDetect = r.openT
            return u
        end
    end
    if r.open == 0
        k = escaped(u, r.L0)
        k > 0 && (r.open = k; r.openR = Float64(outerR(u, k)); r.openT = t)
    end
    u
end

relerr(a, b) = Float64(maximum(abs(Float64(a[k]) - Float64(b[k])) for k in 1:6) / sz(b))
relerrDD(a, b) = Float64(maximum(abs(a[k] - b[k]) for k in 1:6) / sz(b))

function runstart(x, y)
    t0 = time()
    A = Run(Float64, DP8(), 1e-13, x, y)
    B = Run(Double64, Feagin14(), 1e-28, x, y)
    C = Run(Double64, Feagin14(), 1e-25, x, y)
    tDivAB = NaN; tDivBC = NaN; tA = 0.0; tB = 0.0; tC = 0.0
    t = 0.0
    while t < TMAX
        t += CHECK_DT
        s = time(); a = advance!(A, t); tA += time() - s
        s = time(); b = advance!(B, t); tB += time() - s
        s = time(); c = advance!(C, t); tC += time() - s
        if a !== nothing && b !== nothing && isnan(tDivAB) && relerr(a, b) > DIVERGE; tDivAB = t; end
        if b !== nothing && c !== nothing && isnan(tDivBC) && relerrDD(c, b) > DIVERGE; tDivBC = t; end
        all(r -> r.status !== :running, (A, B, C)) && break
        if time() - t0 > MAX_SECONDS
            for r in (A, B, C); r.status === :running && (r.status = :failed); end
            break
        end
    end
    (; A, B, C, tDivAB, tDivBC, tA, tB, tC, tEnd = t)
end

# --- main -------------------------------------------------------------------------------------

function main()
    root = joinpath(@__DIR__, "..", "..", "output", "julia-check")
    name = isempty(ARGS) ? "starts" : ARGS[1]
    lines = readlines(joinpath(root, "$(name).csv"))
    header = split(lines[1], ","); rows = [Dict(zip(header, split(l, ","))) for l in lines[2:end]]
    n = length(ARGS) < 2 ? length(rows) : min(length(rows), parse(Int, ARGS[2]))
    rows = rows[1:n]
    println("$(n) starts on $(Threads.nthreads()) threads")
    out = Vector{String}(undef, n)
    done = Threads.Atomic{Int}(0)
    Threads.@threads :dynamic for k in 1:n
        r = rows[k]
        x = parse(Float64, r["x"]); y = parse(Float64, r["y"])
        res = runstart(x, y)
        f(v) = isnan(v) ? "" : @sprintf("%.2f", v)
        rs(run) = string(run.status, ",", run.body, ",", f(run.tDetect), ",", run.returns, ",", @sprintf("%.2e", run.rmin[]))
        out[k] = join((r["id"], r["group"], r["x"], r["y"], r["tDivPQ"], r["tEscP"], r["bodyP"], r["bodyQ"], r["bodyP14"],
                       rs(res.A), rs(res.B), rs(res.C), f(res.tDivAB), f(res.tDivBC), f(res.tEnd),
                       @sprintf("%.1f", res.tA), @sprintf("%.1f", res.tB), @sprintf("%.1f", res.tC)), ",")
        Threads.atomic_add!(done, 1)
        println("  $(done[])/$n  id $(r["id"]) $(r["group"])  A $(res.A.status) $(res.A.body)  B $(res.B.status) $(res.B.body)  C $(res.C.status) $(res.C.body)  div AB $(f(res.tDivAB)) BC $(f(res.tDivBC))  s $(round(res.tA + res.tB + res.tC, digits = 1))")
        flush(stdout)
    end
    head = "id,group,x,y,tDivPQ,tEscP,bodyP,bodyQ,bodyP14," *
           join(("$(n)_status,$(n)_body,$(n)_tDetect,$(n)_returns,$(n)_rmin" for n in ("A", "B", "C")), ",") *
           ",tDivAB,tDivBC,tEnd,secA,secB,secC"
    file = joinpath(root, "results-$(name)$(length(ARGS) < 2 ? "" : "-$(n)").csv")
    write(file, join([head; out], "\n") * "\n")
    println("wrote $file")
end

main()
