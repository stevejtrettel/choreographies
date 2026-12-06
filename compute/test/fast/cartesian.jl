# The plain equations' energy, force function and right-hand side (src/threebody/cartesian.jl), each
# against a formula written here in 256-bit arithmetic, which shares no code with the library. Before this
# test they were checked only indirectly: the charts take the total energy from `energy`, so an error there
# shows in chart runs. Measured 2026-12-03, three one-line breaks (U doubled, which `energy` uses too; a
# mass swapped in one acceleration; K without its ½): this file fails on each in under 2 s; the other fast
# tests also fail, with the doubled U only after 29 minutes (the double-double references slow down).
#
# Bounds: rounding. Each quantity takes a dozen or so rounded operations, so 16 ε (ε of the number type).
# Measured 2026-12-03, largest over the three sets of masses, in units of ε (double; double-double):
# force function 2.4; 1.1, energy 0.46; 0.40, accelerations 2.2; 1.4.

using Test, DoubleFloats
using ThreeBody

@testset "cartesian" begin
    setprecision(BigFloat, 256)
    # body b's position and velocity as complex numbers, in 256 bits
    pos(y, b) = complex(big(y[2b-1]), big(y[2b]))
    vel(y, b) = complex(big(y[6+2b-1]), big(y[6+2b]))
    U_ref(y, m) = sum(big(m[i]) * big(m[j]) / abs(pos(y, j) - pos(y, i)) for (i, j) in ((1, 2), (1, 3), (2, 3)))
    H_ref(y, m) = sum(big(m[b]) * abs2(vel(y, b)) for b in 1:3) / 2 - U_ref(y, m)
    # acceleration of body b: Σ_j m_j (q_j − q_b) / |q_j − q_b|³
    acc_ref(y, m, b) = sum(big(m[j]) * (pos(y, j) - pos(y, b)) / abs(pos(y, j) - pos(y, b))^3 for j in 1:3 if j != b)

    for T in (Float64, Double64), masses in ((1, 1, 1), (1, 2, 3.5), (0.3, 5, 1))
        g = Lcg2(20261203)
        worst_U = 0.0; worst_H = 0.0; worst_rhs = 0.0
        for _ in 1:200
            y = random_state(g, masses, T)
            U = U_ref(y, masses); H = H_ref(y, masses)
            worst_U = max(worst_U, Float64(abs(big(force_function(y, T.(masses))) - U) / U))
            worst_H = max(worst_H, Float64(abs(big(energy(y, masses)) - H) / (abs(H) + 2U)))   # relative to K + U
            dy = similar(y); PlainEquations(T.(masses))(dy, y)
            for b in 1:3
                a = acc_ref(y, masses, b); s = maximum(abs(acc_ref(y, masses, c)) for c in 1:3)
                worst_rhs = max(worst_rhs, Float64(max(abs(big(dy[6+2b-1]) - real(a)), abs(big(dy[6+2b]) - imag(a))) / s),
                                Float64(maximum(abs(dy[k] - y[6+k]) for k in 1:6)))
            end
        end
        u = Float64(eps(T)); tag = "$T, masses $masses, 200 random states"
        @test record("cartesian 1", "$tag: force function (relative)", worst_U, 16u)
        @test record("cartesian 1", "$tag: energy (relative to K + U)", worst_H, 16u)
        @test record("cartesian 2", "$tag: accelerations (relative to the largest)", worst_rhs, 16u)
    end
end
