# Closed-form references in 256-bit arithmetic, written for the tests. They share no code with the engine.

setprecision(BigFloat, 256)

"""
The root of an increasing function f on [lo, hi] (f(lo) ≤ 0 ≤ f(hi)), by bisection to the last bit
(absolute 2⁻²⁵⁶ for a root below 1).
Not Newton's method: at a collision these functions flatten to a triple root, where Newton crawls or
jumps away (it gave separations of 0.92 and 0.59 where the truth is 2e-11 and 1e-5; 2026-12-03).
"""
function increasing_root(f, lo::BigFloat, hi::BigFloat)
    while true
        mid = (lo + hi) / 2
        # (the width test ends a root at exactly 0, toward which halving would go on for ever: 2026-12-03)
        (mid == lo || mid == hi || hi - lo <= eps(BigFloat) * max(1, abs(lo), abs(hi))) && return mid
        f(mid) < 0 ? (lo = mid) : (hi = mid)
    end
end

"Solve Kepler's equation E − e sin E = M, for 0 ≤ e ≤ 1 (the left side increases with E)."
eccentric_anomaly(e::BigFloat, M::BigFloat) = increasing_root(E -> E - e * sin(E) - M, M - e, M + e)

"""
The relative vector of a two-body orbit (attracting mass μ, semi-major axis a, eccentricity e, major axis
turned by the angle `turn`) at time t after passing mean anomaly M0. M0 = π is apocentre, 0 pericentre.
With e = 1 this is the straight-line orbit that starts at rest at separation 2a (for M0 = π).
"""
function kepler_position(a, e, μ, M0, t, turn)
    a, e, μ, t, turn = big(a), big(e), big(μ), big(t), big(turn)
    n = sqrt(μ / a^3)
    E = eccentric_anomaly(e, big(M0) + n * t)
    z = complex(a * (cos(E) - e), a * sqrt(1 - e^2) * sin(E))
    z * cis(turn)
end

"Position and velocity of the relative vector at mean anomaly M0 (0 or π), as Float64-representable values."
function kepler_start(a, e, μ, M0, turn)
    a, e, μ, turn = big(a), big(e), big(μ), big(turn)
    if M0 == 0
        r = complex(a * (1 - e)); v = complex(big(0.0), sqrt(μ / a) * sqrt((1 + e) / (1 - e)))
    else
        r = complex(-a * (1 + e)); v = complex(big(0.0), -sqrt(μ / a) * sqrt((1 - e) / (1 + e)))
    end
    r * cis(turn), v * cis(turn)
end

kepler_period(a, μ) = 2 * big(pi) * sqrt(big(a)^3 / big(μ))

"""
A 12-component state for masses (m1, m2, 0): bodies 1 and 2 on the two-body orbit about their centre of
mass, body 3 (massless) at rest at (50 a, 0). Returned as BigFloat; the test rounds it to the type in use.
"""
function two_body_state(a, e, m1, m2, M0, turn)
    r, v = kepler_start(a, e, m1 + m2, M0, turn)
    f1 = -big(m2) / (m1 + m2); f2 = big(m1) / (m1 + m2)
    BigFloat[real(f1 * r), imag(f1 * r), real(f2 * r), imag(f2 * r), 50 * big(a), 0,
             real(f1 * v), imag(f1 * v), real(f2 * v), imag(f2 * v), 0, 0]
end

"Positions of bodies 1 and 2 of that orbit at time t."
function two_body_truth(a, e, m1, m2, M0, t, turn)
    r = kepler_position(a, e, m1 + m2, M0, t, turn)
    (-big(m2) / (m1 + m2) * r, big(m1) / (m1 + m2) * r)
end

"Straight fall from rest at distance r0 toward an attracting mass μ: the distance at time t (cycloid)."
function radial_fall(r0, μ, t)
    r0, μ, t = big(r0), big(μ), big(t)
    k = sqrt(r0^3 / (8 * μ))                      # t = k (η + sin η), r = r0 (1 + cos η) / 2
    η = increasing_root(η -> k * (η + sin(η)) - t, t / k - 1, t / k + 1)
    r0 * (1 + cos(η)) / 2
end
radial_fall_time(r0, μ) = big(pi) / 2 * big(r0)^(big(3) / 2) / sqrt(2 * big(μ))

"A fixed linear congruential generator, the same on every Julia version."
mutable struct Lcg2; s::UInt64; end
function next_unit!(g::Lcg2)
    g.s = g.s * 6364136223846793005 + 1442695040888963407
    Float64(g.s >> 33) / 2.0^31
end

"A random state with centre of mass and total momentum zero, in type T; components of order 1."
function random_state(g::Lcg2, masses, ::Type{T}) where {T}
    y = T[2 * next_unit!(g) - 1 for _ in 1:12]
    M = sum(masses)
    for d in 1:2, off in (0, 6)
        c = sum(masses[b] * y[off+2(b-1)+d] for b in 1:3) / M
        for b in 1:3
            y[off+2(b-1)+d] -= c
        end
    end
    y
end

import ForwardDiff

"""
A three-body start for the library's run-loop tests: equal masses at rest, centre of mass at the
origin, total energy −1. At (a, b) = (0, 0) the triangle is the one the escape start map gives for the
disk point (6, 20, −18), i.e. (u, v) = (√2·20/64, −√2·18/64); its positions are written out here
(recorded 2026-12-02) so that the library's tests do not depend on the escape code. A close approach
happens near t = 5.36. Moving away from it: body 1 is moved by (a, b) and the other two by −(a, b)/2
(which keeps the centre of mass at the origin), then all positions are scaled by the force function U,
as the start map does, so that H = −U = −1. With `derivatives`, the entries are ForwardDiff numbers
carrying ∂/∂a and ∂/∂b.
"""
const THREE_BODY_START = [2.2424568289346705, 0.6494186493582996, -1.6432981623935594, 0.6494186493582996,
                          -0.5991586665411108, -1.2988372987165995]
function three_body_start(a, b, ::Type{T}; derivatives::Bool = false) where {T}
    A = derivatives ? ForwardDiff.Dual{Nothing}(T(a), one(T), zero(T)) : T(a)
    B = derivatives ? ForwardDiff.Dual{Nothing}(T(b), zero(T), one(T)) : T(b)
    p = T.(THREE_BODY_START)
    # the recorded positions are centred only to double rounding (7.4e-17); centre them in T, as
    # SwitchingLeviCivita checks to 64 ε of T (2026-12-03)
    for d in 1:2
        c = (p[d] + p[2+d] + p[4+d]) / 3
        p[d] -= c; p[2+d] -= c; p[4+d] -= c
    end
    q = [p[1] + A, p[2] + B, p[3] - A / 2, p[4] - B / 2, p[5] - A / 2, p[6] - B / 2]
    U = force_function(q, (1, 1, 1))
    vcat(q .* U, zeros(eltype(q), 6))
end
