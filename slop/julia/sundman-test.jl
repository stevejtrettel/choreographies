# Does a time transformation rescue the 1:10:100 starts that unregularized
# double-double could not settle? (Test for docs/plans/escape-maps.md.)
#
# Same two runs as slop/julia/escape-dd.jl (Feagin14, Double64, tol 1e-28 and
# 1e-25), but integrated in a fictitious time s with
#     dt/ds = (min_ij r_ij)^{3/2},
# the natural time scale of the closest pair, with t carried as a 13th variable.
# Close passes then take about as many steps as wide ones.
#
# Trust here is a proxy (the runs are not compared at equal t): both runs settle
# the same body and their detection times differ by less than 0.5.
#
#   julia -t 2 slop/julia/sundman-test.jl [n_capped=16] [n_diverged=16]
#
# Reads output/escape-maps/1-10-100/{stage1,stage3}; writes output/escape-maps-tests/sundman-1-10-100.jsonl.

using OrdinaryDiffEq, OrdinaryDiffEqFeagin, DoubleFloats, JSON, Printf

const SETTLE = 20
const TMAX = 2000.0
const MAX_SECONDS = 300.0
const RATIOS = [1.0, 10.0, 100.0]
const M = [3m / sum(RATIOS) for m in RATIOS]

dist(u, i, j) = hypot(u[2i-1] - u[2j-1], u[2i] - u[2j])
sz(u) = max(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3))

"Time-transformed Newton: d/ds [q, v, t] = g(q) [v, a(q), 1], g = (min r)^{3/2}."
function f!(du, u, m, s)
    @inbounds begin
        g = min(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3))^(3 // 2)
        for k in 1:6
            du[k] = g * u[6+k]
            du[6+k] = zero(eltype(u))
        end
        for (i, j) in ((1, 2), (1, 3), (2, 3))
            dx = u[2j-1] - u[2i-1]; dy = u[2j] - u[2i]
            r2 = dx * dx + dy * dy
            inv3 = g / (r2 * sqrt(r2))
            du[6+2i-1] += m[j] * dx * inv3; du[6+2i] += m[j] * dy * inv3
            du[6+2j-1] -= m[i] * dx * inv3; du[6+2j] -= m[i] * dy * inv3
        end
        du[13] = g
    end
    nothing
end

function escaped(u, m, L0)
    for k in 1:3
        i = mod1(k + 1, 3); j = mod1(k + 2, 3); Mij = m[i] + m[j]
        cx = (m[i] * u[2i-1] + m[j] * u[2j-1]) / Mij; cy = (m[i] * u[2i] + m[j] * u[2j]) / Mij
        ux = (m[i] * u[6+2i-1] + m[j] * u[6+2j-1]) / Mij; uy = (m[i] * u[6+2i] + m[j] * u[6+2j]) / Mij
        Rx = u[2k-1] - cx; Ry = u[2k] - cy; Vx = u[6+2k-1] - ux; Vy = u[6+2k] - uy
        R = hypot(Rx, Ry); r = dist(u, i, j)
        (R < 5L0 || R < 10r || Rx * Vx + Ry * Vy <= 0) && continue
        mu = m[k] * Mij / (m[k] + Mij); muij = m[i] * m[j] / Mij
        vx = u[6+2j-1] - u[6+2i-1]; vy = u[6+2j] - u[6+2i]
        (mu * (Vx^2 + Vy^2) / 2 - m[k] * Mij / R > 0 && muij * (vx^2 + vy^2) / 2 - m[i] * m[j] / r < 0) && return (k, Float64(R))
    end
    (0, 0.0)
end

"One run: escaping body (1..3) or 0, detection time, end t, status, steps, closest approach."
function run(y0, tol, deadline)
    T = Double64
    u0 = vcat(T.(y0), zero(T)); m = T.(M); L0 = Float64(sz(u0))
    integ = init(ODEProblem(f!, u0, (zero(T), T(1e9)), m), Feagin14(); abstol = T(tol), reltol = T(tol),
                 save_everystep = false, save_start = false, dense = false, maxiters = 10^9)
    openk = 0; openR = 0.0; openT = 0.0; rmin = Inf; steps = 0
    while true
        step!(integ); steps += 1
        u = integ.u; t = Float64(u[13])
        integ.sol.retcode in (ReturnCode.Default, ReturnCode.Success) || return (body = 0, tDet = NaN, t, status = "failed", steps, rmin)
        rmin = min(rmin, Float64(min(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3))))
        if openk > 0
            k, R = escaped(u, m, L0)
            if R == 0.0 || k != openk
                i = mod1(openk + 1, 3); j = mod1(openk + 2, 3)
                Rk = Float64(hypot(u[2openk-1] - (m[i] * u[2i-1] + m[j] * u[2j-1]) / (m[i] + m[j]), u[2openk] - (m[i] * u[2i] + m[j] * u[2j]) / (m[i] + m[j])))
                Rk < 0.5openR && (openk = 0)
            elseif R > SETTLE * L0
                return (body = openk, tDet = openT, t, status = "settled", steps, rmin)
            end
        else
            k, R = escaped(u, m, L0)
            k > 0 && (openk = k; openR = R; openT = t)
        end
        t > TMAX && return (body = 0, tDet = NaN, t, status = "no escape", steps, rmin)
        (steps & 1023) == 0 && time() > deadline && return (body = 0, tDet = NaN, t, status = "capped", steps, rmin)
    end
