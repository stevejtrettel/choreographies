# The tests' own truths (test/fast/reference.jl), near the collision of the straight fall in particular.
# Each is checked against something independent of it: Kepler's equation against its residual, the cycloid
# against Kepler's orbit at e = 1 (a different parametrisation of the same motion), and both against the
# expansion of the fall about the collision.
#
# Bounds, u = 2⁻²⁵⁶ (BigFloat's ε at 256 bits); measured 2026-12-03:
#   truth 1: the residual of a root found to the last bit is a few roundings of max(1, |M|): 8u. Measured 2u.
#   truth 2: at a simple root bisection finds the parameter to rounding; at the collision the root is
#            triple, so only to (rounding)^(1/3), and the separation goes as its square: 16u + (96u)^(2/3),
#            r0 = 1. Measured 4.5e-52 at the collision (bound 1.4e-50), 4e-77 away from it.
#   truth 3: about the collision r = (9μΔt²/2)^(1/3) (1 − r/(5 r0) + c r²/r0²); the c r² term is measured
#            at c ≈ 0.06 for Δt = 1e-2 and 1e-4. Bound: |r / series − 1 + r/(5 r0)| ≤ r²/r0².
#   truth 4: a simple root at 0 ends within u of it (the width test of the bisection): 2u, measured 0.5u.
#            At e = 1 the root is triple: E − sin E ≈ E³/6 rounds to 0 for |E| below about √(6u) = 1.0e-38,
#            so 2√(6u); measured 5.3e-39. Before the width test, both never returned.
#   truth 5: rounding, measured 25u; bound about 10×, 256u.
#   truth 6: the central difference with h = 1e-25 is off by about h² times the orbit's third derivative;
#            measured 5.8e-49, bound about 10×, 6e-48.
#   truth 7: rounding, measured 10u; bound about 10×, 128u.
#   truth 8: rounding of a few operations in the start's own number type: 16ε. Measured: 0, and at most
#            2ε (random_state), 0.5ε (three_body_start's centre).
# Before 2026-12-03 these truths used Newton's method, and truths 1 and 2 fail on them: near the collision
# Kepler's residual reached 3e28 (a separation of 0.92 where the truth is 2e-11), and the cycloid gave 0.59
# at the double nearest tc + 1e-8 (truth 1e-5). Truth 3 passes on them: its times are not rounded.

using Test, DoubleFloats
using ThreeBody

