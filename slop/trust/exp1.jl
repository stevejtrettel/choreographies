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

include("exp1_lib.jl")

function main()
    tag = ARGS[1]; k = parse(Int, ARGS[2]); n = parse(Int, ARGS[3])
    mkpath(OUT)
    system = NBody([1.0, 1.0, 1.0])
    starts = [parse.(Float64, split(l)) for l in eachline(joinpath(LB_ROOT, "starts.txt"))]
    want = haskey(ENV, "TRUST_IDS") ? Set(parse.(Int, split(ENV["TRUST_IDS"], ","))) : nothing
    starts = [s for s in starts if (want === nothing ? true : Int(s[1]) in want)]
    starts = [s for (idx, s) in enumerate(starts) if (idx - 1) % n == k]
    ev = joinpath(OUT, "$tag-events-$k.jsonl"); se = joinpath(OUT, "$tag-series-$k.txt")
    done = Set{Int}()
    isfile(ev) && for l in eachline(ev); push!(done, JSON.parse(l)["id"]); end
    open(se, "a") do series
        for s in starts
            id = Int(s[1]); id in done && continue
            rec = one(system, id, s[4:15], series)
            open(io -> println(io, JSON.json(rec)), ev, "a"); flush(series)
        end
    end
    println("$tag slice $k/$n done")
end
main()
