# Stretch: how much the triangle moves when the start moves.
#
# J is the 6 × 2 table of derivatives of the three positions (at fixed time) with respect to the two start
# coordinates; here it is two columns of six numbers. Stretch is J divided by the triangle's size, measured
# by its two singular values σ₁ ≥ σ₂. They do not depend on which two start directions were used.
#
#   with c the largest absolute entry and Ĵ = J/c:
#   g₁₁ = Σ Ĵ_i1²,  g₁₂ = Σ Ĵ_i1 Ĵ_i2,  g₂₂ = Σ Ĵ_i2²,  δ = √(¼(g₁₁ − g₂₂)² + g₁₂²),  λ = ½(g₁₁ + g₂₂) + δ
#   σ₁ = (c/size) √λ
#   σ₂ = (c/size) √(Σ_{i<j} (Ĵ_i1 Ĵ_j2 − Ĵ_j1 Ĵ_i2)²) / √λ
#
# σ₂ comes from the 2 × 2 sub-determinants (their squares sum to det(JᵀJ)); the formula λ − 2δ would lose
# all accuracy when σ₁ is much larger than σ₂. No arrays are created.

export stretch, sideways, position_derivatives, largest_side

"The two columns of J for a state that carries two derivative parts."
position_derivatives(y::AbstractVector) = (ntuple(k -> derivs(y[k])[1], 6), ntuple(k -> derivs(y[k])[2], 6))

"The largest of the three distances between bodies in a Cartesian state (as a plain number)."
function largest_side(y::AbstractVector)
    side(i, j) = (dx = value(y[2j-1]) - value(y[2i-1]); dy = value(y[2j]) - value(y[2i]); sqrt(dx * dx + dy * dy))
    max(side(1, 2), side(1, 3), side(2, 3))
end

"""
(σ₁, σ₂, direction) for the columns c1, c2 of J and the triangle's size. `direction` is the unit vector
in the start plane that is stretched most (first component positive, or zero with the second positive),
or `nothing` when the two stretches are equal to rounding. With a non-finite entry σ₁ = Inf and σ₂ = NaN;
with J = 0 both are zero.
"""
function stretch(c1::NTuple{6,T}, c2::NTuple{6,T}, size) where {T<:AbstractFloat}
    c = zero(T); finite = true
    for k in 1:6
        finite &= isfinite(c1[k]) & isfinite(c2[k])
        c = max(c, abs(c1[k]), abs(c2[k]))
    end
    finite || return (T(Inf), T(NaN), nothing)
    iszero(c) && return (zero(T), zero(T), nothing)
    g11 = zero(T); g12 = zero(T); g22 = zero(T)
    for k in 1:6
        a = c1[k] / c; b = c2[k] / c
        g11 += a * a; g12 += a * b; g22 += b * b
    end
    minors = zero(T)
    for i in 1:5, j in i+1:6
        d = (c1[i] / c) * (c2[j] / c) - (c1[j] / c) * (c2[i] / c)
        minors += d * d
    end
    δ = sqrt((g11 - g22)^2 / 4 + g12^2)
    λ = (g11 + g22) / 2 + δ
    scale = c / T(size)
    σ1 = scale * sqrt(λ)
    σ2 = scale * sqrt(minors) / sqrt(λ)
    δ <= 16 * eps(T) * (g11 + g22) && return (σ1, σ2, nothing)
    p = (g12, λ - g11); q = (λ - g22, g12)
    d = p[1]^2 + p[2]^2 >= q[1]^2 + q[2]^2 ? p : q
    n = sqrt(d[1]^2 + d[2]^2)
    d = (d[1] / n, d[2] / n)
    (d[1] < 0 || (iszero(d[1]) && d[2] < 0)) && (d = (-d[1], -d[2]))
    (σ1, σ2, d)
end
stretch(J::AbstractMatrix, size) = stretch(ntuple(k -> J[k, 1], 6), ntuple(k -> J[k, 2], 6), size)

"""
The columns of J with their component along the 6-vector of velocities removed (plain Euclidean inner
product), so that a shift along the orbit does not count as stretch. Unchanged if the velocities are zero.
The result is the same whether or not J had the fixed-time correction.
"""
function sideways(c1::NTuple{6,T}, c2::NTuple{6,T}, v::NTuple{6,T}) where {T<:AbstractFloat}
    vv = zero(T); a = zero(T); b = zero(T)
    for k in 1:6
        vv += v[k] * v[k]; a += c1[k] * v[k]; b += c2[k] * v[k]
    end
    iszero(vv) && return (c1, c2)
    (ntuple(k -> c1[k] - (a / vv) * v[k], 6), ntuple(k -> c2[k] - (b / vv) * v[k], 6))
end
