# The three-body equations in the Levi-Civita chart of one pair. No integrator in this file.
#
# For the pair (i, j) with third body k:   r = q_j − q_i,   R = q_k − (centre of mass of the pair).
# The chart replaces r by z with r = z² (complex notation), and time by τ with dt = |z|² dτ.
# State w = (z₁, z₂, z₁′, z₂′, R_x, R_y, Ṙ_x, Ṙ_y, t); ′ is d/dτ, a dot is d/dt.
#
#   z″ = (χ/2) z + ½ |z|² z̄ f
#   R′ = |z|² Ṙ,     (Ṙ)′ = |z|² (M/M_p) a_k,     t′ = |z|²
#
#   f   = m_k [(q_k − q_j)/r_jk³ − (q_k − q_i)/r_ik³]
#   a_k = m_i (q_i − q_k)/r_ik³ + m_j (q_j − q_k)/r_jk³
#   q_k − q_i = R + (m_j/M_p) r,     q_k − q_j = R − (m_i/M_p) r
#   m_pair χ = E − ½ m_out |Ṙ|² + m_i m_k/r_ik + m_j m_k/r_jk
#
# with M_p = m_i + m_j, M the total mass, m_pair = m_i m_j/M_p, m_out = M_p m_k/M, and E the total energy.
# The equations are regular at r = 0. They assume the centre of mass at rest at the origin.
# The third mass may be zero; the masses of the pair may not.

export LCPair, to_chart, from_chart, from_chart!, lc_rhs!, lc_monitor, select_chart, smallest_side, CARTESIAN, ChartEquations, SwitchingLeviCivita

"The constants of one pair's chart: masses in the base type, the total energy in the number type."
struct LCPair{B,NT}
    i::Int; j::Int; k::Int
    mi::B; mj::B; mk::B
    Mp::B; M::B; m_pair::B; m_out::B
    fi::B            # m_j/M_p:  q_k − q_i = R + fi r
    fj::B            # m_i/M_p:  q_k − q_j = R − fj r
    E::NT
end

function LCPair(pair::Tuple{Int,Int}, masses::Tuple{Real,Real,Real}, E::NT) where {NT}
    B = basetype(NT); i, j = pair; k = 6 - i - j
    mi, mj, mk = B(masses[i]), B(masses[j]), B(masses[k])
    Mp = mi + mj; M = Mp + mk
    LCPair{B,NT}(i, j, k, mi, mj, mk, Mp, M, mi * mj / Mp, Mp * mk / M, mj / Mp, mi / Mp, E)
end

"The chart state of a Cartesian state y at time t."
function to_chart(y::Vector{NT}, t, c::LCPair) where {NT}
    i, j, k = c.i, c.j, c.k
    rx = y[2j-1] - y[2i-1]; ry = y[2j] - y[2i]
    vx = y[6+2j-1] - y[6+2i-1]; vy = y[6+2j] - y[6+2i]
    r = sqrt(rx * rx + ry * ry)
    iszero(r) && throw(DomainError(r, "the pair is at collision"))
    # the square root z of r, on the branch that never takes the root of a number near zero
    if rx >= 0
        z1 = sqrt((r + rx) / 2); z2 = ry / (2 * z1)
    else
        z2 = (ry >= 0 ? 1 : -1) * sqrt((r - rx) / 2); z1 = ry / (2 * z2)
    end
    w = Vector{NT}(undef, 9)
    w[1] = z1; w[2] = z2
    w[3] = (vx * z1 + vy * z2) / 2            # z′ = ½ ṙ z̄
    w[4] = (vy * z1 - vx * z2) / 2
    for d in 0:1
        w[5+d] = y[2k-1+d] - (c.mi * y[2i-1+d] + c.mj * y[2j-1+d]) / c.Mp
        w[7+d] = y[6+2k-1+d] - (c.mi * y[6+2i-1+d] + c.mj * y[6+2j-1+d]) / c.Mp
    end
    w[9] = t
    w
end

"The Cartesian state of a chart state (its time is w[9])."
from_chart(w::AbstractVector{NT}, c::LCPair) where {NT} = from_chart!(Vector{NT}(undef, 12), w, c)

"The same, written into y."
function from_chart!(y::AbstractVector, w::AbstractVector, c::LCPair)
    i, j, k = c.i, c.j, c.k
    z1, z2, p1, p2 = w[1], w[2], w[3], w[4]
    r = z1 * z1 + z2 * z2
    rel = (z1 * z1 - z2 * z2, 2 * z1 * z2)                              # r = z²
    vel = (2 * (z1 * p1 - z2 * p2) / r, 2 * (z1 * p2 + z2 * p1) / r)    # ṙ = 2 z′ / z̄
    g = -c.mk / c.M                                                     # the pair's centre of mass is g R
    for d in 0:1
        cm = g * w[5+d]; cv = g * w[7+d]
        y[2i-1+d] = cm - c.fi * rel[d+1];  y[6+2i-1+d] = cv - c.fi * vel[d+1]
        y[2j-1+d] = cm + c.fj * rel[d+1];  y[6+2j-1+d] = cv + c.fj * vel[d+1]
        y[2k-1+d] = cm + w[5+d];           y[6+2k-1+d] = cv + w[7+d]
    end
    y
