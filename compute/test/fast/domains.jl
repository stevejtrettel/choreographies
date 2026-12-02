# The start domains for other masses: the lower half of the disk when m₁ = m₂, the whole disk otherwise,
# and the mirror symmetry (v → −v swaps bodies 1 and 2 when m₁ = m₂) on the start map and on whole runs.

using Test
using EscapeEngine
import EscapeEngine: all_cells, carried

@testset "domains" begin
    L = 6; N = 2^L
    pts = [(a, b) for a in -N:N for b in -N:N]
    disk = count(p -> in_open_disk(reduce_name(L, p...)), pts)
    half = count(p -> in_lower_half(reduce_name(L, p...)), pts)
    axis = count(p -> p[2] == 0 && p[1] != 0 && p[1]^2 < 4^L, pts)
    direct = count(p -> 0 < p[1]^2 + p[2]^2 < 4^L, pts)
    @test record("domains 1", "the open disk at level 6 is every lattice point with 0 < a² + b² < 4^6", disk == direct)
    @test record("domains 1", "two lower halves and the axis v = 0 make the open disk", 2 * half + axis == disk)
    @test record("domains 1", "the centre and the rim are not starts", !in_open_disk(reduce_name(0, 0, 0)) && !in_open_disk(reduce_name(L, N, 0)) && !in_lower_half(reduce_name(L, 0, -N)))
    @test record("domains 1", "the wedge lies inside the lower half", all(in_lower_half(reduce_name(L, p...)) for p in pts if in_wedge(reduce_name(L, p...))))
    @test record("domains 1", "the lower half has points left of the centre, which the wedge has not", in_lower_half(reduce_name(L, -5, -3)) && !in_wedge(reduce_name(L, -5, -3)))
    @test record("domains 2", "equal masses: the wedge", start_domain((1, 1, 1)) === in_wedge && start_domain((0.5, 0.5, 0.5)) === in_wedge)
    @test record("domains 2", "m₁ = m₂ only: the lower half", start_domain((1, 1, 2)) === in_lower_half)
    @test record("domains 2", "all different, or the equal pair is not (1, 2): the whole disk", start_domain((1, 2, 4)) === in_open_disk && start_domain((2, 1, 1)) === in_open_disk)

    # the mirror on the start map: sides r₁₂ equal, r₁₃ and r₂₃ exchanged
    side(y, i, j) = hypot(y[2i-1] - y[2j-1], y[2i] - y[2j])
    function mirror_miss(M)
        worst = 0.0
        for (a, b) in ((13, -7), (-21, -40), (50, -3), (-9, -55), (30, -30))
            y = start_state(reduce_name(L, a, b), M, Float64); z = start_state(reduce_name(L, a, -b), M, Float64)
            worst = max(worst, abs(side(y, 1, 2) - side(z, 1, 2)), abs(side(y, 1, 3) - side(z, 2, 3)), abs(side(y, 2, 3) - side(z, 1, 3)))
        end
        worst
    end
    @test record("domains 3", "masses (0.75, 0.75, 1.5): the mirror start is the start with bodies 1 and 2 swapped (largest side difference)", mirror_miss((0.75, 0.75, 1.5)), 1e-13)
    @test record("domains 3", "masses (1, 2, 4): it is not (the check can fail)", mirror_miss((1.0, 2.0, 4.0)) > 1e-3)

    # the mirror on whole runs at masses (0.75, 0.75, 1.5): outcome the same, bodies 1 and 2 swapped
    M = (0.75, 0.75, 1.5); swap = (0, 2, 1, 3)
    verdict(a, b) = decide(Vern9Method(), carried(start_state(reduce_name(L, a, b), M, Float64; derivatives = true)), M, 1e-12)
    escaped = 0; consistent = true; unequal_bodies = Set{Int}()
    for (a, b) in ((13, -7), (-21, -40), (50, -3), (-9, -55), (30, -30), (-40, -20), (22, -51), (5, -33), (-33, -9), (44, -41))
        r = verdict(a, b); r.outcome === :escaped || continue
        m = verdict(a, -b)
        escaped += 1; push!(unequal_bodies, r.body)
        consistent &= m.outcome === :escaped && m.body == swap[r.body+1] && abs(m.t - r.t) < 1.0
    end
    @test record("domains 4", "at least 3 of the 10 trial starts escape (otherwise the test says nothing)", escaped >= 3)
    @test record("domains 4", "every escaping start's mirror escapes with bodies 1 and 2 swapped, at the same time", consistent)

    # subdivision in the lower half: points left of the centre are computed, nothing above v = 0
    rule = RefineRule()
    field(level, a, b) = PointInfo(Int8(sqrt(2.0) * a / 2^level < -0.5 ? 2 : 1), 0.5 / (abs(sqrt(2.0) * a / 2^level + 0.5) + 1e-6))
    base = 5; target = 7
    points = Dict{Tuple{Int,Int},PointInfo}()
    for a in -(2^base):2^base, b in -(2^base):2^base
        in_lower_half(reduce_name(base, a, b)) && (points[(a, b)] = field(base, a, b))
    end
    cells = all_cells(points, base)
    @test record("domains 5", "cells left of the centre are found", any(c[1] < -5 for c in cells))
    new = Tuple{Int,Int,Int}[]
    refine(copy(points), cells, base, target, (level, coords) -> (append!(new, [(level, c...) for c in coords]); [field(level, c...) for c in coords]); rule, inside = in_lower_half)
    @test record("domains 5", "new points are computed left of the centre", count(p -> p[2] < 0, new) > 50)
    @test record("domains 5", "every new point is in the lower half", all(in_lower_half(reduce_name(p...)) for p in new))
    above = Tuple{Int,Int,Int}[]
    refine(copy(points), cells, base, target, (level, coords) -> (append!(above, [(level, c...) for c in coords]); [field(level, c...) for c in coords]); rule)
    @test record("domains 5", "with the default (the wedge) the same call computes nothing left of the centre", !any(p[2] < 0 for p in above))
end
