# Check a machine before any long run (2026-12-06, hand-off to other machines). Two tests against references in
# slop/escape-run/sweep-input/check/ (made on Steve's machine, Windows x86-64, Julia 1.13.4):
#  1. ref-1000.txt: 4,158 starts of sweep tiles 155 (far sea) and 14 (island edge), first pass to t = 1000, rerun here;
#     the verdict and escaping body must agree for >= 99.5% of them (different CPUs and libraries may differ in the
#     last bits, which can flip a start sitting at the stretch limit: 3 in 4,000 between two versions of our code).
#  2. friend-48.txt: 48 bound starts of the TypeScript island render (pass 1), frequencies at 2,000 crossings here;
#     the median |nu here - nu there| must be < 1e-8 (measured 5e-11 on Steve's machine).
#   MASSES=2,3,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/check_install.jl
# Prints PASS or FAIL for each test, and the time per start. Writes into output/escape-engine/runs/check/ (removed
# first, so the check always runs fresh).
include("frequencies.jl")
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
ref = joinpath(@__DIR__, "sweep-input", "check")
out = joinpath(runs, "check"); rm(out; recursive = true, force = true); mkpath(out)
println("Julia $(VERSION), $(Threads.nthreads()) threads, $(Sys.MACHINE)"); flush(stdout)

refrows = read_results(joinpath(ref, "ref-1000.txt"))[2]
t = time(); run_many([r.name for r in refrows], joinpath(out, "run-1000.txt"); masses = MASSES); dt = time() - t
mine = Dict(r.name => r for r in read_results(joinpath(out, "run-1000.txt"))[2])
same = count(r -> mine[r.name].outcome === r.outcome && mine[r.name].body == r.body, refrows)
frac = same / length(refrows)
@printf("test 1: %d starts to t = 1000 in %.0f s (%.1f ms per start): same verdict and body %d (%.2f%%)  %s\n",
        length(refrows), dt, 1000dt / length(refrows), same, 100frac, frac >= 0.995 ? "PASS" : "FAIL")
flush(stdout)

theirs = Dict{String,Tuple{Float64,Float64}}()
jobs = Tuple{String,Any}[]
for l in eachline(joinpath(ref, "friend-48.txt"))
    c = split(l); u, v = friend_to_disc(parse(Float64, c[2]), parse(Float64, c[3]))
    key = @sprintf("%s %.15f %.15f", c[1], u, v); push!(jobs, (key, ExplicitName(u, v)))
    theirs[c[1]] = (parse(Float64, c[4]), parse(Float64, c[5]))
end
n, dt = run_jobs(jobs, joinpath(out, "friend-48-2000.txt"), 2000, "friend")
diffs = Float64[]
for l in eachline(joinpath(out, "friend-48-2000.txt"))
    startswith(l, '#') && continue
    c = split(l); a, b = theirs[c[1]]
    push!(diffs, max(abs(parse(Float64, c[7]) - a), abs(parse(Float64, c[8]) - b)))
end
med = sort(diffs)[(length(diffs) + 1) ÷ 2]
@printf("test 2: 48 render starts to 2,000 crossings in %.0f s: median |nu here - nu render| %.1e  %s\n", dt, med, med < 1e-8 ? "PASS" : "FAIL")
