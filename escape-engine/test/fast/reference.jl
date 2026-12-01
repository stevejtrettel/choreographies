# Closed-form references in 256-bit arithmetic, written for the tests. They share no code with the engine.

setprecision(BigFloat, 256)

"The test bound for integrate-and-compare rows: (100 tol + 16 ulp) × steps × Γ."
bnd(tol, ::Type{T}, steps, Γ) where {T} = (100 * big(tol) + 16 * big(eps(T))) * steps * Γ

"Solve Kepler's equation E − e sin E = M."
function eccentric_anomaly(e::BigFloat, M::BigFloat)
    E = M + e * sin(M)
    for _ in 1:200
        dE = (E - e * sin(E) - M) / (1 - e * cos(E) + big(1e-70))
        E -= dE
        abs(dE) < big(10.0)^-70 && break
    end
    E
end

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
    η = big(1.0)
    for _ in 1:200
        dη = (k * (η + sin(η)) - t) / (k * (1 + cos(η)))
        η -= dη
        abs(dη) < big(10.0)^-70 && break
    end
    r0 * (1 + cos(η)) / 2
end
radial_fall_time(r0, μ) = big(pi) / 2 * big(r0)^(big(3) / 2) / sqrt(2 * big(μ))

"A fixed linear congruential generator, the same on every Julia version."
mutable struct Lcg2; s::UInt64; end
function next_unit!(g::Lcg2)
    g.s = g.s * 6364136223846793005 + 1442695040888963407
    Float64(g.s >> 33) / 2.0^31
end
