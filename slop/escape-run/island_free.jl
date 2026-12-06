# The chaotic starts of an island-window level, run on without the stretch limit (Steve, 2026-12-05: record a colour for
# every pixel, even where the figure will show chaos as white).
#   MASSES=2,3,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/island_free.jl <level> <name>
# Takes every start of patch-<name>-<level>.txt whose final verdict (after patch-<name>-<level>-t1e4.txt) is :uncertain
# and runs it again in double WITHOUT derivatives, so no stretch is watched and the run goes on until a body escapes
# (or t = 1000). -> patch-<name>-<level>-free.txt (its settings line says derivatives=false).
# NOT A VERDICT: past the stretch limit double precision is not trusted for the individual start; the body is one
# possible outcome, meaningful only as the mix of colours over a region of the chaotic sea.
using ThreeBody, Escape
include("masses.jl")
L = parse(Int, ARGS[1]); name = ARGS[2]
dir = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "masses" * TAG)
final = Dict{String,String}()
for f in ("patch-$name-$L.txt", "patch-$name-$L-t1e4.txt")
    p = joinpath(dir, f); isfile(p) || continue
    for line in eachline(p)
        startswith(line, '#') && continue
        c = split(line); length(c) >= 21 || continue
        final[join(c[1:3], " ")] = c[4]
    end
end
names = [read_name(k) for (k, o) in final if o == "uncertain" && parse(Int, split(k)[1]) == L]
sort!(names, by = n -> (n.a, n.b))
t0 = time(); ran, had = run_many(names, joinpath(dir, "patch-$name-$L-free.txt"); masses = MASSES, derivatives = false)
dt = time() - t0
println("level $L: $(length(names)) uncertain starts run on without the stretch limit: ran $ran ($had already there) in $(round(dt, digits = 1)) s, ",
        round(1000 * dt / max(1, ran), digits = 2), " ms per start")
