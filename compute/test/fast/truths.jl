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
# Before 2026-12-03 these truths used Newton's method, and truths 1 and 2 fail on them: near the collision
# Kepler's residual reached 3e28 (a separation of 0.92 where the truth is 2e-11), and the cycloid gave 0.59
# at the double nearest tc + 1e-8 (truth 1e-5). Truth 3 passes on them: its times are not rounded.

using Test

@testset "truths" begin
    setprecision(BigFloat, 256)
    u = Float64(eps(BigFloat))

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
end
