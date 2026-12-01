# Escape map of the equal-mass wedge at 1024: the expensive stages (docs/plans/escape-wedge.md).
#
# Every start left undecided by the cheap pass (output/escape-wedge/stage1.jsonl, slop/escape-wedge.ts):
#   stage "dd": Taylor series on the triangle sides, Double64, trust pair at 1e-28 / 1e-25 (bench.jl's I3dd),
#               no end time, wall-clock cap DD_CAP. Skipped for old 512 nodes the old double-double run
#               already tried (its trusted verdicts are kept; benchmark: 100/100 confirmed at 64 digits).
#   stage "qd": the same at 64 digits (Float64x4, 1e-60 / 1e-57; I3qd) for whatever "dd" leaves,
#               no end time, cap QD_CAP. A capped run's state (both runs, time, divergence time) is
#               saved to state/<k>-<l>.jls so a later extension pass continues it instead of restarting.
# Each run stops the moment its verdict is fixed (bench.jl's exit rules).
#
#   julia -t 18 escape-wedge.jl --pilot [n=1000]   n random undecided wedge nodes + validation samples
#
# Writes output/escape-wedge/<run>.jsonl (one line per node per stage; resumable) and <run>.log.

include("bench.jl")
using Serialization, Random

const VERSION_TAG = "wedge-1 (2026-11-20)"
const DD_CAP = parse(Float64, get(ENV, "WEDGE_DD_CAP", "120"))
const QD_CAP = parse(Float64, get(ENV, "WEDGE_QD_CAP", "300"))
const LONG_CAP = parse(Float64, get(ENV, "WEDGE_LONG_CAP", "300"))   # phase C: long double-double runs
const M3 = [1.0, 1.0, 1.0]
const WROOT = get(ENV, "WEDGE_ROOT", normpath(joinpath(@__DIR__, "..", "..", "output", "escape-wedge")))   # override only for tests

"At an escape of body k: v∞ of k relative to the pair, and the pair's a and e."
function elements(u, m, k)
    s = jsplit(u, m, k); i, j = s.i, s.j
    rx = u[2j-1] - u[2i-1]; ry = u[2j] - u[2i]; vx = u[6+2j-1] - u[6+2i-1]; vy = u[6+2j] - u[6+2i]
    Mij = m[i] + m[j]; mu = m[k] * Mij / (m[k] + Mij); muij = m[i] * m[j] / Mij
    L = Float64(muij * (rx * vy - ry * vx))
    (vInf = sqrt(max(0, 2s.Eout / mu)), a = -m[i] * m[j] / (2s.Epair), e = sqrt(max(0, 1 + 2s.Epair * L^2 / (muij * (m[i] * m[j])^2))))
end

"""
Advance a trust pair from (t, tDiv) with bench.jl's exit rules, until the verdict is fixed or `cap`
seconds pass. Returns (stop, t, tDiv). On "cap" nothing is marked failed: the state can be continued.
"""
function runpair!(B, C, t, tDiv, cap)
    t0 = time(); stop = "cap"
    while true
        t += CHECK_DT
        b = step_track!(B, t); c = step_track!(C, t)
        (B.status === :failed || C.status === :failed) && (stop = "failed"; break)
        if b !== nothing && c !== nothing && isnan(tDiv) && relerr(c, b) > DIVERGE; tDiv = t; end
        (B.status !== :running && C.status !== :running) && (stop = "both settled"; break)
        if !isnan(tDiv) && B.status === :running && B.open == 0; stop = "diverged"; break; end
        time() - t0 > cap && break
    end
    stop, t, tDiv
end

# Codes as in stage 1 / escape-dd.jl: 0..2 trusted escape of that body; 3 diverged; 4 disagree; 5 failed;
# 7 capped (state saved, can be continued).
function verdict(B, C, stop, tDiv)
    stop == "cap" && return 7
    (B.status === :failed || C.status === :failed) && return 5
    if B.status === :settled && C.status === :settled
        return !isnan(tDiv) && tDiv <= B.tDetect ? 3 : (B.body == C.body ? B.body - 1 : 4)
    end
    3
