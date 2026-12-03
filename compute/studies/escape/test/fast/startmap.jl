# Tests of src/names.jl and src/startmap.jl.
#
# The reference is a second start map written here, in 256-bit arithmetic with complex numbers, directly
# from the definition (disk point → shape → Jacobi vectors → positions → scale). It shares no code with
# the engine. Other truths: exact counts of lattice points, geometric facts about the wedge, the mirror
# and rotation symmetries, and finite differences of the reference.

using Test, DoubleFloats
using ThreeBody: Dual, value, derivs
using Escape: LatticeName, ExplicitName, reduce_name, in_wedge, write_name, read_name, start_state, disk_to_shape

setprecision(BigFloat, 256)
const EQ = (1, 1, 1); const UN = (1, 2, 3.5)
const REF = [(6, 20, -18), (6, 10, -4), (6, 30, -12), (6, 16, -24), (6, 40, -30), (6, 50, -20)]
rounding(::Type{T}) where {T} = BigFloat(eps(T))

# --- the reference, in 256-bit --------------------------------------------------------------------------

"Shape vector of the disk point (u, v)."
function ref_shape(u::BigFloat, v::BigFloat)
    ρ2 = u^2 + v^2; φ = sqrt(1 - ρ2 / 4)
    (u * φ, v * φ, 1 - ρ2 / 2)
end
ref_uv(L, a, b) = (sqrt(big(2.0)) * a / big(2.0)^L, sqrt(big(2.0)) * b / big(2.0)^L)

"Positions (three complex numbers) of the start at the disk point (u, v)."
function ref_start(u::BigFloat, v::BigFloat, m)
    m1, m2, m3 = big.(m); M = m1 + m2 + m3
    s1, s2, s3 = ref_shape(u, v)
    Z1 = complex(sqrt((1 + s1) / 2)); Z2 = complex(s2, -s3) / (2 * Z1)
    μ1 = m1 * m2 / (m1 + m2); μ2 = m3 * (m1 + m2) / M
    d = Z1 / sqrt(μ1); e = Z2 / sqrt(μ2)                 # q₁ − q₂ and q₃ − c₁₂
    c12 = -m3 / M * e
    q = [c12 + m2 / (m1 + m2) * d, c12 - m1 / (m1 + m2) * d, c12 + e]
    U = m1 * m2 / abs(q[1] - q[2]) + m1 * m3 / abs(q[1] - q[3]) + m2 * m3 / abs(q[2] - q[3])
    q .* U
end

"Shape vector of a configuration: the forward map, from the definition."
function ref_forward(q::Vector{Complex{BigFloat}}, m)
    m1, m2, m3 = big.(m); M = m1 + m2 + m3
    Z1 = sqrt(m1 * m2 / (m1 + m2)) * (q[1] - q[2])
    Z2 = sqrt(m3 * (m1 + m2) / M) * (q[3] - (m1 * q[1] + m2 * q[2]) / (m1 + m2))
    w = [(abs2(Z1) - abs2(Z2)) / 2, real(Z1 * conj(Z2)), imag(Z1 * conj(Z2))]
    w ./ sqrt(sum(abs2, w))
end

positions(y) = [complex(BigFloat(value(y[2i-1])), BigFloat(value(y[2i]))) for i in 1:3]
sides(q) = (abs(q[1] - q[2]), abs(q[1] - q[3]), abs(q[2] - q[3]))          # r₁₂, r₁₃, r₂₃
largest(q) = maximum(abs, q)
"The conditioning factor: max(4, largest |q| / smallest side)."
cond(q) = max(big(4.0), largest(q) / minimum(sides(q)))
gap(q, p) = maximum(abs.(q .- p))

wedge_points(L) = [(L, a, b) for a in 1:(1<<L) for b in -(1 << L):-1 if in_wedge(reduce_name(L, a, b))]