@testset "truths" begin
    setprecision(BigFloat, 256)
    u = Float64(eps(BigFloat))
    B4_SIMPLE = 2u; B4_TRIPLE = 2 * sqrt(6u); B5 = 256u; B6 = 6e-48; B7 = 128u

    worst = 0.0
    for e in (0.0, 0.5, 0.9, 1.0), M in [range(-1, 20, length = 50); [2π, 4π]; 2π .+ [1e-3, -1e-3, 1e-10, -1e-10, 1e-30]]
        eb = big(e); Mb = big(M); E = eccentric_anomaly(eb, Mb)
        worst = max(worst, Float64(abs(E - eb * sin(E) - Mb) / max(1, abs(Mb))))
    end
    @test record("truth 1", "Kepler's equation, residual / max(1, |M|), e ∈ {0, 0.5, 0.9, 1}, 57 anomalies", worst, 8u)

    # the straight fall from rest at separation 1 between two unit masses: μ = 2, collision at tc
    tc = radial_fall_time(1, 2)
    worst = 0.0
    # (the last three are times rounded to double, as the run tests use them)
    for t in [[tc * f for f in (0.1, 0.5, 0.9, 1.0, 1.5, 2.0, 5.3)]; [tc + d for d in (1e-2, -1e-2, 1e-8, -1e-8, 1e-20, -1e-20, 1e-40)];
              [big(Float64(tc + d)) for d in (0, 1e-10, 1e-8)]]
        worst = max(worst, Float64(abs(abs(kepler_position(0.5, 1.0, 2, big(pi), t, 0)) - radial_fall(1, 2, t))))
    end
    @test record("truth 2", "straight fall: Kepler at e = 1 against the cycloid, 17 times, 10 near the collision", worst, 16u + (96u)^(2 / 3))

    for k in (2, 4, 8, 12, 20, 30), sign in (1, -1)
        dt = sign * big(10.0)^-k; r = radial_fall(1, 2, tc + dt)
        miss = Float64(abs(r / cbrt(9 * 2 * dt^2 / 2) - 1 + r / 5))
        @test record("truth 3", "straight fall at Δt = $(sign * 10.0^-k) from the collision: cycloid against its expansion", miss, Float64(r)^2)
    end

    # truth 4: a root at exactly 0 (Kepler at M = 0), where bisection once halved for ever; at e = 1 it is
    # triple, so found only to where E − sin E rounds to 0
    E0 = abs(eccentric_anomaly(big(0.5), big(0.0))); E1 = abs(eccentric_anomaly(big(1.0), big(0.0)))
    @test record("truth 4", "Kepler at M = 0, e = 0.5: |E|", Float64(E0), B4_SIMPLE)
    @test record("truth 4", "Kepler at M = 0, e = 1 (a triple root): |E|", Float64(E1), B4_TRIPLE)

    # truths 5–7: Kepler's orbit, against the constants of the motion: energy −μ/(2a) and angular momentum
    # √(μ a (1 − e²)), at the start (5) and along the orbit, its velocity by central differences (6); and it
    # returns after a period (7). a = 0.7, μ = 2.
    cross(p, q) = real(p) * imag(q) - imag(p) * real(q)
    a = big(0.7); μ = big(2.0); h = big(10.0)^-25
    w5 = 0.0; w6 = 0.0; w7 = 0.0
    for e in (0.0, 0.5, 0.9, 0.99), M0 in (0, 1), turn in (0.0, 1.0)
        M0 == 0 && e == 0.99 && continue
        H = -μ / (2a); L = sqrt(μ * a * (1 - big(e)^2))
        r, v = kepler_start(a, e, μ, M0 * big(pi), turn)
        w5 = max(w5, Float64(abs(abs2(v) / 2 - μ / abs(r) - H) / abs(H)), Float64(abs(cross(r, v) - L) / sqrt(μ * a)))
        for t in (0.3, 1.7, 4.0)
            z(s) = kepler_position(a, e, μ, M0 * big(pi), big(t) + s, turn)
            zt = z(big(0.0)); zd = (z(h) - z(-h)) / (2h)
            w6 = max(w6, Float64(abs(abs2(zd) / 2 - μ / abs(zt) - H) / abs(H)), Float64(abs(cross(zt, zd) - L) / sqrt(μ * a)))
        end
        w7 = max(w7, Float64(abs(kepler_position(a, e, μ, M0 * big(pi), kepler_period(a, μ), turn) - kepler_position(a, e, μ, M0 * big(pi), big(0.0), turn))))
    end
    @test record("truth 5", "kepler_start: energy and angular momentum (relative), e ∈ {0, 0.5, 0.9, 0.99}, both apsides, 2 turns", w5, B5)
    @test record("truth 6", "kepler_position: energy and angular momentum along the orbit (relative), 3 times each", w6, B6)
    @test record("truth 7", "kepler_position: back where it started after one period", w7, B7)

    # truth 8: the starts are as described
    y = two_body_state(0.5, 0.5, 1, 1, pi, 0)
    @test record("truth 8", "two_body_state: centre of mass and momentum", Float64(maximum(abs.([y[1] + y[3], y[2] + y[4], y[7] + y[9], y[8] + y[10]]))), 16u)
    for T in (Float64, Double64)
        ε = Float64(eps(T))
        y = three_body_start(0.0, 0.0, T)
        @test record("truth 8", "$T: three_body_start: |H + 1|", abs(Float64(energy(y, (1, 1, 1)) + 1)), 16ε)
        @test record("truth 8", "$T: three_body_start: centre of mass (positions of size about 2)", Float64(maximum(abs(y[d] + y[2+d] + y[4+d]) for d in 1:2)), 16ε)
        g = Lcg2(1); w = 0.0
        for _ in 1:100, ms in ((1, 1, 1), (1, 2, 3.5)), off in (0, 6)
            y = random_state(g, ms, T)
            w = max(w, Float64(maximum(abs(sum(T(ms[b]) * y[off+2b-2+d] for b in 1:3)) for d in 1:2)))
        end
        @test record("truth 8", "$T: random_state: centre of mass and momentum, 400 states", w, 16ε)
    end
end