end

"One stage on one node. `method` is a bench.jl METHODS key; `state` a saved (B, C, t, tDiv) or nothing."
function runstage(y0, method, cap; state = nothing)
    M = METHODS[method]; t0 = time()
    if state === nothing
        L0 = Float64(sz(y0))
        B = Track(M.mk(y0, M3, M.tols[1]), M3, L0); C = Track(M.mk(y0, M3, M.tols[2]), M3, L0)
        tStart = 0.0; tDiv = NaN
    else
        B, C, tStart, tDiv = state
    end
    stop, t, tDiv = runpair!(B, C, tStart, tDiv, cap)
    code = verdict(B, C, stop, tDiv)
    sec = time() - t0
    rec = Dict{String,Any}("method" => method, "code" => code, "stop" => stop, "body" => B.body - 1,
        "tDetect" => isnan(B.tDetect) ? nothing : B.tDetect, "openT" => B.open > 0 || B.status === :settled ? B.openT : nothing,
        "tLast" => B.body > 0 ? B.lastClose[B.body] : nothing, "tDiv" => isnan(tDiv) ? nothing : tDiv,
        "tStart" => tStart, "tEnd" => t, "sec" => round(sec, digits = 3), "msPerT" => round(1000sec / max(t - tStart, CHECK_DT), digits = 2),
        "stepsB" => steps(B.st), "stepsC" => steps(C.st), "rmin" => rmin(B.st), "returns" => B.returns + C.returns,
        "version" => VERSION_TAG)
    if code < 3
        el = elements(cart(B.st), M3, B.body)
        rec["vInf"] = el.vInf; rec["a"] = el.a; rec["e"] = el.e
    end
    rec, (B, C, t, tDiv)
end

# --- inputs -------------------------------------------------------------------------------------

readjsonl(f) = isfile(f) ? [JSON.parse(l) for l in eachline(f) if !isempty(strip(l))] : Any[]

"Stage-1 records of the wedge, keyed by (k, l)."
stage1() = Dict((r["k"], r["l"]) => r for r in readjsonl(joinpath(WROOT, "stage1.jsonl")))

"Old double-double records (output/escape-maps/1-1-1/stage3), re-keyed to the 1024 grid; validation reruns excluded."
function olddd()
    d = Dict{Tuple{Int,Int},Any}()
    dir = normpath(joinpath(WROOT, "..", "escape-maps", "1-1-1", "stage3"))
    isdir(dir) || return d
    for f in readdir(dir; join = true), r in readjsonl(f)
        get(r, "val", 0) == 1 && continue
        d[(2r["i"] + 1, 2r["j"] + 1)] = r
    end
    d
end

# --- the pilot ----------------------------------------------------------------------------------