@testset "names and start map" begin

    @testset "names" begin
        # row 1: reduction
        for (L, a, b) in ((3, 5, -2), (4, 0, 3), (4, 6, 0), (2, 1, -1))
            n = reduce_name(L, a, b)
            same = n == reduce_name(L + 1, 2a, 2b) == reduce_name(L + 3, 8a, 8b)
            @test record("start map 1", "($L, $a, $b) reduces the same from finer levels", same)
            in_wedge(n) || continue
            s = start_state(n, EQ, Float64)
            @test record("start map 1", "($L, $a, $b) states identical from finer levels",
                s == start_state(reduce_name(L + 1, 2a, 2b), EQ, Float64) == start_state(reduce_name(L + 3, 8a, 8b), EQ, Float64))
        end
        @test record("start map 1", "(5, 0, 0) is the centre (0, 0, 0)", reduce_name(5, 0, 0) == LatticeName(0, 0, 0))
        @test record("start map 1", "(6, 20, -18) reduces to (5, 10, -9)", reduce_name(6, 20, -18) == LatticeName(5, 10, -9))
        @test record("start map 1", "a zero with an odd partner stays", reduce_name(3, 0, 3) == LatticeName(3, 0, 3))

        # row 2: integer limits
        raises(f) = try f(); false catch; true end
        @test record("start map 2", "(30, 2^29, -1) accepted", !raises(() -> start_state(reduce_name(30, 2^29, -1), EQ, Float64)))
        @test record("start map 2", "level 31 refused", raises(() -> reduce_name(31, 1, -1)))
        @test record("start map 2", "level -1 refused", raises(() -> reduce_name(-1, 1, -1)))
        @test record("start map 2", "(30, 2^62, -1) raises on overflow", raises(() -> start_state(reduce_name(30, 2^62, -1), EQ, Float64)))
        @test record("start map 2", "(30, 2^62, -1) raises in the wedge test", raises(() -> in_wedge(reduce_name(30, 2^62, -1))))

        # row 3: explicit names survive writing and reading
        ok = true
        for (u, v) in ((0.3, -0.2), (1.0e-300, -1.25), (0.1 + 0.2, -nextfloat(0.5)), (1.4142135623730951, -0.0))
            n = ExplicitName(u, v); r = read_name(write_name(n))
            ok &= r.u === n.u && r.v === n.v
        end
        @test record("start map 3", "explicit names: write then read returns the same bits", ok)
        @test record("start map 3", "lattice names: write then read", read_name(write_name(reduce_name(9, 256, -443))) == reduce_name(9, 256, -443))

        # row 4: wedge membership at every lattice point of level 6, against the angle and radius in 256-bit
        agree = true
        for a in -64:64, b in -64:64
            u, v = ref_uv(6, a, b); ρ2 = u^2 + v^2; θ = atan(v, u) * 180 / big(pi)
            truth = (0 < ρ2 < 2) && (-60 < θ < 0)
            agree &= truth == in_wedge(reduce_name(6, a, b))
        end
        @test record("start map 4", "wedge membership at all 16,641 points of level 6", agree)

        # row 5: number of wedge points (counts from two independent enumerations by a reviewer)
        for (L, count) in ((6, 2110), (8, 34181), (9, 136991))
            n = length(wedge_points(L))
            @test record("start map 5", "wedge points at level $L: $n, expected $count", n == count)
        end

        # row 16: outside the disk
        @test record("start map 16", "a point outside the disk is refused", raises(() -> start_state(reduce_name(2, 4, -1), EQ, Float64)))
        @test record("start map 16", "a point on the rim is refused", raises(() -> start_state(reduce_name(0, 1, 0), EQ, Float64)))
        @test record("start map 16", "an explicit point outside the disk is refused", raises(() -> start_state(ExplicitName(1.2, -1.2), EQ, Float64)))
    end

    @testset "start map against the reference" begin
        pts = wedge_points(6)
        for T in (Float64, Double64)
            # row 6: |s| = 1
            worst = big(0.0)
            for (L, a, b) in pts
                s = BigFloat.(disk_to_shape(reduce_name(L, a, b), T))
                worst = max(worst, abs(sqrt(sum(abs2, s)) - 1))
            end
            @test record("start map 6", "$T: | |s| - 1 | at all level-6 wedge points, in units of rounding", worst / rounding(T), 4)

            for (label, m) in (("EQ", EQ), ("UN", UN))
                w_shape = big(0.0); w_H = big(0.0); w_cm = big(0.0); w_ref = big(0.0); vel_zero = true
                for (L, a, b) in pts
                    y = start_state(reduce_name(L, a, b), m, T); q = positions(y)
                    u, v = ref_uv(L, a, b); c = cond(q); mb = big.(m)
                    # row 7: the shape of the start, by the reference forward map, against the shape of the disk point
                    w_shape = max(w_shape, maximum(abs.(ref_forward(q, m) .- collect(ref_shape(u, v)))) / c)
                    # row 8: energy −1, centre of mass at the origin, velocities exactly zero
                    U = mb[1] * mb[2] / abs(q[1] - q[2]) + mb[1] * mb[3] / abs(q[1] - q[3]) + mb[2] * mb[3] / abs(q[2] - q[3])
                    w_H = max(w_H, abs(1 - U) / c)
                    w_cm = max(w_cm, abs(sum(mb .* q)) / sum(mb) / largest(q))
                    vel_zero &= all(iszero, y[7:12])
                    # row 10: the whole state against the reference start map
                    w_ref = max(w_ref, gap(q, ref_start(u, v, m)) / largest(q) / c)
                end
                @test record("start map 7", "$T $label: shape of the start against the disk point, in rounding x cond", w_shape / rounding(T), 16)
                @test record("start map 8", "$T $label: |H + 1|, in rounding x cond", w_H / rounding(T), 16)
                @test record("start map 8", "$T $label: centre of mass, in rounding x largest |q|", w_cm / rounding(T), 8)
                @test record("start map 8", "$T $label: velocities exactly zero", vel_zero)
                @test record("start map 10", "$T $label: state against the 256-bit reference, in rounding x cond", w_ref / rounding(T), 64)
            end
        end

        # row 10 at the hardest named point, next to the collision corner
        for T in (Float64, Double64), (label, m) in (("EQ", EQ), ("UN", UN))
            q = positions(start_state(reduce_name(9, 256, -443), m, T)); u, v = ref_uv(9, 256, -443)
            @test record("start map 10", "$T $label: (9, 256, -443) against the reference, in rounding x cond",
                gap(q, ref_start(u, v, m)) / largest(q) / cond(q) / rounding(T), 64)
        end

        # row 9: inside the wedge r₂₃ < r₁₃ < r₁₂ and 1 → 2 → 3 is counterclockwise (equal masses)
        order = true; turn = true
        for (L, a, b) in pts
            q = positions(start_state(reduce_name(L, a, b), EQ, Float64)); r12, r13, r23 = sides(q)
            order &= r23 < r13 < r12
            turn &= imag(conj(q[2] - q[1]) * (q[3] - q[1])) > 0
        end
        @test record("start map 9", "r23 < r13 < r12 at all level-6 wedge points", order)
        @test record("start map 9", "1 -> 2 -> 3 counterclockwise at all level-6 wedge points", turn)

        # row 15: the centre is the equilateral triangle of side 3
        r = sides(positions(start_state(reduce_name(0, 0, 0), EQ, Float64)))
        @test record("start map 15", "centre: sides equal 3", maximum(abs.(collect(r) .- 3)), 1e-14)
    end

    @testset "symmetries and paths" begin
        for (L, a, b) in REF
            n = reduce_name(L, a, b); u, v = ref_uv(L, a, b)
            # row 11: lattice name against the explicit name of the same point (rounded to Float64)
            q = positions(start_state(n, EQ, Float64))
            p = positions(start_state(ExplicitName(Float64(u), Float64(v)), EQ, Float64))
            @test record("start map 11", "($L, $a, $b): lattice against explicit path, in rounding x cond [consistency]",
                gap(q, p) / largest(q) / cond(q) / rounding(Float64), 16)

            # row 10 for explicit names, in both types: the point is the pair of Float64 values exactly
            uf, vf = big(Float64(u)), big(Float64(v))
            for T in (Float64, Double64), (label, m) in (("EQ", EQ), ("UN", UN))
                p = positions(start_state(ExplicitName(Float64(u), Float64(v)), m, T))
                @test record("start map 10", "$T $label: explicit name of ($L, $a, $b) against the reference, in rounding x cond",
                    gap(p, ref_start(uf, vf, m)) / largest(p) / cond(p) / rounding(T), 64)
            end

            # row 12: mirror. The start (u, −v) is q₁′ = −conj(q₂), q₂′ = −conj(q₁), q₃′ = −conj(q₃); needs m₁ = m₂
            for m in (EQ, (1, 1, 3.5))
                q = positions(start_state(n, m, Float64)); qm = positions(start_state(reduce_name(L, a, -b), m, Float64))
                want = [-conj(q[2]), -conj(q[1]), -conj(q[3])]
                @test record("start map 12", "($L, $a, $b) masses $m: mirror, in rounding x largest |q|", gap(qm, want) / largest(q) / rounding(Float64), 8)
            end

            # row 13: rotation of the disk by ±120° permutes the sides (equal masses). Truth: the reference's sides.
            r12, r13, r23 = sides(ref_start(u, v, EQ)); cq = cond(ref_start(u, v, EQ))
            for (sign, want) in ((+1, (r13, r23, r12)), (-1, (r23, r12, r13)))
                α = sign * 2 * big(pi) / 3
                ur = cos(α) * u - sin(α) * v; vr = sin(α) * u + cos(α) * v
                got = sides(positions(start_state(ExplicitName(Float64(ur), Float64(vr)), EQ, Float64)))
                err = maximum(abs.(collect(got) .- collect(want))) / max(r12, r13, r23)
                @test record("start map 13", "($L, $a, $b): rotation by $(sign * 120) degrees, in rounding x cond", err / cq / rounding(Float64), 16)
            end

            # row 14: derivatives with respect to (u, v), against central differences of the reference
            h = big(10.0)^-20
            for (label, m) in (("EQ", EQ), ("UN", UN))
                yd = start_state(n, m, Float64; derivatives = true)
                num = big(0.0); den = big(0.0)
                du = (ref_start(u + h, v, m) .- ref_start(u - h, v, m)) ./ (2h)
                dv = (ref_start(u, v + h, m) .- ref_start(u, v - h, m)) ./ (2h)
                for i in 1:3, (part, k) in ((real, 2i - 1), (imag, 2i))
                    for (truth, j) in ((part(du[i]), 1), (part(dv[i]), 2))
                        num += (BigFloat(derivs(yd[k])[j]) - truth)^2; den += truth^2
                    end
                end
                @test record("start map 14", "($L, $a, $b) $label: derivatives against differences of the reference (relative, Frobenius)", sqrt(num / den), 1e-9)
                @test record("start map 14", "($L, $a, $b) $label: values with derivatives identical to plain", all(value.(yd) .== start_state(n, m, Float64)))
            end
        end
        # the explicit path's derivatives, at one point
        u, v = ref_uv(6, 20, -18); h = big(10.0)^-20
        yd = start_state(ExplicitName(Float64(u), Float64(v)), UN, Float64; derivatives = true)
        uf, vf = big(Float64(u)), big(Float64(v))
        du = (ref_start(uf + h, vf, UN) .- ref_start(uf - h, vf, UN)) ./ (2h)
        @test record("start map 14", "explicit path: d q3x / du against differences", abs(BigFloat(derivs(yd[5])[1]) - real(du[3])) / abs(real(du[3])), 1e-9)
    end
end