end

"The pair's quantities at a chart state: |z|², f, (M/M_p) a_k, χ."
function lc_forces(w::AbstractVector{NT}, c::LCPair) where {NT}
    z1, z2 = w[1], w[2]
    r = z1 * z1 + z2 * z2
    qx = z1 * z1 - z2 * z2; qy = 2 * z1 * z2
    dix = w[5] + c.fi * qx; diy = w[6] + c.fi * qy          # q_k − q_i
    djx = w[5] - c.fj * qx; djy = w[6] - c.fj * qy          # q_k − q_j
    rik = sqrt(dix * dix + diy * diy); rjk = sqrt(djx * djx + djy * djy)
    ci = 1 / (rik * rik * rik); cj = 1 / (rjk * rjk * rjk)
    fx = c.mk * (cj * djx - ci * dix); fy = c.mk * (cj * djy - ci * diy)
    kout = c.M / c.Mp
    ax = -kout * (c.mi * ci * dix + c.mj * cj * djx); ay = -kout * (c.mi * ci * diy + c.mj * cj * djy)
    χ = (c.E - c.m_out * (w[7] * w[7] + w[8] * w[8]) / 2 + c.mi * c.mk / rik + c.mj * c.mk / rjk) / c.m_pair
    r, fx, fy, ax, ay, χ
end

"dw/dτ."
function lc_rhs!(dw::AbstractVector{NT}, w::AbstractVector{NT}, c::LCPair) where {NT}
    z1, z2 = w[1], w[2]
    r, fx, fy, ax, ay, χ = lc_forces(w, c)
    dw[1] = w[3]; dw[2] = w[4]
    dw[3] = (χ * z1 + r * (z1 * fx + z2 * fy)) / 2
    dw[4] = (χ * z2 + r * (z1 * fy - z2 * fx)) / 2
    dw[5] = r * w[7]; dw[6] = r * w[8]
    dw[7] = r * ax; dw[8] = r * ay
    dw[9] = r
    nothing
end

"The equations of one pair's chart, as a right-hand side `eq(dw, w)` that an integrator can recognise."
struct ChartEquations{C<:LCPair}
    c::C
end
(eq::ChartEquations)(dw, w) = lc_rhs!(dw, w, eq.c)

"2|z′|² − χ|z|² − M_p: zero along a solution (it is the energy equation of the pair)."
function lc_monitor(w::Vector{NT}, c::LCPair) where {NT}
    r, _, _, _, _, χ = lc_forces(w, c)
    2 * (w[3] * w[3] + w[4] * w[4]) - χ * r - c.Mp
end

"The smallest of the three distances between bodies in a Cartesian state (as a plain number)."
function smallest_side(y::AbstractVector)
    side(i, j) = (dx = value(y[2j-1]) - value(y[2i-1]); dy = value(y[2j]) - value(y[2i]); sqrt(dx * dx + dy * dy))
    min(side(1, 2), side(1, 3), side(2, 3))
end

"The Cartesian chart, as a value of the chart selection."
const CARTESIAN = (0, 0)

"""
Which chart a Cartesian state y should be in, given the current one. ρ_ij = r_ij / min(r_ik, r_jk).
A pair's chart is kept while its ρ ≤ ρ_out; otherwise the pair with the smallest ρ is taken if its
ρ < ρ_in, and the Cartesian chart if not.
"""
function select_chart(y::Vector, current::Tuple{Int,Int} = CARTESIAN; ρ_in = 0.1, ρ_out = 0.2)
    side(i, j) = (dx = value(y[2j-1]) - value(y[2i-1]); dy = value(y[2j]) - value(y[2i]); sqrt(dx * dx + dy * dy))
    r12 = side(1, 2); r13 = side(1, 3); r23 = side(2, 3)
    pairs = ((1, 2), (1, 3), (2, 3))
    ρ = (r12 / min(r13, r23), r13 / min(r12, r23), r23 / min(r12, r13))
    for n in 1:3
        pairs[n] == current && ρ[n] <= ρ_out && return current
    end
    n = argmin(ρ)
    ρ[n] < ρ_in ? pairs[n] : CARTESIAN
end

"""
The regularization in use: the Levi-Civita chart of a close pair, entered when the pair's ρ falls below
ρ_in and left when it rises above ρ_out (see `select_chart`).
"""
struct SwitchingLeviCivita
    ρ_in::Float64
    ρ_out::Float64
end
SwitchingLeviCivita() = SwitchingLeviCivita(0.1, 0.2)
plain_chart(::SwitchingLeviCivita) = CARTESIAN
select(r::SwitchingLeviCivita, y, current) = select_chart(y, current; ρ_in = r.ρ_in, ρ_out = r.ρ_out)
function chart_equations(::SwitchingLeviCivita, chart::Tuple{Int,Int}, y, t, masses)
    c = LCPair(chart, masses, energy(y, masses))
    ChartEquations(c), to_chart(y, t, c)
end
cartesian!(y, eq::ChartEquations, w) = from_chart!(y, w, eq.c)
clock(::ChartEquations, w) = w[9]
clock_rate(::ChartEquations, w) = value(w[1])^2 + value(w[2])^2