function pilot(n)
    out = joinpath(WROOT, "pilot.jsonl"); logf = joinpath(WROOT, "pilot.log")
    lk = ReentrantLock()
    log(msg) = lock(lk) do
        line = "$(Dates.format(now(), "yyyy-mm-dd HH:MM:SS"))  $msg"; println(line); flush(stdout)
        open(io -> println(io, line), logf, "a")
    end
    s1 = stage1(); old = olddd()
    nodes = sort!(collect(keys(s1)))
    rng = Xoshiro(20261120)
    und = [x for x in nodes if s1[x]["code"] >= 3 && !(haskey(old, x) && old[x]["code"] < 3)]
    trusted1 = [x for x in nodes if s1[x]["code"] < 3 && haskey(s1[x], "y0")]   # cheap-trusted with y0 (the 1% val sample)
    pick = shuffle(rng, und)[1:min(n, length(und))]
    v1 = shuffle(rng, trusted1)[1:min(50, length(trusted1))]
    # Jobs: (kind, node). "main": dd then qd as the real run would; "V1": dd on a cheap-trusted node.
    jobs = vcat([("main", x) for x in pick], [("V1", x) for x in v1])
    done = Set{Tuple{String,Int,Int}}()
    for r in readjsonl(out); r["final"] && push!(done, (r["kind"], r["k"], r["l"])); end
    jobs = [j for j in jobs if !((j[1], j[2]...) in done)]
    mkpath(joinpath(WROOT, "state"))
    log("pilot: $(length(und)) undecided wedge nodes after stage 1 (old double-double trusted excluded); $(length(pick)) main + $(length(v1)) V1; $(length(jobs)) to do on $(Threads.nthreads()) threads")
    cnt = Threads.Atomic{Int}(0); t0 = time()
    Threads.@threads :dynamic for (kind, x) in jobs
        k, l = x; y0 = Float64.(s1[x]["y0"])
        write_rec(rec, final) = (rec["kind"] = kind; rec["k"] = k; rec["l"] = l; rec["final"] = final;
            lock(lk) do; open(io -> println(io, JSON.json(rec)), out, "a"); end)
        try
            skipdd = kind == "main" && haskey(old, x)                 # the old run already tried double-double here
            needqd = true
            if !skipdd
                rec, _ = runstage(y0, "I3dd", DD_CAP)
                needqd = rec["code"] >= 3 && kind == "main"
                write_rec(rec, !needqd)
                # V2: ~4% of double-double-trusted nodes rerun at 64 digits in Cartesian coordinates (independent).
                if kind == "main" && rec["code"] < 3 && (31k + l) % 25 == 0
                    r2, _ = runstage(y0, "I2qd", 2QD_CAP)
                    r2["kind"] = "V2"; r2["k"] = k; r2["l"] = l; r2["final"] = true
                    lock(lk) do; open(io -> println(io, JSON.json(r2)), out, "a"); end
                end
            end
            if needqd
                rec, st = runstage(y0, "I3qd", QD_CAP)
                rec["skippedDD"] = skipdd
                rec["code"] == 7 && serialize(joinpath(WROOT, "state", "$k-$l.jls"), st)
                write_rec(rec, true)
            end
        catch err
            write_rec(Dict{String,Any}("code" => 5, "stop" => "error", "error" => sprint(showerror, err)), true)
        end
        c = Threads.atomic_add!(cnt, 1) + 1
        c % 25 == 0 && log("$c/$(length(jobs)) nodes done, $(round(Int, time() - t0)) s")
    end
    log("pilot done in $(round(Int, time() - t0)) s")
end

# --- the run --------------------------------------------------------------------------------------
#
# Phase A: double-double (I3dd) on every undecided wedge node, coarse to fine (256-grid nodes, then the
#          rest of the 512 grid, then the 1024 nodes; spread over the wedge within each level).
# Phase B: the fill, on what phase A leaves (and old 512 nodes the old double-double run left): the
#          methods listed in fill.txt (default "I3qd"; e.g. "I3td I3qd" = 48 digits, then 64 on what is
#          left), each with cap QD_CAP; a capped run of the last method saves its state. 512-grid nodes
#          first, then 1024 nodes. Skips "stalled" nodes: double-double hit its cap (or the old run its
#          t = 2000 end) without diverging, so it was still accurate; more digits from t = 0 cannot
#          reach as far in the same time (48 digits costs ~5× more per unit time).
# Phase C: stalled nodes rerun in double-double with cap LONG_CAP; a capped run saves its state
#          (state/dd-k-l.jls). A node that diverges in phase C joins phase B on the next resume.
# Validation inside the run: V1, 1/10 of the cheap stage's validation sample (1% of its trusted nodes) → I3dd; V2, 1% of I3dd-trusted nodes → I2qd
# (64 digits, Cartesian). Any contradiction writes paused.txt and the run stops.
# Pause: create output/escape-wedge/paused.txt; running starts finish (≤ 5 min), then the process exits.
# Rerun the same command to resume. Pilot records count as done.

level(k, l) = (iseven(k) || iseven(l)) ? 1024 : (mod(k, 4) == 1 && mod(l, 4) == 1) ? 256 : 512
spread(k, l) = hash((k, l, 0x5eed))
paused() = isfile(joinpath(WROOT, "paused.txt"))

