# Stretch and sideways, against tables built from chosen singular values.

using Test
using ThreeBody, Escape
import ForwardDiff

@testset "stretch" begin
    setprecision(BigFloat, 256)
    # a fixed orthonormal pair of 6-vectors, in 256-bit
    q1 = BigFloat[1, 2, -1, 3, 0, 2]; q2 = BigFloat[2, -1, 4, 1, -3, 1]
    q1 ./= sqrt(sum(abs2, q1)); q2 .-= sum(q1 .* q2) .* q1; q2 ./= sqrt(sum(abs2, q2))
    "J = Q diag(s1, s2) Vᵀ with V the rotation by α: the most-stretched start direction is (cos α, sin α)."
    function table(s1, s2, αdeg)
        α = big(αdeg) * big(pi) / 180; c = cos(α); s = sin(α)
        (ntuple(k -> Float64(s1 * q1[k] * c - s2 * q2[k] * s), 6), ntuple(k -> Float64(s1 * q1[k] * s + s2 * q2[k] * c), 6))
    end
    function expected_direction(αdeg)
        α = big(αdeg) * big(pi) / 180; d = (Float64(cos(α)), Float64(sin(α)))
        (d[1] < -1e-12 || (abs(d[1]) <= 1e-12 && d[2] < 0)) ? (-d[1], -d[2]) : d
    end

    # row 7: chosen singular values at several ratios and angles; size 2, so σ = s/2
    worst1 = 0.0; worst2 = 0.0; worstdir = 0.0
    for ratio in (2.0, 2e4, 1e8, 1e12), αdeg in (0, 30, 90, 120, 150)
        s1 = big(3.0); s2 = s1 / big(ratio)
        c1, c2 = table(s1, s2, αdeg)
        σ1, σ2, dir = stretch(c1, c2, 2.0)
        worst1 = max(worst1, abs(σ1 - 1.5) / 1.5)
        worst2 = max(worst2, (abs(σ2 - 1.5 / ratio) / (1.5 / ratio)) / (8 * eps() * ratio + 1e-12))
        want = expected_direction(αdeg)
        # signed comparison; at 90° the first component is zero to rounding, so either overall sign is right
        miss = dir === nothing ? Inf : hypot(dir[1] - want[1], dir[2] - want[2])
        αdeg == 90 && dir !== nothing && (miss = min(miss, hypot(dir[1] + want[1], dir[2] + want[2])))
        worstdir = max(worstdir, miss)
    end
    @test record("stretch 7", "largest stretch, ratios 2 to 1e12, 5 angles (relative)", worst1, 1e-12)
    @test record("stretch 7", "smaller stretch, as a fraction of its allowance 8 ulp × ratio + 1e-12", worst2, 1.0)
    @test record("stretch 7", "most-stretched direction", worstdir, 1e-6)

    # row 8: equal stretches have no direction; nearly equal ones do
    c1, c2 = table(big(3.0), big(3.0), 30)
    @test record("stretch 8", "ratio exactly 1: no direction", stretch(c1, c2, 2.0)[3] === nothing)
    c1, c2 = table(big(3.0) * (1 + big(1e-6)), big(3.0), 30)
    dir = stretch(c1, c2, 2.0)[3]
    @test record("stretch 8", "ratio 1 + 1e-6: direction defined", dir !== nothing)
    @test record("stretch 8", "ratio 1 + 1e-6: direction", hypot(dir[1] - cosd(30), dir[2] - sind(30)), 1e-6)

    # exactly perpendicular columns: here one of the two formulas for the direction gives (0, 0), and the
    # other must be used. First column larger: direction (1, 0). Second larger: direction (0, 1).
    e1 = (3.0, 0.0, 0.0, 0.0, 0.0, 0.0); e2 = (0.0, 1.0, 0.0, 0.0, 0.0, 0.0)
    @test record("stretch 8", "exactly perpendicular, first column larger", stretch(e1, e2, 1.0) === (3.0, 1.0, (1.0, 0.0)))
    @test record("stretch 8", "exactly perpendicular, second column larger", stretch(e2, e1, 1.0) === (3.0, 1.0, (0.0, 1.0)))

    # row 9: extreme entries
    c1, c2 = table(big(3.0), big(1.0), 30)
    σ1, σ2, _ = stretch(c1 .* 1e200, c2 .* 1e200, 2.0)
    @test record("stretch 9", "entries of size 1e200: largest (relative)", abs(σ1 / 1e200 - 1.5) / 1.5, 1e-12)
    @test record("stretch 9", "entries of size 1e200: smaller (relative)", abs(σ2 / 1e200 - 0.5) / 0.5, 1e-12)
    z = ntuple(_ -> 0.0, 6)
    @test record("stretch 9", "all zero: both stretches zero, no direction", stretch(z, z, 2.0) === (0.0, 0.0, nothing))
    bad = Base.setindex(c1, Inf, 3); σ1, σ2, dir = stretch(bad, c2, 2.0)
    @test record("stretch 9", "an infinite entry: largest infinite, the rest none", σ1 == Inf && isnan(σ2) && dir === nothing)
    bad = Base.setindex(c2, NaN, 5); σ1, σ2, dir = stretch(c1, bad, 2.0)
    @test record("stretch 9", "a not-a-number entry: largest infinite, the rest none", σ1 == Inf && isnan(σ2) && dir === nothing)
    @test record("stretch 9", "the matrix form gives the same", stretch(hcat(collect(c1), collect(c2)), 2.0) === stretch(c1, c2, 2.0))

    # row 10: sideways
    g = Lcg2(20261124); rnd() = ntuple(_ -> 2 * next_unit!(g) - 1, 6)
    worst_orth = 0.0; worst_larger = 0.0; worst_fixed = 0.0; least_wrong = Inf
    for _ in 1:200
        c1 = rnd(); c2 = rnd(); v = rnd(); acc = rnd()
        s1, s2 = sideways(c1, c2, v)
        nv = sqrt(sum(abs2, v))
        worst_orth = max(worst_orth, abs(sum(s1 .* v)) / (nv * sqrt(sum(abs2, c1))), abs(sum(s2 .* v)) / (nv * sqrt(sum(abs2, c2))))
        worst_larger = max(worst_larger, stretch(s1, s2, 1.0)[1] - stretch(c1, c2, 1.0)[1])
        # the fixed-time correction changes the columns by multiples of the velocities: J − v ∇tᵀ
        t1 = 3 * next_unit!(g) - 1.5; t2 = 3 * next_unit!(g) - 1.5
        d1 = c1 .- t1 .* v; d2 = c2 .- t2 .* v
        f1, f2 = sideways(d1, d2, v)
        scale = sqrt(sum(abs2, s1) + sum(abs2, s2))
        worst_fixed = max(worst_fixed, sqrt(sum(abs2, f1 .- s1) + sum(abs2, f2 .- s2)) / scale)
        # the wrong vector (accelerations in place of velocities) does not have this property
        w1, w2 = sideways(c1, c2, acc); x1, x2 = sideways(d1, d2, acc)
        least_wrong = min(least_wrong, max(abs(t1), abs(t2)) < 0.3 ? Inf : sqrt(sum(abs2, x1 .- w1) + sum(abs2, x2 .- w2)) / scale)
    end
    @test record("stretch 10", "sideways columns are orthogonal to the velocities, 200 random cases", worst_orth, 1e-12)
    @test record("stretch 10", "sideways never increases the largest stretch", worst_larger, 1e-12)
    @test record("stretch 10", "sideways is unchanged by the fixed-time correction (relative)", worst_fixed, 1e-10)
    @test record("stretch 10", "with accelerations in place of velocities it is changed, by more than 1e-3", least_wrong > 1e-3)
    c1 = rnd(); c2 = rnd()
    @test record("stretch 10", "zero velocities: unchanged", sideways(c1, c2, ntuple(_ -> 0.0, 6)) === (c1, c2))

    # the columns of J and the size, read from a state that carries two derivatives
    y = [ForwardDiff.Dual{Nothing}(Float64(k), 10.0 * k, -0.5 * k) for k in 1:12]
    a, b = position_derivatives(y)
    @test record("stretch", "columns read from a state", a == ntuple(k -> 10.0 * k, 6) && b == ntuple(k -> -0.5 * k, 6))
    tri = zeros(12); tri[3] = 3.0; tri[6] = 4.0          # bodies at (0,0), (3,0), (0,4)
    @test record("stretch", "largest side of a 3-4-5 triangle", largest_side(tri) == 5.0)
end
