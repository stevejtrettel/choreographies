# Adaptive subdivision of the lattice, guided by the stretch.
#
# A cell of level ℓ is the lattice square with corners (a, b), (a+1, b), (a, b+1), (a+1, b+1) in that level's
# integer coordinates. Splitting it computes its 5 new points of level ℓ+1 (4 edge midpoints and the centre)
# and yields 4 cells of level ℓ+1.
#
# For a decided corner, P = (spacing of the level) × (its sideways stretch at the escape call): the relative
# displacement between neighbouring orbits. Measured over the whole wedge (resolved-10.txt): neighbours agree
# for 92% of points with P < 0.01, 70% with 0.03 ≤ P < 0.1, 46% with 0.1 ≤ P < 0.3, 10% with 0.3 ≤ P < 1.
# Each level halves P.
#
# The rule (compared with alternatives by replay on uniform data: replay2-*.txt):
#   split a cell when some decided corner has   resolved ≤ P < resolved × factor × 2^(levels left),
#   i.e. its strip should become resolved within the levels left; or when the corners do not all have the
#   same class and one of them is already resolved (P < resolved): the edge of a resolved region.
# resolved = 0.1 (compared with 1, 10, 100), factor = 4 (compared with 0.5, 1, 2, 8, 32).
#
# A cell that is not split is "coloured" only if all its corners are decided with the same body and P < resolved;
# otherwise nothing is claimed about its interior.

export RefineRule, PointInfo, split_cell, cell_colour, refine

Base.@kwdef struct RefineRule
    resolved::Float64 = 0.1
    factor::Float64 = 4.0
end

"What the subdivision needs to know about a computed point: class (0 = not decided, 1..3 = the body) and sideways stretch."
struct PointInfo
    class::Int8
    sideways::Float64
end
PointInfo(r::NamedTuple) = PointInfo(r.outcome === :escaped ? Int8(r.body) : Int8(0), r.sideways)

spacing(level::Int) = sqrt(2.0) / 2.0^level

"Should a cell of the given level be split? `corners` are those of its corners that are in the wedge."
function split_cell(corners, level::Int, target::Int, rule::RefineRule)
    level < target || return false
    h = spacing(level); limit = rule.resolved * rule.factor * 2.0^(target - level)
    same = true; resolved_corner = false
    first_class = first(corners).class
    for c in corners
        same &= c.class == first_class
        if c.class > 0
            P = h * c.sideways
            rule.resolved <= P < limit && return true
            resolved_corner |= P < rule.resolved
        end
    end
    !same && resolved_corner
end

"The body a finished cell is coloured with (all corners decided with it and resolved), or 0."
function cell_colour(corners, level::Int, rule::RefineRule)
    h = spacing(level); body = first(corners).class
    body > 0 || return Int8(0)
    for c in corners
        (c.class == body && h * c.sideways < rule.resolved) || return Int8(0)
    end
    body
end

corner_coordinates(a::Int, b::Int) = ((a, b), (a + 1, b), (a, b + 1), (a + 1, b + 1))

