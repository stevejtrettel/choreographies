# Independent check of decided points: a fixed sample (by a hash of the name) of the points the double run
# calls escaped, rerun in double-double (Taylor order 28 at 1e-22, no derivatives, same escape rule).
#   julia -t <threads> --project=escape-engine escape-engine/experiments/dd_sample.jl <one in N>
#   → output/escape-engine/runs/sample-dd.txt (runner file), and the comparison printed and saved in
#     output/escape-engine/experiments/dd_sample.txt
using EscapeEngine, DoubleFloats, Printf
N = parse(Int, ARGS[1])
root = joinpath(@__DIR__, "..", "..", "output", "escape-engine")
double = Dict{LatticeName,Tuple{Int,Float64,Float64}}()
for line in eachline(joinpath(root, "runs", "wedge-double.txt"))
    startswith(line, '#') && continue
    c = split(line); length(c) >= 21 || continue
    c[4] == "escaped" || continue
    n = LatticeName(parse(Int, c[1]), parse(Int, c[2]), parse(Int, c[3]))
    hash((n.L, n.a, n.b), UInt(20261124)) % N == 0 || continue
    double[n] = (parse(Int, c[5]), parse(Float64, c[6]), parse(Float64, c[15]))
end
names = sort!(collect(keys(double)); by = n -> (n.L, n.a, n.b))
println(length(names), " decided points sampled (one in ", N, ")")
path = joinpath(root, "runs", "sample-dd.txt")
t0 = time(); run_many(names, path; method = TaylorSeriesMethod(28), numbers = Double64, derivatives = false, tol = 1e-22); dt = time() - t0
_, rows = read_results(path)
same = 0; differ = 0; nocall = 0; worst = 0.0; lines = String[]
for r in rows
    haskey(double, r.name) || continue
    body, t, stretch = double[r.name]
    if r.outcome !== :escaped
        global nocall += 1; push!(lines, @sprintf("  no call in double-double: (%d, %d, %d), double body %d at t = %.2f, largest stretch %.3g; double-double %s", r.name.L, r.name.a, r.name.b, body, t, stretch, r.outcome))
    elseif r.body != body
        global differ += 1; push!(lines, @sprintf("  DIFFERENT BODY: (%d, %d, %d), double body %d at t = %.2f, largest stretch %.3g; double-double body %d at t = %.2f", r.name.L, r.name.a, r.name.b, body, t, stretch, r.body, r.t))
    else
        global same += 1; global worst = max(worst, abs(r.t - t))
    end
end
out = [@sprintf("%d decided points (one in %d of those in wedge-double.txt) rerun in double-double in %.0f s", length(names), N, dt),
       @sprintf("same body %d, different body %d, no call in double-double %d; largest difference in the time of the call among the same: %.3f", same, differ, nocall, worst)]
append!(out, lines)
write(joinpath(root, "experiments", "dd_sample.txt"), join(out, "\n") * "\n")
foreach(println, out)
