# Escape maps on the shape sphere, double-double stage (docs/plans/escape-maps.md).
#
# Watches the stage 1 records (slop/escape-sphere.ts) and reruns, in
# double-double, every start that carries its initial state y0: the grey ones
# and the 1% validation sample of trusted ones. Two runs from the same y0, no
# regularization:
#   B  Double64, Feagin14, tol 1e-28   (kept)
#   C  Double64, Feagin14, tol 1e-25   (estimates B's error)
# Trusted escape when both settle the same body (snapshot test, then R > SETTLE · L0)
# and B detected it before B and C differ by more than DIVERGE × size.
#
# Order: coarsest level first, round-robin over the mass ratios, so partial
# results cover every ratio. Runs until stage 1 is finished and nothing is left
# (or forever, rescanning every minute, with --watch). Resumable: finished starts
# are skipped. Each result is appended as soon as it is done.
#
#   julia -t 8 slop/julia/escape-dd.jl [out=escape-maps] [--watch]
#
# Writes output/<out>/<m1>-<m2>-<m3>/stage3/N<level>.jsonl and output/<out>/stage3.log.

using OrdinaryDiffEq, OrdinaryDiffEqFeagin, DoubleFloats, JSON, Printf, Dates

const CHECK_DT = 0.25
const DIVERGE = 1e-3
const SETTLE = 20
const TMAX = 2000.0
const MAX_SECONDS = 120.0   # per start, both runs together
const CODES = ("mass 1", "mass 2", "mass 3", "diverged", "disagree", "failed", "no escape")

# --- the problem, any masses (normalized to total 3, as stage 1 does, in Float64) -----------------

function f!(du, u, m, t)
    @inbounds begin
        for k in 1:6
            du[k] = u[6+k]
            du[6+k] = zero(eltype(u))
        end
        for (i, j) in ((1, 2), (1, 3), (2, 3))
            dx = u[2j-1] - u[2i-1]; dy = u[2j] - u[2i]
            r2 = dx * dx + dy * dy
            inv3 = 1 / (r2 * sqrt(r2))
            du[6+2i-1] += m[j] * dx * inv3; du[6+2i] += m[j] * dy * inv3
            du[6+2j-1] -= m[i] * dx * inv3; du[6+2j] -= m[i] * dy * inv3
        end
    end
    nothing
end

dist(u, i, j) = hypot(u[2i-1] - u[2j-1], u[2i] - u[2j])
sz(u) = max(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3))

"Body k (1..3), its pair i, j, and the Jacobi quantities of the split."
function jsplit(u, m, k)
    i = mod1(k + 1, 3); j = mod1(k + 2, 3); Mij = m[i] + m[j]
    cx = (m[i] * u[2i-1] + m[j] * u[2j-1]) / Mij; cy = (m[i] * u[2i] + m[j] * u[2j]) / Mij
    ux = (m[i] * u[6+2i-1] + m[j] * u[6+2j-1]) / Mij; uy = (m[i] * u[6+2i] + m[j] * u[6+2j]) / Mij
    Rx = u[2k-1] - cx; Ry = u[2k] - cy; Vx = u[6+2k-1] - ux; Vy = u[6+2k] - uy
    rx = u[2j-1] - u[2i-1]; ry = u[2j] - u[2i]; vx = u[6+2j-1] - u[6+2i-1]; vy = u[6+2j] - u[6+2i]
    mu = m[k] * Mij / (m[k] + Mij); muij = m[i] * m[j] / Mij
    R = hypot(Rx, Ry); r = hypot(rx, ry)
    Eout = mu * (Vx^2 + Vy^2) / 2 - m[k] * Mij / R
    Epair = muij * (vx^2 + vy^2) / 2 - m[i] * m[j] / r
    (; i, j, R, r, radial = Rx * Vx + Ry * Vy, Eout, Epair, mu, muij, L = muij * (rx * vy - ry * vx))
end

"Snapshot escape test (as in stage 1): escaping body 1..3, or 0."
function escaped(u, m, L0)
    for k in 1:3
        s = jsplit(u, m, k)
        (s.R < 5L0 || s.R < 10s.r || s.radial <= 0) && continue
        (s.Eout > 0 && s.Epair < 0) && return k
    end
    0
end

function elements(u, m, k)
    s = jsplit(u, m, k)
    (vInf = sqrt(max(0.0, 2Float64(s.Eout) / Float64(s.mu))),
     a = -Float64(m[s.i] * m[s.j] / (2s.Epair)),
     e = sqrt(max(0.0, Float64(1 + 2s.Epair * s.L^2 / (s.muij * (m[s.i] * m[s.j])^2)))))
end

