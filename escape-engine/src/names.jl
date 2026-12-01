# Names of starts.
#
# A start is a point (u, v) of the disk u² + v² < 2. Two kinds of name:
#
#   LatticeName(L, a, b)   integers, 0 ≤ L ≤ 30, meaning (u, v) = √2 · (a, b) / 2^L.
#                          Stored reduced: a or b is odd, or the name is (0, 0, 0), the centre.
#   ExplicitName(u, v)     a pair of Float64; the point is that pair exactly.
#
# All arithmetic on lattice names is checked 64-bit integer arithmetic: an overflow is an error.

using Base.Checked: checked_mul, checked_add, checked_sub
using Printf: @sprintf

export LatticeName, ExplicitName, reduce_name, in_wedge, in_lower_half, in_open_disk, start_domain, write_name, read_name

const MAX_LEVEL = 30

struct LatticeName
    L::Int
    a::Int64
    b::Int64
    function LatticeName(L::Integer, a::Integer, b::Integer)
        0 <= L <= MAX_LEVEL || throw(ArgumentError("level $L is outside 0…$MAX_LEVEL"))
        L, a, b = Int(L), Int64(a), Int64(b)
        while L > 0 && iseven(a) && iseven(b)
            L -= 1; a >>= 1; b >>= 1
        end
        new(L, a, b)
    end
end

struct ExplicitName
    u::Float64
    v::Float64
end

"The reduced name of the lattice point √2 · (a, b) / 2^L."
reduce_name(L::Integer, a::Integer, b::Integer) = LatticeName(L, a, b)

"4^L as an integer."
four_to(L::Int) = Int64(1) << (2 * L)

"a² + b², checked."
sum_of_squares(n::LatticeName) = checked_add(checked_mul(n.a, n.a), checked_mul(n.b, n.b))

"Whether the point lies in the disk u² + v² < 2, that is a² + b² < 4^L."
in_disk(n::LatticeName) = sum_of_squares(n) < four_to(n.L)
in_disk(n::ExplicitName) = n.u * n.u + n.v * n.v < 2

"""
Whether the point lies in the wedge −60° < θ < 0° of the disk, excluding the centre and the rim:
v < 0, v > −√3 u, 0 < u² + v² < 2. For a lattice name: a > 0, b < 0, 3a² > b², a² + b² < 4^L.
"""
function in_wedge(n::LatticeName)
    n.a > 0 && n.b < 0 || return false
    checked_mul(Int64(3), checked_mul(n.a, n.a)) > checked_mul(n.b, n.b) && in_disk(n)
end

"The lower half of the disk, v < 0, excluding the rim: a fundamental domain when m₁ = m₂ (the reflection v → −v swaps bodies 1 and 2)."
in_lower_half(n::LatticeName) = n.b < 0 && in_disk(n)

"""
The whole disk without its centre and its rim. For equal masses the centre is the equilateral start, which
collapses to triple collision. For other masses the centre is NOT equilateral (it is the triangle with
r_ij² ∝ 1/m_i + 1/m_j); the equilateral start lies elsewhere in the disk and is not excluded here.
"""
in_open_disk(n::LatticeName) = in_disk(n) && !(n.a == 0 && n.b == 0)

"""
The test for the smallest region of the disk that holds every distinct start for these masses:
all equal → the wedge; m₁ = m₂ only → the lower half; otherwise the whole disk without its centre.
(Masses with m₁ = m₃ or m₂ = m₃ only also have a mirror line, but not along v = 0; they get the whole disk.)
"""
function start_domain(masses)
    m1, m2, m3 = masses
    m1 == m2 == m3 ? in_wedge : m1 == m2 ? in_lower_half : in_open_disk
end

# --- writing and reading names ----------------------------------------------------------------------------

"A name as text. Lattice: `L a b`. Explicit: `uv` followed by two hexadecimal floating-point numbers."
write_name(n::LatticeName) = string(n.L, " ", n.a, " ", n.b)
write_name(n::ExplicitName) = string("uv ", @sprintf("%a", n.u), " ", @sprintf("%a", n.v))

function read_name(text::AbstractString)
    parts = split(text)
    if parts[1] == "uv"
        length(parts) == 3 || throw(ArgumentError("an explicit name is `uv u v`"))
        return ExplicitName(parse(Float64, parts[2]), parse(Float64, parts[3]))
    end
    length(parts) == 3 || throw(ArgumentError("a lattice name is `L a b`"))
    LatticeName(parse(Int, parts[1]), parse(Int64, parts[2]), parse(Int64, parts[3]))
end
