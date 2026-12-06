# The Levi-Civita chart, tested without any integrator.
#
# Bounds: rounding, in units of ε of the number type (u). Measured 2026-12-03, double; double-double:
#   row 1: a square root and a few products and sums each way, so 16u. Measured z² 2.5u; 2.3u, back 2.0u; 1.1u.
#   row 3: the chart rates take many more operations (the forces, then the push back), and there is no
#          short count; bound 256u, about 10× the measured 21u; 3.2u.
#   row 3, clock: the test's |z|² and the chart's take two squares and a sum each, so 4u. Measured 0; 1u.
#   row 4: 4ε relative to the largest |r| component, 4 (written 4eps() * 4). Measured 0: these roots are exact.
#   row 5: a handful of operations, relative to |expected| + 1, so 8ε. Measured 0.09ε.

using Test, DoubleFloats
using ThreeBody
import ForwardDiff
D(x, d...) = ForwardDiff.Dual{Nothing}(x, d...)          # a number with derivative parts d

biggest(v) = maximum(abs(Float64(x)) for x in v)

@testset "levicivita" begin
    PAIRS = ((1, 2), (1, 3), (2, 3))
    MASSES = ((1, 1, 1), (1, 2, 3.5))

    for T in (Float64, Double64)
        g = Lcg2(20261123)
        worst_back = 0.0; worst_square = 0.0; worst_rates = 0.0; worst_clock = 0.0
        for masses in MASSES, pair in PAIRS, _ in 1:50
            y = random_state(g, masses, T)
            c = LCPair(pair, masses, energy(y, masses))
            w = to_chart(y, T(0.25), c)
            i, j = pair

            # row 1: z² is the pair's separation, and converting back returns the state
            rx = y[2j-1] - y[2i-1]; ry = y[2j] - y[2i]
            worst_square = max(worst_square, biggest((w[1]^2 - w[2]^2 - rx, 2 * w[1] * w[2] - ry)))
            worst_back = max(worst_back, biggest(from_chart(w, c) .- y))

            # row 3: the chart's rates, pushed back through the conversion, are |z|² times the plain rates.
            # The push is done by giving each chart component its rate as a derivative part.
            dw = similar(w); ChartEquations(c)(dw, w)
            wd = [D(w[n], dw[n]) for n in 1:9]
            cd = LCPair(pair, masses, D(c.E, zero(T)))
            pushed = [derivs(x)[1] for x in from_chart(wd, cd)]
            plain = similar(y); PlainEquations(T.(masses))(plain, y)
            r = w[1]^2 + w[2]^2
            scale = max(1.0, biggest(r .* plain))
            worst_rates = max(worst_rates, biggest(pushed .- r .* plain) / scale)
            worst_clock = max(worst_clock, abs(Float64(dw[9] - r)))
        end
        u = eps(T)
        @test record("lc 1", "$T: z² against the separation, 300 random states", worst_square, 16u)
        @test record("lc 1", "$T: into the chart and back, 300 random states", worst_back, 16u)
        @test record("lc 3", "$T: chart rates against plain rates (relative), 300 random states", worst_rates, 256u)
        @test record("lc 3", "$T: the clock's rate is |z|²", worst_clock, 4u)
    end

    # row 4: both branches of the square root, and the negative real axis (where r_y = 0, also as −0)
    c = LCPair((1, 2), (1, 1, 1), 0.0)
    for (rx, ry, z1, z2) in ((4.0, 0.0, 2.0, 0.0), (-4.0, 0.0, 0.0, 2.0), (-4.0, -0.0, 0.0, 2.0), (0.0, 2.0, 1.0, 1.0),
                             (0.0, -2.0, 1.0, -1.0), (-3.0, 4.0, 1.0, 2.0), (-3.0, -4.0, -1.0, 2.0), (3.0, -4.0, 2.0, -1.0))
        y = zeros(12); y[1] = -rx / 2; y[2] = -ry / 2; y[3] = rx / 2; y[4] = ry / 2; y[5] = 0.0; y[6] = 0.0
        w = to_chart(y, 0.0, c)
        ok = abs(w[1]^2 - w[2]^2 - rx) <= 4eps() * 4 && abs(2 * w[1] * w[2] - ry) <= 4eps() * 4 && abs(w[1]) == abs(z1) && abs(w[2]) == abs(z2)
        @test record("lc 4", "square root of ($rx, $ry)", ok)
    end
    @test_throws DomainError to_chart(zeros(12), 0.0, c)

    # row 5: derivatives through the square root, against the closed form dz = dr z̄ / (2|z|²)
    setprecision(BigFloat, 256)
    worst = 0.0
    for (rx, ry) in ((0.3, 0.4), (-0.3, 0.4), (-0.3, -0.4), (-0.7, 0.0), (-0.7, -0.0), (0.5, -1e-9), (-0.5, 1e-9))
        y = [D(0.0, 0.0, 0.0) for _ in 1:12]
        y[1] = D(-rx / 2, 0.0, 0.0); y[2] = D(-ry / 2, 0.0, 0.0)
        y[3] = D(rx / 2, 1.0, 0.0); y[4] = D(ry / 2, 0.0, 1.0)        # d r_x = first part, d r_y = second
        w = to_chart(y, D(0.0, 0.0, 0.0), LCPair((1, 2), (1, 1, 1), D(0.0, 0.0, 0.0)))
        z1 = big(value(w[1])); z2 = big(value(w[2])); n = 2 * (z1^2 + z2^2)
        expect = ((z1 / n, z2 / n), (-z2 / n, z1 / n))                          # (dz₁, dz₂) for (d r_x, d r_y)
        for a in 1:2, b in 1:2
            worst = max(worst, Float64(abs(big(derivs(w[a])[b]) - expect[a][b]) / (abs(expect[a][b]) + 1)))
        end
    end
    @test record("lc 5", "derivative of the square root against the closed form, 7 cases", worst, 8eps())

    # row 6: the chart rule
    state(q1, q2, q3) = Float64[q1..., q2..., q3..., zeros(6)...]
    far = (0.0, 1.0)
    @test record("lc 6", "equilateral: Cartesian", select_chart(state((0.0, 0.0), (1.0, 0.0), (0.5, sqrt(3) / 2))) == CARTESIAN)
    @test record("lc 6", "ρ = 0.05: enter the pair", select_chart(state((0.0, 0.0), (0.05, 0.0), far)) == (1, 2))
    close15 = state((0.0, 0.0), (0.15, 0.0), far)      # ρ₁₂ = 0.15 / min(1, |far − q₂|) ≈ 0.15
    @test record("lc 6", "ρ ≈ 0.15 from Cartesian: stay Cartesian", select_chart(close15) == CARTESIAN)
    @test record("lc 6", "ρ ≈ 0.15 inside the pair: keep it", select_chart(close15, (1, 2)) == (1, 2))
    @test record("lc 6", "ρ = 0.25 inside the pair: leave", select_chart(state((0.0, 0.0), (0.25, 0.0), far), (1, 2)) == CARTESIAN)
    other = state((0.025, sqrt(1 - 0.025^2)), (0.0, 0.0), (0.05, 0.0))      # r₁₂ = r₁₃ = 1, r₂₃ = 0.05
    @test record("lc 6", "inside (1,2) while (2,3) is at ρ = 0.05: change to (2,3)", select_chart(other, (1, 2)) == (2, 3))
    @test record("lc 6", "a pair that is not the current one is not kept", select_chart(close15, (1, 3)) == CARTESIAN)
    # a pair with a zero mass has no chart: never entered, never kept (2026-12-03; the run: failures.jl row 6)
    near = state((0.0, 0.0), (0.0, 1.0), (0.05, 0.0))                       # body 3 at ρ₁₃ = 0.05 from body 1
    @test record("lc 6", "massless body 3 at ρ = 0.05 from body 1: the pair (1,3) with masses (1,1,1), Cartesian with (1,1,0)",
                 select_chart(near) == (1, 3) && select_chart(near; masses = (1, 1, 0)) == CARTESIAN)
    @test record("lc 6", "inside (1,3), body 3 massless: leave it", select_chart(near, (1, 3); masses = (1, 1, 0)) == CARTESIAN)
end
