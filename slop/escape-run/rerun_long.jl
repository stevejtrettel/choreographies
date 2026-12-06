# Rerun the starts of a map that were undecided at its end time, with a later end time (stable-island search).
#   MASSES=2,3,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/rerun_long.jl <source under runs/> <level> <tmax> <output under runs/>
# Takes every start of level <= <level> whose outcome in the source is :undecided; all other settings as in the map.
# A start on a stable orbit should stay undecided with a slowly growing stretch; a long excursion should come back
# and either escape or turn chaotic (pass the stretch limit, :uncertain). Resumes from the output file.
using ThreeBody, Escape
include("masses.jl")
src, L, tmax, out = ARGS[1], parse(Int, ARGS[2]), parse(Float64, ARGS[3]), ARGS[4]
runs = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs")
names = LatticeName[]
for line in eachline(joinpath(runs, src))
    startswith(line, '#') && continue
    c = split(line)
    (length(c) >= 21 && parse(Int, c[1]) <= L && c[4] == "undecided") || continue
    push!(names, reduce_name(parse(Int, c[1]), parse(Int, c[2]), parse(Int, c[3])))
end
path = joinpath(runs, out); mkpath(dirname(path))
t0 = time(); ran, had = run_many(names, path; masses = MASSES, rule = EscapeRule(tmax = tmax))
println(length(names), " undecided starts rerun to t = ", tmax, ": ran ", ran, " (", had, " already in the file) in ", round(time() - t0, digits = 1), " s")