mutable struct Run
    integ::Any
    m::Vector{Double64}
    L0::Float64
    status::Symbol      # :running, :settled, :failed
    body::Int
    tDetect::Float64
    open::Int; openR::Float64; openT::Float64
    returns::Int
    rmin::Base.RefValue{Float64}
    lastClose::Vector{Float64}   # per body: last check time within 2 L0 of the other two (escape began)
end

function Run(y0::Vector{Float64}, m::Vector{Float64}, tol)
    T = Double64
    u0 = T.(y0); mm = T.(m)
    rmin = Ref(Inf)
    watch = DiscreteCallback((u, t, i) -> (rmin[] = min(rmin[], Float64(min(dist(u, 1, 2), dist(u, 1, 3), dist(u, 2, 3)))); false),
                             i -> nothing; save_positions = (false, false))
    prob = ODEProblem(f!, u0, (zero(T), T(TMAX)), mm)
    integ = init(prob, Feagin14(); abstol = T(tol), reltol = T(tol), save_everystep = false, save_start = false,
                 dense = false, maxiters = 10^8, callback = watch)
    Run(integ, mm, Float64(sz(u0)), :running, 0, NaN, 0, 0.0, 0.0, 0, rmin, zeros(3))
end

function advance!(r::Run, t)
    r.status === :running || return nothing
    step!(r.integ, t - r.integ.t, true)
    if !(r.integ.sol.retcode in (ReturnCode.Default, ReturnCode.Success)) || r.integ.t < t - 1e-9
        r.status = :failed; return nothing
    end
    u = r.integ.u
    for k in 1:3
        Float64(jsplit(u, r.m, k).R) < 2r.L0 && (r.lastClose[k] = t)
    end
    if r.open > 0
        R = Float64(jsplit(u, r.m, r.open).R)
        if R < 0.5r.openR
            r.returns += 1; r.open = 0
        elseif R > SETTLE * r.L0 && escaped(u, r.m, r.L0) == r.open
            r.status = :settled; r.body = r.open; r.tDetect = r.openT
            return u
        end
    end
    if r.open == 0
        k = escaped(u, r.m, r.L0)
        k > 0 && (r.open = k; r.openR = Float64(jsplit(u, r.m, k).R); r.openT = t)
    end
    u
end

relerr(a, b) = Float64(maximum(abs(a[k] - b[k]) for k in 1:6) / sz(b))

function runstart(y0::Vector{Float64}, m::Vector{Float64})
    t0 = time()
    B = Run(y0, m, 1e-28); C = Run(y0, m, 1e-25)
    tDiv = NaN; t = 0.0; el = nothing
    while t < TMAX
        t += CHECK_DT
        b = advance!(B, t); c = advance!(C, t)
        b !== nothing && B.status === :settled && el === nothing && (el = elements(b, B.m, B.body))
        if b !== nothing && c !== nothing && isnan(tDiv) && relerr(c, b) > DIVERGE; tDiv = t; end
        (B.status !== :running && C.status !== :running) && break
        if time() - t0 > MAX_SECONDS
            for r in (B, C); r.status === :running && (r.status = :failed); end
            break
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
    rec = Dict{String,Any}("code" => code, "bodyB" => B.body - 1, "bodyC" => C.body - 1,
        "tB" => isnan(B.tDetect) ? nothing : B.tDetect, "tLastB" => B.body > 0 ? B.lastClose[B.body] : nothing, "tC" => isnan(C.tDetect) ? nothing : C.tDetect,
        "tDiv" => isnan(tDiv) ? nothing : tDiv, "tEnd" => t, "returns" => B.returns + C.returns,
        "rmin" => B.rmin[], "sec" => round(time() - t0, digits = 2))
    if el !== nothing
        rec["vInf"] = el.vInf; rec["a"] = el.a; rec["e"] = el.e
    end
    rec
end

# --- scanning the stage 1 records -----------------------------------------------------------------

normalized(r) = (s = sum(r); [3m / s for m in r])

"JSON lines of a file (a line cut short by a crash is skipped); with `need`, only lines containing it."
readjsonl(path, need = "") = isfile(path) ?
    [x for x in (try JSON.parse(l) catch; nothing end for l in eachline(path) if !isempty(l) && occursin(need, l)) if x !== nothing] : []