"""
Subdivide from `base` level to `target` level.
`points` maps the base level's integer coordinates (a, b) of every computed base point to its PointInfo.
`cells` are the base-level cells (a, b) to start from. `compute(level, coords)` must return the PointInfo of
each new point, in order; it is called once per level with the level's new points.
`report(level, cells split, new points, finished cells with their colours)` is called once per level.
`follow = true` re-tests the unsplit neighbours of every split cell with the new points on the shared edge
(`compute` is then called more than once per level).
`inside(name)` says which lattice points are starts (default: the equal-mass wedge; see `start_domain`).
Returns the cells of the target level that were reached, with the points of the target level known there.
"""
function refine(points::Dict{Tuple{Int,Int},PointInfo}, cells::Vector{Tuple{Int,Int}}, base::Int, target::Int, compute;
                rule::RefineRule = RefineRule(), report = (args...) -> nothing, inside = in_wedge, follow::Bool = false)
    for level in base:target
        splits = Tuple{Int,Int}[]; finished = Tuple{Int,Int,Int8}[]
        for (a, b) in cells
            corners = [points[c] for c in corner_coordinates(a, b) if haskey(points, c)]
            isempty(corners) && continue
            if split_cell(corners, level, target, rule)
                push!(splits, (a, b))
            else
                push!(finished, (a, b, cell_colour(corners, level, rule)))
            end
        end
        if level == target
            report(level, splits, Tuple{Int,Int}[], finished)
            return cells, points
        end
        # the new points of the next level, each once, in a fixed order
        wanted = Set{Tuple{Int,Int}}()
        for (a, b) in splits
            A = 2a; B = 2b
            for c in ((A + 1, B), (A, B + 1), (A + 1, B + 1), (A + 2, B + 1), (A + 1, B + 2))
                push!(wanted, c)
            end
        end
        new_points = sort!([c for c in wanted if inside(reduce_name(level + 1, c[1], c[2]))])
        values = compute(level + 1, new_points)
        next = Dict{Tuple{Int,Int},PointInfo}()
        for (a, b) in splits, c in corner_coordinates(a, b)
            haskey(points, c) && (next[(2 * c[1], 2 * c[2])] = points[c])
        end
        for (c, v) in zip(new_points, values)
            next[c] = v
        end
        if follow
            # Follow strands across cell edges: an unsplit cell next to a split one now has computed points on
            # the shared edge. Test it again with those counted as extra corners (at this level's spacing);
            # if it splits, its own neighbours are tested in turn, until no more cells join.
            cellset = Set(cells); splitset = Set(splits); frontier = splits
            while !isempty(frontier)
                candidates = Set{Tuple{Int,Int}}()
                for (a, b) in frontier, n in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1))
                    n in cellset && !(n in splitset) && push!(candidates, n)
                end
                joined = Tuple{Int,Int}[]
                for (a, b) in sort!(collect(candidates))
                    seen = [points[c] for c in corner_coordinates(a, b) if haskey(points, c)]
                    for m in ((2a + 1, 2b), (2a, 2b + 1), (2a + 2, 2b + 1), (2a + 1, 2b + 2))
                        haskey(next, m) && push!(seen, next[m])
                    end
                    !isempty(seen) && split_cell(seen, level, target, rule) && push!(joined, (a, b))
                end
                isempty(joined) && break
                more = Set{Tuple{Int,Int}}()
                for (a, b) in joined, c in ((2a + 1, 2b), (2a, 2b + 1), (2a + 1, 2b + 1), (2a + 2, 2b + 1), (2a + 1, 2b + 2))
                    haskey(next, c) || push!(more, c)
                end
                extra = sort!([c for c in more if inside(reduce_name(level + 1, c[1], c[2]))])
                extra_values = compute(level + 1, extra)
                for (a, b) in joined, c in corner_coordinates(a, b)
                    haskey(points, c) && (next[(2 * c[1], 2 * c[2])] = points[c])
                end
                for (c, v) in zip(extra, extra_values)
                    next[c] = v
                end
                append!(splits, joined); append!(new_points, extra); union!(splitset, joined); frontier = joined
            end
            filter!(f -> !((f[1], f[2]) in splitset), finished)
        end
        report(level, splits, new_points, finished)
        cells = Tuple{Int,Int}[]
        for (a, b) in splits
            A = 2a; B = 2b
            push!(cells, (A, B), (A + 1, B), (A, B + 1), (A + 1, B + 1))
        end
        points = next
    end
    cells, points
end

"""
The points of a runner file, as a dictionary from integer coordinates (a, b) at `level` to PointInfo.
Points of finer levels than `level` are skipped. Reads line by line (the files can be large).
"""
function load_points(path::AbstractString, level::Int; into = Dict{Tuple{Int,Int},PointInfo}())
    for line in eachline(path)
        (isempty(line) || startswith(line, '#')) && continue
        c = split(line)
        length(c) >= 21 || continue                      # 21 fields, or 25 with the extras
        l = parse(Int, c[1])
        l <= level || continue
        s = 2^(level - l)
        class = c[4] == "escaped" ? parse(Int8, c[5]) : Int8(0)
        into[(parse(Int, c[2]) * s, parse(Int, c[3]) * s)] = PointInfo(class, parse(Float64, c[14]))
    end
    into
end

"Every cell of `level` that has at least one corner among `points`."
function all_cells(points::Dict{Tuple{Int,Int},PointInfo}, level::Int)
    N = 2^level
    [(a, b) for a in -N:N-1 for b in -N:N-1 if any(haskey(points, c) for c in corner_coordinates(a, b))]
end
