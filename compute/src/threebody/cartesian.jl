# The three-body equations in plain (Cartesian) form.
#
# State y = (q₁x, q₁y, q₂x, q₂y, q₃x, q₃y, then the velocities in the same order).
#   dq_i/dt = q̇_i,     dq̇_i/dt = Σ_{j≠i} m_j (q_j − q_i) / r_ij³.
# A mass may be zero (a test particle), which is how two-body motion is tested.

export cartesian_rhs!, energy, force_function, smallest_side, PlainEquations

"The right-hand side for masses m (a tuple of three numbers of the base type)."
function cartesian_rhs!(dy::AbstractVector{NT}, y::AbstractVector{NT}, m) where {NT}
    for k in 1:6
        dy[k] = y[6+k]
        dy[6+k] = zero(NT)
    end
    for i in 1:3, j in i+1:3
        dx = y[2j-1] - y[2i-1]; dyy = y[2j] - y[2i]
        r2 = dx * dx + dyy * dyy
        inv3 = 1 / (r2 * sqrt(r2))
        dy[6+2i-1] += m[j] * dx * inv3; dy[6+2i] += m[j] * dyy * inv3
        dy[6+2j-1] -= m[i] * dx * inv3; dy[6+2j] -= m[i] * dyy * inv3
    end
    nothing
end

"The plain equations for masses m, as a right-hand side `eq(dy, y)` that an integrator can recognise."
struct PlainEquations{M}
    m::M
end
(eq::PlainEquations)(dy, y) = cartesian_rhs!(dy, y, eq.m)

"The total energy H = K − U of a state."
function energy(y::Vector{NT}, masses::Tuple{Real,Real,Real}) where {NT}
    m = basetype(NT).(masses)
    K = zero(NT)
    for i in 1:3
        K += m[i] * (y[6+2i-1] * y[6+2i-1] + y[6+2i] * y[6+2i])
    end
    K / 2 - force_function(y, m)
end

"The force function U = Σ m_i m_j / r_ij > 0 of the positions in y[1:6] (so H = K − U)."
function force_function(y::AbstractVector{NT}, m) where {NT}
    U = zero(NT)
    for i in 1:3, j in i+1:3
        dx = y[2j-1] - y[2i-1]; dy = y[2j] - y[2i]
        U += (m[i] * m[j]) / sqrt(dx * dx + dy * dy)
    end
    U
end

"The smallest of the three distances between bodies in a Cartesian state (as a plain number)."
function smallest_side(y::AbstractVector)
    side(i, j) = (dx = value(y[2j-1]) - value(y[2i-1]); dy = value(y[2j]) - value(y[2i]); sqrt(dx * dx + dy * dy))
    min(side(1, 2), side(1, 3), side(2, 3))
end
