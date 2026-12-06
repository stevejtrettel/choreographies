# One level deeper over a window around a stable island, uniform except inside the island.
#   MASSES=2,3,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/island_zoom.jl <level> <full | skip> <name> a0 a1 b0 b1
# The window is given in level-10 coordinates. The level-10 data are runs/masses<tag>/patch-<name>-10.txt and
# patch-<name>-10-t1e4.txt (uniform_patch.jl, then rerun_long.jl); level l > 10 writes patch-<name>-<l>.txt and
# patch-<name>-<l>-t1e4.txt here.
# Classes: a start is STABLE if it is undecided at t = 1e4 (its undecided result at t = 1000 is rerun to 1e4 at once).
# The new points of <level> are the window's lattice points of that level that are not points of a coarser level.
#   skip: a new point is not computed when every cell of the previous level that contains it (one for a cell centre,
#         two for an edge midpoint) has four stable corners, and so have its neighbours out to MARGIN cells (environment,
#         default 1; measured on patch A at level 11 on 2026-12-05: margin 0 / 1 / 2 would skip 1,725 / 1,190 / 771
#         points, of which 4 / 1 / 0 were not stable, all at the island's ragged edge). Skipped points are listed in patch-<name>-<level>-skipped.txt
#         and count as stable at the next level (so a skipped interior stays skipped).
#   full: everything is computed; the points skip would have left out are listed in patch-<name>-<level>-wouldskip.txt,
#         and how many of them are not stable is printed (the test of the skip rule).
# Resumes from its files (run_many skips starts already in a file).
using ThreeBody, Escape
include("masses.jl")
L = parse(Int, ARGS[1]); mode = ARGS[2]; name = ARGS[3]; a0, a1, b0, b1 = parse.(Int, ARGS[4:7])
mode in ("full", "skip") || error("mode is full or skip")
L > 10 || error("level must be above 10")
dir = joinpath(@__DIR__, "..", "..", "output", "escape-engine", "runs", "masses" * TAG)
file(l, suffix = "") = joinpath(dir, "patch-$name-$l$suffix.txt")

# stable points of levels < L, in level-(L-1) coordinates
P = L - 1
outcome = Dict{Tuple{Int,Int},String}()
function read_outcomes!(path)
    isfile(path) || return
    for line in eachline(path)
        startswith(line, '#') && continue
        c = split(line); length(c) >= 21 || continue
        l = parse(Int, c[1]); l <= P || continue
        s = 2^(P - l); outcome[(parse(Int, c[2]) * s, parse(Int, c[3]) * s)] = c[4]
    end
end
for l in 10:P
    read_outcomes!(file(l)); read_outcomes!(file(l, "-t1e4"))       # the later end time overrides
end
stable = Set(k for (k, o) in outcome if o == "undecided")
for l in 11:P                                                       # skipped points count as stable
    f = file(l, "-skipped"); isfile(f) || continue
    s = 2^(P - l)
    for line in eachline(f); a, b = parse.(Int, split(line)); push!(stable, (a * s, b * s)); end
end
four_stable(c, d) = all(p -> p in stable, ((c, d), (c + 1, d), (c, d + 1), (c + 1, d + 1)))
const MARGIN = parse(Int, get(ENV, "MARGIN", "1"))
cell_stable(c, d) = all(four_stable(c + i, d + j) for i in -MARGIN:MARGIN for j in -MARGIN:MARGIN)
function inside_stable(a, b)            # every level-P cell containing the level-L point (a, b) has four stable corners
    if isodd(a) && isodd(b)
        cell_stable(fld(a, 2), fld(b, 2))
    elseif isodd(a)
        cell_stable(fld(a, 2), b ÷ 2) && cell_stable(fld(a, 2), b ÷ 2 - 1)
    else
        cell_stable(a ÷ 2, fld(b, 2)) && cell_stable(a ÷ 2 - 1, fld(b, 2))
    end
end

k = 2^(L - 10)
new = [(a, b) for a in a0*k:a1*k for b in b0*k:b1*k if (isodd(a) || isodd(b)) && INSIDE(reduce_name(L, a, b))]
inner = [p for p in new if inside_stable(p...)]
run = mode == "skip" ? [p for p in new if !inside_stable(p...)] : new
open(file(L, mode == "skip" ? "-skipped" : "-wouldskip"), "w") do io
    for (a, b) in inner; println(io, a, " ", b); end
end
println("level $L ($mode, margin $MARGIN): $(length(new)) new points in the window, $(length(inner)) inside stable cells of level $P; computing $(length(run))")
t0 = time(); ran, had = run_many([reduce_name(L, a, b) for (a, b) in run], file(L); masses = MASSES)
println("  ran $ran ($had already there) in $(round(time() - t0, digits = 1)) s")
und = LatticeName[]
for line in eachline(file(L))
    startswith(line, '#') && continue
    c = split(line); length(c) >= 21 && c[4] == "undecided" && push!(und, reduce_name(parse(Int, c[1]), parse(Int, c[2]), parse(Int, c[3])))
end
t0 = time(); ran, had = run_many(und, file(L, "-t1e4"); masses = MASSES, rule = EscapeRule(tmax = 1e4))
println("  $(length(und)) undecided at t = 1000 rerun to 1e4: ran $ran ($had already there) in $(round(time() - t0, digits = 1)) s")

# the classes of this level's points, and (full) the test of the skip rule
final = Dict{Tuple{Int,Int},String}()
for f in (file(L), file(L, "-t1e4")), line in eachline(f)
    startswith(line, '#') && continue
    c = split(line); length(c) >= 21 || continue
    parse(Int, c[1]) == L || continue
    final[(parse(Int, c[2]), parse(Int, c[3]))] = c[4]
end
nclass(o) = sum(v == o for v in values(final); init = 0)
println("  level $L points: stable $(nclass("undecided")), escaped $(nclass("escaped")), uncertain $(nclass("uncertain")), failed/error $(nclass("failed") + nclass("error"))")
if mode == "full"
    bad = [p for p in inner if get(final, p, "") != "undecided"]
    println("  skip test: $(length(inner)) points lie inside stable level-$P cells; NOT stable among them: $(length(bad))")
    for p in bad[1:min(end, 20)]; println("    ", p, " ", final[p]); end
end
