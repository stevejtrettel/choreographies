# Does double precision change any class of the island picture? (Steve, 2026-12-06: "are you sure we are really
# just sticking floating point?") A sample of starts by class (runs/masses-2-3-4/precision/sample.txt, "L a b class")
# run the sweep's way in Float64 and in Double64 (~32 digits): to t = 1000 with derivatives, the undecided rerun to
# 1e4, the uncertain run on without derivatives to 2e4. -> precision/<numbers>-{1000,1e4,free}.txt
#   MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/precision_check.jl
using ThreeBody, Escape, DoubleFloats
include("masses.jl")
dir = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "masses-2-3-4", "precision")
names = [reduce_name(parse.(Int, split(l)[1:3])...) for l in eachline(joinpath(dir, "sample.txt"))]
for (tag, T) in (("f64", Float64), ("d64", Double64))
    t = time()
    run_many(names, joinpath(dir, "$tag-1000.txt"); masses = MASSES, numbers = T)
    rows = read_results(joinpath(dir, "$tag-1000.txt"))[2]
    run_many([r.name for r in rows if r.outcome === :undecided], joinpath(dir, "$tag-1e4.txt"); masses = MASSES, numbers = T, rule = EscapeRule(tmax = 10000.0))
    final = Dict(r.name => r.outcome for r in rows)
    for r in read_results(joinpath(dir, "$tag-1e4.txt"))[2]; final[r.name] = r.outcome; end
    run_many([n for (n, o) in final if o === :uncertain], joinpath(dir, "$tag-free.txt"); masses = MASSES, numbers = T, derivatives = false, rule = EscapeRule(tmax = 20000.0))
    println("$tag done in $(round(time() - t)) s"); flush(stdout)
end
