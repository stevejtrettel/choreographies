# The subdivision rule and the level-by-level driver, on constructed cases.
# (On real data the driver is checked against an independent Python replay: slop/escape-engine-experiments/refine_check.jl.)

using Test
using EscapeEngine
import EscapeEngine: all_cells, spacing

@testset "refine" begin
    rule = RefineRule()                                   # resolved 0.1, factor 4
    h(l) = spacing(l)
    pt(class, P, level) = PointInfo(Int8(class), P / h(level))      # a corner with a chosen P at that level
    @test record("refine 1", "spacing of level 3 is √2/8", h(3) == sqrt(2.0) / 8)

    # the rule, at level 8 with target 10 (2 levels left): the limit is 0.1 × 4 × 4 = 1.6
    L = 8; T = 10
    all1(P) = [pt(1, P, L) for _ in 1:4]
    @test record("refine 2", "four resolved corners of one body: not split", !split_cell(all1(0.05), L, T, rule))
    @test record("refine 2", "a corner with P = 0.5 (resolvable in 2 levels): split", split_cell([pt(1, 0.05, L), pt(1, 0.5, L), pt(1, 0.05, L), pt(1, 0.05, L)], L, T, rule))
    @test record("refine 2", "P exactly at the resolved threshold counts as unresolved: split", split_cell(all1(0.1), L, T, rule))
    @test record("refine 2", "a corner with P = 2 (beyond the limit 1.6), others the same body unresolved-far: not split", !split_cell(all1(2.0), L, T, rule))
    @test record("refine 2", "just below the limit: split; at the limit: not", split_cell(all1(1.59), L, T, rule) && !split_cell(all1(1.6), L, T, rule))
    @test record("refine 2", "four black corners: not split", !split_cell([pt(0, Inf, L) for _ in 1:4], L, T, rule))
    @test record("refine 2", "four black corners that carry a stretch (as undecided starts do), P = 0.5: not split", !split_cell([pt(0, 0.5, L) for _ in 1:4], L, T, rule))
    @test record("refine 2", "a resolved body next to black: split (the edge of a resolved region)", split_cell([pt(1, 0.05, L), pt(0, Inf, L), pt(0, Inf, L), pt(0, Inf, L)], L, T, rule))
    @test record("refine 2", "two different resolved bodies: split", split_cell([pt(1, 0.05, L), pt(2, 0.05, L)], L, T, rule))
    @test record("refine 2", "a hopeless strip (P = 100) next to black: not split", !split_cell([pt(1, 100.0, L), pt(0, Inf, L), pt(0, Inf, L), pt(0, Inf, L)], L, T, rule))
    @test record("refine 2", "at the target level nothing is split", !split_cell(all1(0.5), T, T, rule))
    @test record("refine 2", "the factor is a setting: with factor 1 the limit is 0.4", split_cell(all1(0.39), L, T, RefineRule(factor = 1.0)) && !split_cell(all1(0.41), L, T, RefineRule(factor = 1.0)))

    # the colour of a finished cell
    @test record("refine 3", "resolved corners of one body: that body", cell_colour(all1(0.05), L, rule) == 1)
    @test record("refine 3", "one unresolved corner: no colour", cell_colour([pt(1, 0.05, L), pt(1, 0.3, L), pt(1, 0.05, L), pt(1, 0.05, L)], L, rule) == 0)
    @test record("refine 3", "two bodies, or black: no colour", cell_colour([pt(1, 0.05, L), pt(2, 0.05, L)], L, rule) == 0 && cell_colour([pt(0, Inf, L)], L, rule) == 0)

    # the driver on a constructed field: a strip of body 2 around the line x = 0.6 in disk units, of half-width
    # 0.004, inside a field of body 1. As in the measured data, the sideways stretch grows toward the strip's
    # edges: 0.5 / (distance to the nearest edge), so P = 0.1 at 5 grid spacings from an edge.
    function field(level, a, b)
        x = sqrt(2.0) * a / 2^level
        d = abs(x - 0.6)
        PointInfo(Int8(d < 0.004 ? 2 : 1), 0.5 / (abs(d - 0.004) + 1e-6))
    end
    base = 5; target = 9
    points = Dict{Tuple{Int,Int},PointInfo}()
    for a in 1:2^base-1, b in -(2^base - 1):-1
        in_wedge(reduce_name(base, a, b)) && (points[(a, b)] = field(base, a, b))
    end
    log = Dict{Int,Any}(); calls = Tuple{Int,Int}[]
    compute(level, coords) = (push!(calls, (level, length(coords))); [field(level, a, b) for (a, b) in coords])
    cells, final = refine(copy(points), all_cells(points, base), base, target, compute; report = (l, s, n, f) -> (log[l] = (copy(s), copy(n), copy(f))))
    @test record("refine 4", "one call per level from base+1 to target", [c[1] for c in calls] == collect(base+1:target))
    ok_unique = true; ok_wedge = true; ok_odd = true; ok_children = true
    for l in base:target-1
        s, n, f = log[l]
        ok_unique &= length(unique(n)) == length(n)
        ok_wedge &= all(in_wedge(reduce_name(l + 1, a, b)) for (a, b) in n)
        ok_odd &= all(isodd(a) || isodd(b) for (a, b) in n)                    # new points are new to their level
        ok_children &= length(log[l+1][1]) + length(log[l+1][3]) <= 4 * length(s)
    end
    @test record("refine 4", "new points: each once, in the wedge, and new to their level", ok_unique && ok_wedge && ok_odd)
    ok_five = true
    for l in base:target-1
        s, n, f = log[l]; have = Set(n)
        for (a, b) in s, c in ((2a + 1, 2b), (2a, 2b + 1), (2a + 1, 2b + 1), (2a + 2, 2b + 1), (2a + 1, 2b + 2))
            ok_five &= (c in have) || !in_wedge(reduce_name(l + 1, c[1], c[2]))
        end
    end
    @test record("refine 4", "every split cell gets all five of its new points that lie in the wedge", ok_five)
    @test record("refine 4", "cells of the next level are children of the cells that were split", ok_children)
    # the strip is found: at the target level there are computed points of body 2, although the base grid
    # (spacing 0.044) is ten times coarser than the strip is wide
    @test record("refine 4", "the thin strip is reached at the target level", any(v.class == 2 for v in values(final)) && !any(v.class == 2 for v in values(points)))
    # far from the strip nothing is refined: the points of each new level lie within 7 of the previous level's
    # spacings of it (5 from the rule, and up to 2 more for the cell that contains such a corner)
    far = maximum(abs(sqrt(2.0) * a / 2^(l + 1) - 0.6) / spacing(l) for l in base:target-1 for (a, b) in log[l][2]; init = 0.0)
    @test record("refine 4", "new points stay near the strip (largest distance, in spacings of the level split)", far, 7.0)
    share = sum(length(log[l][2]) for l in base:target-1) / count(in_wedge(reduce_name(target, a, b)) for a in 1:2^target-1 for b in -(2^target - 1):-1)
    @test record("refine 4", "points computed, as a share of the uniform target grid", share, 0.25)
    # coloured finished cells are right: every finished cell with a colour has that colour at its centre
    wrong = 0; coloured = 0
    for l in base:target
        for (a, b, colour) in log[l][3]
            colour > 0 || continue
            coloured += 1
            wrong += field(l + 1, 2a + 1, 2b + 1).class != colour
        end
    end
    @test record("refine 4", "some finished cells are coloured", coloured > 20)
    @test record("refine 4", "coloured cells whose centre has another body", wrong, 0)
    # one split cell on its own (its neighbours are not split, so nothing else can supply its points)
    lone = Dict{Tuple{Int,Int},PointInfo}((20, -10) => pt(1, 0.5, 6), (21, -10) => pt(1, 0.05, 6), (20, -9) => pt(1, 0.05, 6), (21, -9) => pt(1, 0.05, 6))
    asked = Tuple{Int,Int}[]
    refine(copy(lone), [(20, -10)], 6, 7, (level, coords) -> (append!(asked, coords); [pt(1, 0.01, 7) for _ in coords]))
    @test record("refine 4", "a lone split cell asks for exactly its five new points", sort(asked) == sort([(41, -20), (40, -19), (41, -19), (42, -19), (41, -18)]))

    # the same call again gives the same result
    cells2, final2 = refine(copy(points), all_cells(points, base), base, target, compute)
    @test record("refine 4", "deterministic", cells2 == cells && final2 == final)