end

readjsonl(path) = [JSON.parse(l) for l in eachline(path) if !isempty(l) && (try JSON.parse(l); true catch; false end)]

function main()
    ncap = length(ARGS) >= 1 ? parse(Int, ARGS[1]) : 16
    ndiv = length(ARGS) >= 2 ? parse(Int, ARGS[2]) : 16
    root = normpath(joinpath(@__DIR__, "..", "..", "output", "escape-maps", "1-10-100"))
    y0s = Dict{Tuple{Int,Int},Vector{Float64}}()
    for f in readdir(joinpath(root, "stage1"); join = true), l in eachline(f)
        occursin("\"y0\"", l) || continue
        r = try JSON.parse(l) catch; continue end
        y0s[(r["i"], r["j"])] = Float64.(r["y0"])
    end
    dd = [r for f in readdir(joinpath(root, "stage3"); join = true) for r in readjsonl(f) if get(r, "val", 0) != 1]
    pick(code, n) = [r for r in dd if r["code"] == code][1:min(n, count(r -> r["code"] == code, dd))]
    items = vcat([(r, "capped") for r in pick(5, ncap)], [(r, "diverged") for r in pick(3, ndiv)])
    outdir = normpath(joinpath(@__DIR__, "..", "..", "output", "escape-maps-tests")); mkpath(outdir)
    outfile = joinpath(outdir, "sundman-1-10-100.jsonl")
    # Resume: skip starts already saved.
    done = isfile(outfile) ? Set((r["i"], r["j"]) for r in readjsonl(outfile)) : Set()
    items = [x for x in items if !((x[1]["i"], x[1]["j"]) in done)]
    println("$(length(items)) starts on $(Threads.nthreads()) threads"); flush(stdout)
    lk = ReentrantLock()
    Threads.@threads :dynamic for (r, was) in items
        y0 = y0s[(r["i"], r["j"])]
        t0 = time()
        B = run(y0, 1e-28, t0 + MAX_SECONDS)
        C = run(y0, 1e-25, t0 + 2MAX_SECONDS)
        trusted = B.status == "settled" && C.status == "settled" && B.body == C.body && abs(B.tDet - C.tDet) < 0.5
        clean(x) = Dict(String(k) => (v isa AbstractFloat && !isfinite(v) ? nothing : v) for (k, v) in pairs(x)) # JSON has no NaN
        rec = Dict("i" => r["i"], "j" => r["j"], "was" => was, "trusted" => trusted, "body" => B.body - 1,
                   "B" => clean(B), "C" => clean(C), "sec" => round(time() - t0, digits = 1))
        lock(lk) do
            open(io -> println(io, JSON.json(rec)), outfile, "a")
            @printf("%-8s (%d,%d): %s  B %s body %d t %.1f steps %d rmin %.1e | C %s body %d t %.1f | %.0f s\n", was, r["i"], r["j"],
                    trusted ? "TRUSTED" : "-", B.status, B.body, B.tDet, B.steps, B.rmin, C.status, C.body, C.tDet, time() - t0)
            flush(stdout)
        end
    end
end

main()
