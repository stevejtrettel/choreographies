# Labels: the syzygies of a run and the bound-pair label made from them. Optional; off unless asked for.
#
# A syzygy is a moment when the three bodies are on a line. Here it is seen as a change of sign of the triangle's
# signed area between two step ends, and its "middle" is the body between the other two at the later step end.
# LIMIT: only step ends are looked at, so two syzygies inside one step are missed, and the middle is read slightly
# after the crossing (it is 0 when no body is between the others there).
#
# A run of at least 4 syzygies whose middles alternate between the same two bodies is that pair turning about each
# other while the third body is away: a pair token, with its count. The label is the sequence of pair tokens
# (a token directly repeating the previous pair is merged into it), then ">k" when body k escapes:
#     13x11,23x25,13x9,>2     pair 1-3 for 11 syzygies, pair 2-3 for 25, pair 1-3 for 9, then body 2 escapes
# A run with no token and no escape has the label "-". The definition follows docs/plans/escape-strips.md and was
# first tried as slop/escape-engine-experiments/itinerary.jl (rings, arc tips, ring centre: see the brief).

export signed_area, middle_body, pair_tokens, label_text

"Twice the signed area of the triangle of the positions in y[1:6]."
signed_area(y) = (y[3] - y[1]) * (y[6] - y[2]) - (y[4] - y[2]) * (y[5] - y[1])

"The body that lies between the other two (the angle at it is obtuse), or 0 if there is none."
function middle_body(y)
    for m in 1:3
        a, b = m == 1 ? (2, 3) : m == 2 ? (1, 3) : (1, 2)
        dot = (y[2a-1] - y[2m-1]) * (y[2b-1] - y[2m-1]) + (y[2a] - y[2m]) * (y[2b] - y[2m])
        dot < 0 && return m
    end
    0
end

"The syzygies of a run so far: the sign of the area at the last step end, and the middles in order."
mutable struct Itinerary
    area::Float64
    middles::Vector{Int8}
end
Itinerary(y0) = Itinerary(Float64(signed_area(y0)), Int8[])

"Look at one step end (plain numbers): if the area changed sign since the last one, record the middle."
function record!(it::Itinerary, y)
    A = Float64(signed_area(y))
    (A > 0) != (it.area > 0) && push!(it.middles, Int8(middle_body(y)))
    it.area = A
    nothing
end

"Pair tokens (i, j, count), i < j, from the sequence of middles: maximal runs of at least 4 alternating between two bodies."
function pair_tokens(m::AbstractVector{<:Integer})
    out = Tuple{Int,Int,Int}[]
    n = length(m); k = 1
    while k < n
        i, j = m[k], m[k+1]
        if i == j || i == 0 || j == 0
            k += 1; continue
        end
        e = k + 1
        while e < n && m[e+1] == m[e-1]
            e += 1
        end
        len = e - k + 1
        if len >= 4
            p = minmax(Int(i), Int(j))
            if !isempty(out) && out[end][1:2] == p
                out[end] = (p[1], p[2], out[end][3] + len)
            else
                push!(out, (p[1], p[2], len))
            end
            k = e
        else
            k += 1
        end
    end
    out
end

"The label as text: the tokens as `ijxcount`, then `>k` if body k > 0 escaped; `-` if there is nothing to say."
function label_text(tokens, body::Integer)
    parts = ["$(i)$(j)x$(c)" for (i, j, c) in tokens]
    body > 0 && push!(parts, ">$(body)")
    isempty(parts) ? "-" : join(parts, ",")
end
