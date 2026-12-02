# The start map: a name → the triangle at rest with that shape and total energy −1.
#
# 1. The disk point gives a unit vector s on the shape sphere (inverse Lambert equal-area projection about
#    the equilateral shape):   s = (u φ, v φ, 1 − (u² + v²)/2),   φ = √(1 − (u² + v²)/4).
#    With ξ = u/√2, η = v/√2 and P = 2 − ξ² − η² this is   s = (ξ √P, η √P, 1 − ξ² − η²).
#    For a lattice name ξ = a/2^L, η = b/2^L, and P and s₃ are formed from exact integers.
# 2. The shape gives a triangle with moment of inertia 1. With Z₁ = √μ₁ (q₁ − q₂), Z₂ = √μ₂ (q₃ − c₁₂)
#    as complex numbers (c₁₂ the centre of mass of bodies 1 and 2, μ₁ = m₁m₂/(m₁+m₂), μ₂ = m₃(m₁+m₂)/M):
#        Z₁ = √((1 + s₁)/2)  (real, positive),      Z₂ = (s₂ − i s₃) / (2 Z₁).
#    The centre of mass is put at the origin.
# 3. All positions are multiplied by the potential U of that triangle, so that at rest H = −U = −1.
#
# The state is (q₁x, q₁y, q₂x, q₂y, q₃x, q₃y, then the six velocities, all zero).
# With derivatives, each entry is a Dual{2,T} carrying ∂/∂u and ∂/∂v.

export start_state, disk_to_shape, potential

"The potential U = Σ m_i m_j / r_ij of the positions in y[1:6]."
function potential(y::AbstractVector{NT}, m) where {NT}
    U = zero(NT)
    for i in 1:3, j in i+1:3
        dx = y[2j-1] - y[2i-1]; dy = y[2j] - y[2i]
        U += (m[i] * m[j]) / sqrt(dx * dx + dy * dy)
    end
    U
end

# ξ, η, P = 2 − ξ² − η² and s₃ = 1 − ξ² − η² for a name, in T or in Dual{2,T}.

function disk_quantities(n::LatticeName, ::Type{T}, derivatives::Bool) where {T}
    in_disk(n) || throw(DomainError(n, "the point is not inside the disk"))
    scale = T(Int64(1) << n.L); four = T(four_to(n.L)); ss = sum_of_squares(n)
    ξ = T(n.a) / scale; η = T(n.b) / scale
    P = T(checked_sub(checked_mul(Int64(2), four_to(n.L)), ss)) / four       # exact integers, then one division
    s3 = T(checked_sub(four_to(n.L), ss)) / four
    derivatives || return ξ, η, P, s3
    r = sqrt(T(2)); h = 1 / r                                                 # √2 and 1/√2 in T
    D = Dual{2,T}
    D(ξ, (h, zero(T))), D(η, (zero(T), h)), D(P, (-r * ξ, -r * η)), D(s3, (-r * ξ, -r * η))
end

function disk_quantities(n::ExplicitName, ::Type{T}, derivatives::Bool) where {T}
    in_disk(n) || throw(DomainError(n, "the point is not inside the disk"))
    r = sqrt(T(2))
    if derivatives
        D = Dual{2,T}
        ξ = D(T(n.u), (one(T), zero(T))) / r; η = D(T(n.v), (zero(T), one(T))) / r
    else
        ξ = T(n.u) / r; η = T(n.v) / r
    end
    w = ξ * ξ + η * η
    ξ, η, 2 - w, 1 - w
end

"The point of the shape sphere for a name: (s₁, s₂, s₃)."
function disk_to_shape(n, ::Type{T}; derivatives::Bool = false) where {T}
    ξ, η, P, s3 = disk_quantities(n, T, derivatives)
    root = sqrt(P)
    (ξ * root, η * root, s3)
end

"""
    start_state(name, masses, T; derivatives = false)

The state of the start `name` for the three `masses`, as a vector of 12 numbers of type `T`
(or `Dual{2,T}` carrying ∂/∂u and ∂/∂v when `derivatives` is true).
"""
function start_state(n, masses::Tuple{Real,Real,Real}, ::Type{T}; derivatives::Bool = false) where {T}
    s1, s2, s3 = disk_to_shape(n, T; derivatives)
    NT = typeof(s1)
    m1, m2, m3 = T.(masses)
    Mp = m1 + m2; M = Mp + m3
    μ1 = (m1 * m2) / Mp; μ2 = (m3 * Mp) / M

    Z1 = sqrt((1 + s1) / 2)
    Z2x = s2 / (2 * Z1); Z2y = -s3 / (2 * Z1)

    d = Z1 / sqrt(μ1)                               # q₁ − q₂, along the x axis
    ex = Z2x / sqrt(μ2); ey = Z2y / sqrt(μ2)        # q₃ − c₁₂
    cx = -(m3 / M) * ex; cy = -(m3 / M) * ey        # c₁₂, with the total centre of mass at the origin

    y = zeros(NT, 12)
    y[1] = cx + (m2 / Mp) * d; y[2] = cy
    y[3] = cx - (m1 / Mp) * d; y[4] = cy
    y[5] = cx + ex;            y[6] = cy + ey

    U = potential(y, (m1, m2, m3))
    for k in 1:6
        y[k] = y[k] * U
    end
    y
end
