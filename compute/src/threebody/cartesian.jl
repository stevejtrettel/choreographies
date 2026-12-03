# The three-body equations in plain (Cartesian) form.
#
# State y = (q₁x, q₁y, q₂x, q₂y, q₃x, q₃y, then the velocities in the same order).
#   dq_i/dt = q̇_i,     dq̇_i/dt = Σ_{j≠i} m_j (q_j − q_i) / r_ij³.
# A mass may be zero (a test particle), which is how two-body motion is tested.
#
# THE RESTRICTED FORM. `plain_rhs!` is the only definition of these equations: Vern9, Feagin12 and Taylor
# all integrate it (compute/README.md §3, rule 3). It is written in the form TaylorIntegration's
# @taylorize accepts, so that Taylor can use the package's fast path on it: every operation takes two
# operands, `(a + b) + c`; no `+=` and no `x = x + y`; no loops, broadcasting or field access. Constants
# come in p and are named on the first line with `local`, as the package's documentation recommends:
# without it a Taylor step costs ~1.4× more (measured). Breaking the form makes the macro fail when the
# package loads. The fast path is checked against the general path on this same function
# (test/fast/taylorform.jl). The operations are those, in the same order, of the loop over pairs this
# replaced (2026-12-02), so results are unchanged to the bit in every number type.

using TaylorIntegration      # @taylorize, and the names the code it writes uses (Taylor1, …)
export plain_rhs!, energy, force_function, smallest_side, PlainEquations

# dy/dt at the state y, for the masses p = (m₁, m₂, m₃). The argument t is not used. (A comment, not a
# docstring: a docstring cannot be attached to what @taylorize produces.)
@taylorize function plain_rhs!(dy, y, p, t)
    local m1 = p[1]; local m2 = p[2]; local m3 = p[3]
    # separations q_j − q_i
    dx12 = y[3] - y[1]; dy12 = y[4] - y[2]
    dx13 = y[5] - y[1]; dy13 = y[6] - y[2]
    dx23 = y[5] - y[3]; dy23 = y[6] - y[4]
    # c_ij = 1 / r_ij³
    s12 = (dx12 * dx12) + (dy12 * dy12)
    s13 = (dx13 * dx13) + (dy13 * dy13)
    s23 = (dx23 * dx23) + (dy23 * dy23)
    c12 = 1 / (s12 * sqrt(s12))
    c13 = 1 / (s13 * sqrt(s13))
    c23 = 1 / (s23 * sqrt(s23))
    # dq/dt = q̇
    dy[1] = y[7]; dy[2] = y[8]; dy[3] = y[9]; dy[4] = y[10]; dy[5] = y[11]; dy[6] = y[12]
    # dq̇_i/dt = Σ_j m_j (q_j − q_i) / r_ij³
    dy[7] = ((m2 * dx12) * c12) + ((m3 * dx13) * c13)
    dy[8] = ((m2 * dy12) * c12) + ((m3 * dy13) * c13)
    dy[9] = ((m3 * dx23) * c23) - ((m1 * dx12) * c12)
    dy[10] = ((m3 * dy23) * c23) - ((m1 * dy12) * c12)
    dy[11] = -(((m1 * dx13) * c13) + ((m2 * dx23) * c23))
    dy[12] = -(((m1 * dy13) * c13) + ((m2 * dy23) * c23))
    nothing
end

"The plain equations for masses m (a tuple of three numbers of the base type), as `eq(dy, y)`."
struct PlainEquations{M}
    m::M
end
(eq::PlainEquations)(dy, y) = plain_rhs!(dy, y, eq.m, nothing)
restricted_form(eq::PlainEquations) = (plain_rhs!, eq.m)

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
