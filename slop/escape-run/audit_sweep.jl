# Second half of the audit of a returned island-A sweep (audit_sweep.py writes missing.txt and sample-<stage>.txt).
#  1. Every tile point in neither the results nor the skip list (missing.txt) must be outside the start domain, and
#     every listed start inside it.
#  2. The samples (per worker version: 300 starts of the t = 1000 pass, 60 of the 1e4 reruns, 60 of the 2e4 free runs)
#     are run again here with this repository's code; verdict, body and end time t must agree. As check_install.jl:
#     different CPUs and libraries may differ in the last bits, which can flip a start sitting at the stretch limit,
#     so 99.5% agreement of verdict and body is the pass mark; t is reported (exact equality expected on x86-64).
#   MASSES=2,3,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/audit_sweep.jl <folder holding config.json>
# Writes its runs into <folder>/audit/ (removed first).
using ThreeBody, Escape, Printf
include("masses.jl")
D = ARGS[1]; out = joinpath(D, "audit"); rm(out; recursive = true, force = true); mkpath(out)

miss = [split(l) for l in eachline(joinpath(D, "missing.txt"))]
inside = count(c -> INSIDE(reduce_name(15, parse(Int, c[2]), parse(Int, c[3]))), miss)
@printf("1. %d points of the tiles have no result and are not skipped; inside the start domain: %d  %s\n",
        length(miss), inside, inside == 0 ? "PASS" : "FAIL")
# the other way: every start with a result or skipped must be inside
cfgplan = [parse.(Int, split(strip(m), ',')) for m in eachmatch(r"\[(-?\d+,-?\d+,-?\d+,-?\d+,-?\d+)\]", read(joinpath(D, "config.json"), String)) .|> (m -> m.captures[1])]
outside = 0; nin = 0
for (k, a0, a1, b0, b1) in cfgplan
    for f in ("tile-$k.txt", "tile-$k-skipped.txt")
        for l in eachline(joinpath(D, "files", f))
            (isempty(l) || startswith(l, '#')) && continue
            c = split(l)
            n = length(c) == 2 ? reduce_name(15, parse(Int, c[1]), parse(Int, c[2])) : reduce_name(parse(Int, c[1]), parse(Int, c[2]), parse(Int, c[3]))
            global nin += 1; INSIDE(n) || (global outside += 1)
        end
    end
end
@printf("   %d starts with a result or skipped; outside the start domain: %d  %s\n", nin, outside, outside == 0 ? "PASS" : "FAIL")
flush(stdout)

stages = [("t", "t = 1000", (; rule = EscapeRule())), ("4", "t = 1e4 rerun", (; rule = EscapeRule(tmax = 1e4))),
          ("f", "t = 2e4 free run", (; derivatives = false, rule = EscapeRule(tmax = 2e4)))]
for (s, what, kw) in stages
    lines = [split(l) for l in eachline(joinpath(D, "sample-$s.txt"))]
    theirs = Dict(LatticeName(parse(Int, c[2]), parse(Int, c[3]), parse(Int, c[4])) => (version = c[1], outcome = Symbol(c[5]), body = parse(Int, c[6]), t = parse(Float64, c[7])) for c in lines)
    names = collect(keys(theirs))
    t0 = time(); run_many(names, joinpath(out, "rerun-$s.txt"); masses = MASSES, kw...); dt = time() - t0
    mine = Dict(r.name => r for r in read_results(joinpath(out, "rerun-$s.txt"))[2])
    byv = Dict{String,Vector{Int}}()
    for (n, r) in theirs
        m = mine[n]; v = get!(byv, r.version, [0, 0, 0])
        v[1] += 1; v[2] += (m.outcome === r.outcome && m.body == r.body); v[3] += (m.t == r.t || (isnan(m.t) && isnan(r.t)))
    end
    tot = sum(v[1] for v in values(byv)); agree = sum(v[2] for v in values(byv)); same_t = sum(v[3] for v in values(byv))
    @printf("2%s. %s: %d starts in %.0f s; same verdict and body %d (%.2f%%), same t exactly %d  %s\n", s, what, tot, dt, agree,
            100agree / tot, same_t, agree >= 0.995tot ? "PASS" : "FAIL")
    for (v, c) in sort(collect(byv)); @printf("     version %s: %d starts, verdict and body %d, t %d\n", v, c[1], c[2], c[3]); end
    flush(stdout)
end
