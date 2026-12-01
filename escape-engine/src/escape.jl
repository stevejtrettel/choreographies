# Escape by energy: body k against the other two, (i, j), treated first as a point and then with the first
# correction for the pair's extent.
#
#   r = q_j − q_i (the pair),  R = q_k − (centre of mass of the pair),  R̂ = R/|R|;  dots are velocities.
#   M_p = m_i + m_j,  m_pair = m_i m_j / M_p,  m_out = M_p m_k / M
#
#   E_out  = ½ m_out |Ṙ|² − m_k M_p / |R|            body k against the pair as a point
#   E_pair = ½ m_pair |ṙ|² − m_i m_j / |r|            the pair on its own
#   W      = −m_k m_pair (3 (r·R̂)² − |r|²) / (2 |R|³)   the first correction, at this instant
#
# and when the pair is bound (E_pair < 0):
#   r_max = m_i m_j / |E_pair|,   a_p = r_max / 2      the pair's largest separation and semi-axis
#   e⃗    = ((|ṙ|² − M_p/|r|) r − (r·ṙ) ṙ) / M_p        its eccentricity vector
#   ⟨W⟩   = −m_k m_pair a_p² (1 − 6 e⃗·e⃗ + 15 (e⃗·R̂)²) / (4 |R|³)    W averaged over the pair's orbit, R fixed
#   U_t   = m_k m_pair r_max² / |R|³                   the size of the tidal energy
#   ε     = r_max / |R|
#   E*    = E_out + ⟨W⟩,    Λ = E* / U_t
#
# −0.625 ≤ ⟨W⟩/U_t ≤ 0.3125, so E_out > 0 whenever Λ ≥ 1. Λ and ε are unchanged by the scaling symmetry.
# The total energy is E_out + E_pair + (the exact interaction of k with i and j, plus m_k M_p/|R|) when the
# centre of mass is at rest. No arrays are created; the numbers may carry derivative parts.
#
# KNOWN GAP (docs/plans/escape-engine-brief.md): nothing here measures the numerical error of E*.

export escape_quantities

"""
The quantities above for body k of the Cartesian state y, as a named tuple
(bound, E_out, E_pair, radial, W, r_max, a_p, e2, eR, W_avg, U_t, ε, E_star, Λ), where `radial` is the
outward speed R·Ṙ/|R|, e2 = e⃗·e⃗ and eR = e⃗·R̂. When the pair is not bound the entries from r_max on are NaN.
"""
function escape_quantities(y::AbstractVector{NT}, masses::Tuple{Real,Real,Real}, k::Int) where {NT}
    B = basetype(NT)
    i, j = k == 1 ? (2, 3) : k == 2 ? (1, 3) : (1, 2)
    mi = B(masses[i]); mj = B(masses[j]); mk = B(masses[k])
    Mp = mi + mj; M = Mp + mk; m_pair = mi * mj / Mp; m_out = Mp * mk / M

    rx = y[2j-1] - y[2i-1]; ry = y[2j] - y[2i]
    vx = y[6+2j-1] - y[6+2i-1]; vy = y[6+2j] - y[6+2i]
    Rx = y[2k-1] - (mi * y[2i-1] + mj * y[2j-1]) / Mp; Ry = y[2k] - (mi * y[2i] + mj * y[2j]) / Mp
    Vx = y[6+2k-1] - (mi * y[6+2i-1] + mj * y[6+2j-1]) / Mp; Vy = y[6+2k] - (mi * y[6+2i] + mj * y[6+2j]) / Mp

    r2 = rx * rx + ry * ry; r = sqrt(r2)
    R2 = Rx * Rx + Ry * Ry; R = sqrt(R2); R3 = R2 * R
    v2 = vx * vx + vy * vy; V2 = Vx * Vx + Vy * Vy

    E_out = m_out * V2 / 2 - mk * Mp / R
    E_pair = m_pair * v2 / 2 - mi * mj / r
    radial = (Rx * Vx + Ry * Vy) / R
    rR = (rx * Rx + ry * Ry) / R
    W = -mk * m_pair * (3 * rR * rR - r2) / (2 * R3)

    if !(E_pair < 0)
        none = NT(NaN)
        return (; bound = false, E_out, E_pair, radial, W, r_max = none, a_p = none, e2 = none, eR = none, W_avg = none,
                U_t = none, ε = none, E_star = none, Λ = none)
    end
    r_max = mi * mj / (-E_pair); a_p = r_max / 2
    c = v2 - Mp / r; rv = rx * vx + ry * vy
    ex = (c * rx - rv * vx) / Mp; ey = (c * ry - rv * vy) / Mp
    e2 = ex * ex + ey * ey
    eR = (ex * Rx + ey * Ry) / R
    W_avg = -mk * m_pair * a_p * a_p * (1 - 6 * e2 + 15 * eR * eR) / (4 * R3)
    U_t = mk * m_pair * r_max * r_max / R3
    ε = r_max / R
    E_star = E_out + W_avg
    (; bound = true, E_out, E_pair, radial, W, r_max, a_p, e2, eR, W_avg, U_t, ε, E_star, Λ = E_star / U_t)
end