function run()
    out = joinpath(WROOT, "run.jsonl"); logf = joinpath(WROOT, "run.log")
    lk = ReentrantLock()
    log(msg) = lock(lk) do
        line = "$(Dates.format(now(), "yyyy-mm-dd HH:MM:SS"))  $msg"; println(line); flush(stdout)
        open(io -> println(io, line), logf, "a")
    end
    function pause!(why)
        lock(lk) do; open(io -> println(io, why), joinpath(WROOT, "paused.txt"), "a"); end
        log("PAUSED: $why")
    end
    s1 = stage1(); old = olddd()
    # Done records: (kind, method, k, l) → record. Pilot "main" records count.
    rec = Dict{Tuple{String,String,Int,Int},Any}()
    for f in ("pilot.jsonl", "run.jsonl"), r in readjsonl(joinpath(WROOT, f))
        haskey(r, "method") && haskey(r, "kind") && (rec[(r["kind"], r["method"], r["k"], r["l"])] = r)
    end
    write_rec(r, kind, phase, k, l) = (r["kind"] = kind; r["phase"] = phase; r["k"] = k; r["l"] = l; r["final"] = true;
        lock(lk) do; open(io -> println(io, JSON.json(r)), out, "a"); rec[(kind, r["method"], k, l)] = r; end)
    und = [x for x in keys(s1) if s1[x]["code"] >= 3 && !(haskey(old, x) && old[x]["code"] < 3)]
    mkpath(joinpath(WROOT, "state"))

    # Phase A.
    jobsA = [("main", x) for x in und if !haskey(old, x) && !haskey(rec, ("main", "I3dd", x...))]
    append!(jobsA, [("V1", x) for x in keys(s1) if s1[x]["code"] < 3 && haskey(s1[x], "y0") && spread(x...) % 10 == 0 &&
                    !haskey(rec, ("V1", "I3dd", x...))])
    sort!(jobsA, by = j -> (level(j[2]...), spread(j[2]...)))
    log("phase A: $(length(und)) undecided wedge nodes; $(length(jobsA)) double-double jobs to do on $(Threads.nthreads()) threads")
    cnt = Threads.Atomic{Int}(0); t0 = time()
    Threads.@threads :dynamic for (kind, x) in jobsA
        paused() && continue
        k, l = x; y0 = Float64.(s1[x]["y0"])
        try
            r, _ = runstage(y0, "I3dd", DD_CAP); write_rec(r, kind, "A", k, l)
            if kind == "V1" && r["code"] < 3 && r["code"] != s1[x]["code"]
                pause!("CONTRADICTION V1 at ($k, $l): cheap $(s1[x]["code"]), double-double $(r["code"])")
            end
            if kind == "main" && r["code"] < 3 && spread(k, l) % 100 == 1
                r2, _ = runstage(y0, "I2qd", 2QD_CAP); write_rec(r2, "V2", "A", k, l)
                r2["code"] < 3 && r2["code"] != r["code"] && pause!("CONTRADICTION V2 at ($k, $l): double-double $(r["code"]), 64-digit Cartesian $(r2["code"])")
            end
        catch err
            write_rec(Dict{String,Any}("method" => "I3dd", "code" => 5, "stop" => "error", "error" => sprint(showerror, err)), kind, "A", k, l)
        end
        c = Threads.atomic_add!(cnt, 1) + 1
        c % 500 == 0 && log("phase A: $c/$(length(jobsA)) done, $(round(Int, time() - t0)) s")
    end
    paused() && (log("stopped (paused) in phase A"); return)
    log("phase A done in $(round(Int, time() - t0)) s")

    # Phase B.
    ff = joinpath(WROOT, "fill.txt")
    fill = isfile(ff) ? split(strip(read(ff, String))) : ["I3qd"]
    # The node's latest double-double record: this run's (phase A or C) if any, else the old run's.
    ddrec(x) = (r = get(rec, ("main", "I3dd", x...), nothing); r !== nothing ? r : get(old, x, nothing))
    needs(x) = (r = ddrec(x); r !== nothing && r["code"] >= 3)
    stalled(x) = (r = ddrec(x); r !== nothing && (r["code"] == 7 && get(r, "tDiv", nothing) === nothing ||
                                                   !haskey(r, "method") && r["code"] == 6))   # old run: code 6 = reached t = 2000
    # A capped run still accurate (code 7, no divergence) needs time, not digits: no higher method for it.
    capok(r) = r["code"] == 7 && get(r, "tDiv", nothing) === nothing
    settled(x) = any(m -> (r = get(rec, ("main", m, x...), nothing); r !== nothing && (r["code"] < 3 || capok(r) || m == fill[end])), fill) ||
                 (r = get(rec, ("main", "I3qd", x...), nothing); r !== nothing)    # pilot's 64-digit result counts
    jobsB = [x for x in und if needs(x) && !settled(x) && !stalled(x)]
    sort!(jobsB, by = x -> (level(x...) == 1024, spread(x...)))
    nstall = count(x -> needs(x) && !settled(x) && stalled(x), und)
    log("phase B: fill $(join(fill, " → ")), cap $(QD_CAP) s each; $(length(jobsB)) nodes to do ($nstall stalled nodes left to phase C)")
    cnt[] = 0; t0 = time()
    Threads.@threads :dynamic for x in jobsB
        paused() && continue
        k, l = x; y0 = Float64.(s1[x]["y0"])
        try
            for (n, m) in enumerate(fill)
                r0 = lock(() -> get(rec, ("main", m, k, l), nothing), lk)
                r0 !== nothing && (r0["code"] < 3 || capok(r0) ? break : continue)
                r, st = runstage(y0, m, QD_CAP)
                n == length(fill) && r["code"] == 7 && serialize(joinpath(WROOT, "state", "$k-$l.jls"), st)
                write_rec(r, "main", "B", k, l)
                r["code"] < 3 && break
            end
        catch err
            write_rec(Dict{String,Any}("method" => fill[end], "code" => 5, "stop" => "error", "error" => sprint(showerror, err)), "main", "B", k, l)
        end
        c = Threads.atomic_add!(cnt, 1) + 1
        c % 100 == 0 && log("phase B: $c/$(length(jobsB)) done, $(round(Int, time() - t0)) s")
    end
    paused() && (log("stopped (paused) in phase B"); return)
    log("phase B done in $(round(Int, time() - t0)) s")

    # Phase C.
    jobsC = [x for x in und if needs(x) && !settled(x) && stalled(x) && get(ddrec(x), "phase", "") != "C"]
    sort!(jobsC, by = x -> (level(x...) == 1024, spread(x...)))
    log("phase C: long double-double, cap $(LONG_CAP) s; $(length(jobsC)) stalled nodes to do")
    cnt[] = 0; t0 = time()
    Threads.@threads :dynamic for x in jobsC
        paused() && continue
        k, l = x; y0 = Float64.(s1[x]["y0"])
        try
            r, st = runstage(y0, "I3dd", LONG_CAP)
            r["code"] == 7 && serialize(joinpath(WROOT, "state", "dd-$k-$l.jls"), st)
            write_rec(r, "main", "C", k, l)
        catch err
            write_rec(Dict{String,Any}("method" => "I3dd", "code" => 5, "stop" => "error", "error" => sprint(showerror, err)), "main", "C", k, l)
        end
        c = Threads.atomic_add!(cnt, 1) + 1
        c % 100 == 0 && log("phase C: $c/$(length(jobsC)) done, $(round(Int, time() - t0)) s")
    end
    paused() && (log("stopped (paused) in phase C"); return)
    log("phase C done in $(round(Int, time() - t0)) s")
end

if abspath(PROGRAM_FILE) == (@__FILE__)
    if "--run" in ARGS
        run()
    else
        k = findfirst(==("--pilot"), ARGS)
        k === nothing && error("usage: julia -t 18 escape-wedge.jl --pilot [n] | --run")
        pilot(length(ARGS) > k ? parse(Int, ARGS[k+1]) : 1000)
    end
end