"Starts with a y0 not yet done in double-double: (key, level, i, j, val, y0, masses), in work order."
function todo(root)
    perkey = Dict{String,Vector{Any}}()
    # Mass ratios listed in paused.txt (one key per line, e.g. 1-5-25) are skipped; their data stays.
    pausedfile = joinpath(root, "paused.txt")
    paused = isfile(pausedfile) ? Set(strip.(filter(!isempty, readlines(pausedfile)))) : Set{String}()
    # focus.txt (optional): lines "i0 i1 j0 j1", half-open node windows run first, at every level, before
    # the uniform order. For a full-resolution look at what double-double gains in one patch.
    focusfile = joinpath(root, "focus.txt")
    focus = isfile(focusfile) ? [parse.(Int, split(l)) for l in readlines(focusfile) if length(split(l)) == 4] : Vector{Int}[]
    infocus(i, j) = any(w -> w[1] <= i < w[2] && w[3] <= j < w[4], focus)
    for key in sort(readdir(root))
        key in paused && continue
        dir1 = joinpath(root, key, "stage1"); isdir(dir1) || continue
        ratios = parse.(Float64, split(key, "-")); m = normalized(ratios)
        done = Set{Tuple{Int,Int}}()
        dir3 = joinpath(root, key, "stage3")
        if isdir(dir3)
            for f in readdir(dir3; join = true), r in readjsonl(f)
                push!(done, (r["i"], r["j"]))
            end
        end
        items = Any[]
        for f in readdir(dir1)
            mt = match(r"^N(\d+)\.jsonl$", f); mt === nothing && continue
            level = parse(Int, mt[1])
            for r in readjsonl(joinpath(dir1, f), "\"y0\"")
                haskey(r, "y0") || continue
                (r["i"], r["j"]) in done && continue
                # Masses 1 and 2 equal: the mirror v → −v (node j ↔ 511 − j) swaps them, so the
                # half j ≥ 256 follows from the other (checked: 39,885/39,885 trusted pairs agree).
                (ratios[1] == ratios[2] && r["j"] >= 256) && continue
                push!(items, (; key, level, grp = infocus(r["i"], r["j"]) ? 0 : level, i = r["i"], j = r["j"], val = get(r, "val", 0) == 1,
                              code1 = r["code"], y0 = Float64.(r["y0"]), m))
            end
        end
        # Coarse levels first; within a level, a fixed shuffle.
        sort!(items; by = x -> (x.grp, x.code1 == 6, hash((x.i, x.j))))  # focus window (grp 0) first; long-lived starts last
        perkey[key] = items
    end
    # Round-robin over mass ratios: the focus window, then level by level.
    out = Any[]
    levels = sort(unique(x.grp for v in values(perkey) for x in v))
    for L in levels
        lists = [filter(x -> x.grp == L, perkey[k]) for k in sort(collect(keys(perkey)))]
        for n in 1:maximum(length.(lists); init = 0), l in lists
            n <= length(l) && push!(out, l[n])
        end
    end
    out
end

function main()
    names = filter(a -> !startswith(a, "--"), ARGS)
    out = isempty(names) ? "escape-maps" : names[1]
    watch = "--watch" in ARGS
    root = normpath(joinpath(@__DIR__, "..", "..", "output", out))
    lk = ReentrantLock()
    logf(msg) = lock(lk) do
        line = "$(Dates.format(now(UTC), "yyyy-mm-ddTHH:MM:SS"))Z  $msg"
        println(line); flush(stdout)
        open(io -> println(io, line), joinpath(root, "stage3.log"), "a")
    end
    logf("start: $(Threads.nthreads()) threads, root $root")
    counts = zeros(Int, 7); ndone = 0; t0 = time(); lastlog = time()
    while true
        items = todo(root)
        if isempty(items)
            stage1done = isfile(joinpath(root, "stage1.log")) && occursin("done:", read(joinpath(root, "stage1.log"), String))
            if stage1done && !watch
                logf("nothing left and stage 1 is done: $(ndone) starts this session"); break
            end
            sleep(60); continue
        end
        batch = items[1:min(length(items), 25 * Threads.nthreads())]  # rescans are not free
        Threads.@threads :dynamic for it in batch
            rec = try
                runstart(it.y0, it.m)
            catch err
                Dict{String,Any}("code" => 5, "error" => sprint(showerror, err))
            end
            rec["i"] = it.i; rec["j"] = it.j; rec["val"] = it.val ? 1 : 0; rec["code1"] = it.code1
            lock(lk) do
                dir3 = joinpath(root, it.key, "stage3"); mkpath(dir3)
                open(io -> println(io, JSON.json(rec)), joinpath(dir3, "N$(it.level).jsonl"), "a")
                counts[rec["code"]+1] += 1; ndone += 1
            end
            if time() - lastlog > 60
                lastlog = time()
                logf(@sprintf("%d done (%.1f/min), %d queued; now %s N%d; ", ndone, 60ndone / (time() - t0), length(items), it.key, it.level) *
                     join(("$(CODES[k]) $(counts[k])" for k in 1:7), ", "))
            end
        end
    end
end

main()