end

@testset "refine: following strands" begin
    # A strip of body 2 of half-width 0.002 around the line y = 0.31 x - 0.9 (disk units), in a field of body 1
    # whose points are all far too stretched for the rule (P huge), except inside the strip, where P is in the
    # rule's window. Cell by cell, only cells with a corner inside the strip are split. With `follow`, the cells
    # the strip passes through next to those are split too.
    inside_strip(level, a, b) = abs(sqrt(2.0) * b / 2^level - (0.31 * sqrt(2.0) * a / 2^level - 0.9)) < 0.002
    field(level, a, b) = inside_strip(level, a, b) ? PointInfo(Int8(2), 0.3 / spacing(6)) : PointInfo(Int8(1), 1e9)
    base = 6; target = 9
    points = Dict{Tuple{Int,Int},PointInfo}()
    for a in 1:2^base-1, b in -(2^base - 1):-1
        in_wedge(reduce_name(base, a, b)) && (points[(a, b)] = field(base, a, b))
    end
    cells = all_cells(points, base)
    function run(follow)
        got = Tuple{Int,Int,Int}[]; calls = Int[]
        compute(level, coords) = (push!(calls, level); append!(got, [(level, c...) for c in coords]); [field(level, c...) for c in coords])
        refine(copy(points), cells, base, target, compute; follow)
        got, calls
    end
    plain, plain_calls = run(false); followed, follow_calls = run(true)
    in_strip(got) = count(p -> inside_strip(p...), got)
    @test record("refine 5", "without following, one call per level", plain_calls == collect(base+1:target))
    @test record("refine 5", "with following, more than one call at some level", length(follow_calls) > length(plain_calls))
    @test record("refine 5", "following computes every point the plain run computes", issubset(Set(plain), Set(followed)))
    @test record("refine 5", "the plain run finds some points inside the strip", in_strip(plain) > 0)
    @test record("refine 5", "following finds more points inside the strip (154 against 108 when written)", in_strip(followed) > 1.2 * in_strip(plain))
    @test record("refine 5", "no point is computed twice", length(unique(followed)) == length(followed))
    far = maximum(abs(sqrt(2.0) * p[3] / 2^p[1] - (0.31 * sqrt(2.0) * p[2] / 2^p[1] - 0.9)) / spacing(p[1] - 1) for p in followed)
    @test record("refine 5", "following does not flood the field: new points stay within 3 parent spacings of the strip", far, 3.0)
    @test record("refine 5", "following is deterministic", run(true)[1] == followed)
end
